import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  BookOpen,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildQuestionContextPayload,
  formatAssistantMarkdown,
  type AIAssistantAction,
  type AIChatTurn,
} from '../lib/aiPrompt';
import type {EnrichedQuestion} from '../types';

export interface QuestionAIAssistantProps {
  question: EnrichedQuestion;
  userAnswer?: string;
  userChecked?: boolean;
  userWasCorrect?: boolean | null;
  onClose?: () => void;
  variant?: 'panel' | 'sheet';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  action?: AIAssistantAction;
  error?: string;
}

const AI_TUTOR_AVATAR = '/src/assets/images/ai_kid_tutor_avatar_1796976921423.jpg';

// Session-scoped cache so returning to a question restores your AI notes
const questionChatCache = new Map<string, ChatMessage[]>();

export function useIsDesktopLayout(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

const QUICK_ACTIONS: Array<{
  id: AIAssistantAction;
  label: string;
  shortPromptLabel: string;
  icon: React.FC<{className?: string}>;
}> = [
  {
    id: 'hint',
    label: 'Hint without spoiling',
    shortPromptLabel: 'Give me a conceptual hint without spoiling the answer',
    icon: Lightbulb,
  },
  {
    id: 'step_by_step',
    label: 'Step-by-step',
    shortPromptLabel: 'Walk me through the step-by-step solution',
    icon: ListChecks,
  },
  {
    id: 'eli12',
    label: 'Explain simply',
    shortPromptLabel: 'Explain this concept simply with an analogy',
    icon: BookOpen,
  },
  {
    id: 'mistakes',
    label: 'Formulas & traps',
    shortPromptLabel: 'Show key formulas and common exam traps',
    icon: AlertCircle,
  },
];

export const QuestionAIAssistant: React.FC<QuestionAIAssistantProps> = ({
  question,
  userAnswer,
  userChecked,
  userWasCorrect,
  onClose,
  variant = 'panel',
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    return questionChatCache.get(question.i) ?? [];
  });
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [lastRequest, setLastRequest] = useState<{
    action: AIAssistantAction;
    userMessage?: string;
    displayLabel: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const currentQidRef = useRef(question.i);

  // Sync messages when question changes and cancel any in-flight stream
  useEffect(() => {
    currentQidRef.current = question.i;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages(questionChatCache.get(question.i) ?? []);
    setInput('');
    setLastRequest(null);
  }, [question.i]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Auto-scroll chat area on new messages or streamed tokens
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streaming]);

  const updateMessages = useCallback(
    (updater: (prev: ChatMessage[]) => ChatMessage[]) => {
      setMessages((prev) => {
        const next = updater(prev);
        questionChatCache.set(question.i, next);
        return next;
      });
    },
    [question.i],
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  }, []);

  const clearConversation = useCallback(() => {
    stopStreaming();
    questionChatCache.delete(question.i);
    setMessages([]);
    setLastRequest(null);
  }, [question.i, stopStreaming]);

  const sendRequest = useCallback(
    async (action: AIAssistantAction, displayLabel: string, customUserMessage?: string) => {
      if (streaming) return;
      const targetQid = question.i;
      const existingTurns: AIChatTurn[] = (questionChatCache.get(targetQid) ?? [])
        .filter((m) => !m.error && m.text.trim().length > 0)
        .map((m) => ({role: m.role, text: m.text}));

      const userMsgId = `u-${Date.now()}`;
      const assistantMsgId = `a-${Date.now() + 1}`;

      setLastRequest({action, userMessage: customUserMessage, displayLabel});

      updateMessages((prev) => [
        ...prev,
        {id: userMsgId, role: 'user', text: displayLabel, action},
        {id: assistantMsgId, role: 'assistant', text: '', action},
      ]);

      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);

      try {
        const questionContext = buildQuestionContextPayload(question, {
          userAnswer,
          userChecked,
          userWasCorrect,
        });

        const res = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify({
            question: questionContext,
            action,
            userMessage: customUserMessage,
            history: existingTurns,
          }),
        });

        if (!res.ok) {
          let errText = 'Google AI Assistant could not respond right now.';
          try {
            const errJson = (await res.json()) as {error?: string};
            if (errJson.error) errText = errJson.error;
          } catch {
            // Keep default message
          }
          throw new Error(errText);
        }

        if (!res.body) {
          throw new Error('Streaming response unavailable.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          if (currentQidRef.current !== targetQid) return;

          buffer += decoder.decode(value, {stream: true});
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const payload = JSON.parse(jsonStr) as {
                text?: string;
                done?: boolean;
                error?: string;
              };
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.text) {
                accumulated += payload.text;
                const snapshot = accumulated;
                updateMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? {...m, text: snapshot} : m,
                  ),
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          updateMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId && !m.text.trim()
                ? {...m, text: 'Response stopped.'}
                : m,
            ),
          );
        } else {
          const errMsg =
            err instanceof Error
              ? err.message
              : 'Google AI Assistant could not complete this response right now.';
          updateMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? {...m, error: errMsg} : m,
            ),
          );
        }
      } finally {
        if (currentQidRef.current === targetQid) {
          setStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [question, streaming, updateMessages, userAnswer, userChecked, userWasCorrect],
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || streaming) return;
    setInput('');
    void sendRequest('custom', trimmed, trimmed);
  };

  const handleRetry = () => {
    if (!lastRequest || streaming) return;
    // Remove the trailing failed assistant + user turn before retrying cleanly
    updateMessages((prev) => {
      if (prev.length >= 2 && prev[prev.length - 1].error) {
        return prev.slice(0, -2);
      }
      return prev;
    });
    void sendRequest(lastRequest.action, lastRequest.displayLabel, lastRequest.userMessage);
  };

  const renderedMessages = useMemo(
    () =>
      messages.map((m) => ({
        ...m,
        html: m.role === 'assistant' && m.text ? formatAssistantMarkdown(m.text) : '',
      })),
    [messages],
  );

  const inputId = `ai-input-${variant}-${question.i}`;

  return (
    <section
      aria-label="Google AI Assistant"
      className={`flex flex-col bg-white dark:bg-[#12192B] border border-slate-200 dark:border-slate-800 ${
        variant === 'sheet'
          ? 'rounded-t-3xl h-[82vh] max-h-[680px] shadow-2xl'
          : 'rounded-2xl lg:h-[calc(100vh-5.5rem)] lg:sticky lg:top-[4.5rem]'
      }`}
    >
      {/* Mobile sheet handle */}
      {variant === 'sheet' && (
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 shrink-0" />
      )}

      {/* Assistant Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center shrink-0">
            {!avatarFailed ? (
              <img
                src={AI_TUTOR_AVATAR}
                alt="Google AI Study Buddy avatar"
                onError={() => setAvatarFailed(true)}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
              Google AI Assistant
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {question.subName} · {question.chName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearConversation}
              aria-label="Reset AI chat"
              title="Reset chat for this question"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google AI Assistant"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                disabled={streaming}
                onClick={() => void sendRequest(item.id, item.shortPromptLabel)}
                className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0D1424] hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors disabled:opacity-45"
              >
                <Icon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation Scroll Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 min-h-[180px]"
      >
        {renderedMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6">
            <div className="w-12 h-12 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 mb-3 bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center">
              {!avatarFailed ? (
                <img
                  src={AI_TUTOR_AVATAR}
                  alt="AI Study Buddy ready to help"
                  onError={() => setAvatarFailed(true)}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              )}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Stuck on this {question.subName} PYQ?
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] leading-relaxed">
              Tap a quick action above for a spoiler-free hint, full derivation, or ask any
              follow-up doubt below.
            </p>
          </div>
        ) : (
          renderedMessages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-md bg-blue-600 text-white px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5 bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center">
                  {!avatarFailed ? (
                    <img
                      src={AI_TUTOR_AVATAR}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0 rounded-2xl rounded-tl-md border border-slate-200/90 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0C1221] px-3.5 py-3 text-[13px] sm:text-sm text-slate-800 dark:text-slate-100">
                  {msg.error ? (
                    <div className="space-y-2.5">
                      <p className="text-xs text-rose-600 dark:text-rose-400 font-medium leading-relaxed">
                        {msg.error}
                      </p>
                      <button
                        type="button"
                        onClick={handleRetry}
                        disabled={streaming}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#12192B] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    </div>
                  ) : msg.html ? (
                    <div
                      className="pyq-ai-prose"
                      dangerouslySetInnerHTML={{__html: msg.html}}
                    />
                  ) : (
                    <div className="text-xs text-slate-500 dark:text-slate-400 py-0.5">
                      Thinking through this {question.subName} question...
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Prompt Composer */}
      <form
        onSubmit={handleCustomSubmit}
        className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 pb-safe"
      >
        <label htmlFor={inputId} className="sr-only">
          Ask Google AI Assistant about this question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id={inputId}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleCustomSubmit(e);
              }
            }}
            placeholder="Ask a doubt about this question..."
            disabled={streaming}
            className="flex-1 min-h-[42px] max-h-28 resize-none px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:opacity-60"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              aria-label="Stop generating"
              className="min-h-[42px] min-w-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send question to Google AI"
              className="min-h-[42px] min-w-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>
    </section>
  );
};
