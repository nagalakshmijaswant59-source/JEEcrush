import React, {useEffect, useRef, useState} from 'react';
import {Eraser, PenTool, RotateCcw, Trash2, X} from 'lucide-react';

interface ScratchpadDrawerProps {
  open: boolean;
  onClose: () => void;
  questionLabel: string;
}

interface Stroke {
  color: string;
  width: number;
  eraser: boolean;
  points: Array<{x: number; y: number}>;
}

const PEN_COLORS = [
  {id: 'ink', label: 'Ink', light: '#0F172A', dark: '#F1F5F9'},
  {id: 'indigo', label: 'Indigo', light: '#4F46E5', dark: '#818CF8'},
  {id: 'rose', label: 'Rose', light: '#E11D48', dark: '#FB7185'},
  {id: 'emerald', label: 'Emerald', light: '#059669', dark: '#34D399'},
];

export const ScratchpadDrawer: React.FC<ScratchpadDrawerProps> = ({
  open,
  onClose,
  questionLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [colorId, setColorId] = useState<string>('ink');
  const [strokeCount, setStrokeCount] = useState(0);

  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const redraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

    // Subtle dot grid for rough calculations
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.12)';
    for (let x = 20; x < w; x += 24) {
      for (let y = 20; y < h; y += 24) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const s of strokesRef.current) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = s.width;
      if (s.eraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.strokeStyle = s.color;
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    if (!open) return;
    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      redraw();
    };
    const id = requestAnimationFrame(resize);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', resize);
    };
  });

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {x: e.clientX - rect.left, y: e.clientY - rect.top};
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const chosen = PEN_COLORS.find((c) => c.id === colorId) || PEN_COLORS[0];
    const stroke: Stroke = {
      color: isDark ? chosen.dark : chosen.light,
      width: tool === 'eraser' ? 18 : 2.5,
      eraser: tool === 'eraser',
      points: [getPoint(e)],
    };
    activeStrokeRef.current = stroke;
    strokesRef.current.push(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(getPoint(e));
    redraw();
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
  };

  const handleUndo = () => {
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redraw();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-end bg-black/45 backdrop-blur-xs">
      <div className="w-full sm:w-[480px] h-[72vh] sm:h-full bg-white dark:bg-[#0E1526] border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-none flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Rough Sheet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{questionLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rough sheet"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11192E]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('pen')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                tool === 'pen'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Pen
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                tool === 'eraser'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Erase
            </button>

            <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

            <div className="flex items-center gap-1.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setColorId(c.id);
                    setTool('pen');
                  }}
                  aria-label={`Select ${c.label} pen`}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    colorId === c.id && tool === 'pen'
                      ? 'scale-110 border-indigo-500'
                      : 'border-transparent'
                  }`}
                  style={{backgroundColor: isDark ? c.dark : c.light}}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokeCount === 0}
              aria-label="Undo last stroke"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokeCount === 0}
              aria-label="Clear rough sheet"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 relative overflow-hidden touch-none bg-[#FCFDFF] dark:bg-[#0A101E]">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full block cursor-crosshair touch-none"
          />
        </div>
      </div>
    </div>
  );
};
