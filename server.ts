import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel} from '@google/genai';
import {
  buildActionPrompt,
  buildTutorSystemInstruction,
  type AIAssistantAction,
  type AIChatTurn,
  type QuestionContextPayload,
} from './src/lib/aiPrompt';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientUnavailable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('DEADLINE_EXCEEDED')
  );
}

function classifyGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return 'Gemini API key is invalid or unauthorized. Please check Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'Rate limit reached right now. Please wait a moment and try again.';
  }
  if (isTransientUnavailable(err)) {
    return 'Google AI is momentarily busy. Please tap Retry in a few seconds.';
  }
  return 'Google AI Assistant could not complete this response right now. Please try again.';
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/ai-assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Google AI Assistant is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      question?: QuestionContextPayload;
      action?: AIAssistantAction;
      userMessage?: string;
      history?: AIChatTurn[];
    };

    if (!body?.question?.questionText) {
      res.status(400).json({error: 'Missing question context.'});
      return;
    }

    const action: AIAssistantAction = body.action || 'custom';
    const promptText = buildActionPrompt(action, body.userMessage);
    const systemInstruction = buildTutorSystemInstruction(body.question, action);

    const recentHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const contents = [
      ...recentHistory.map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{text: String(turn.text || '').slice(0, 4000)}],
      })),
      {
        role: 'user',
        parts: [{text: promptText}],
      },
    ];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!closed) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const runStream = async (model: string, useThinkingLow: boolean) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
          ...(useThinkingLow
            ? {thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}}
            : {}),
        },
      });

      let emitted = 0;
      for await (const chunk of stream) {
        if (closed) break;
        const delta = chunk.text;
        if (delta) {
          emitted += delta.length;
          writeEvent({text: delta});
        }
      }
      return emitted;
    };

    try {
      let emitted = 0;
      try {
        emitted = await runStream(PRIMARY_MODEL, true);
      } catch (firstErr) {
        if (!isTransientUnavailable(firstErr) || closed) {
          throw firstErr;
        }
        // Brief backoff retry on primary model, then graceful fallback to flash-lite on persistent 503
        await new Promise((r) => setTimeout(r, 650));
        if (closed) return;
        try {
          emitted = await runStream(PRIMARY_MODEL, true);
        } catch (secondErr) {
          if (!isTransientUnavailable(secondErr) || closed) {
            throw secondErr;
          }
          emitted = await runStream(FALLBACK_MODEL, false);
        }
      }

      if (emitted === 0 && !closed) {
        writeEvent({error: 'No response generated. Please try asking again.'});
      } else {
        writeEvent({done: true});
      }
    } catch (err) {
      console.error('[api/ai-assistant] Gemini error:', err);
      writeEvent({error: classifyGeminiError(err)});
    } finally {
      if (!closed) {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // Fix Vite WebSocket HMR errors behind reverse proxy: bind HMR to the shared httpServer or disable when DISABLE_HMR=true
        hmr: process.env.DISABLE_HMR === 'true' ? false : {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PYQ Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PYQ Studio server:', err);
  process.exit(1);
});
