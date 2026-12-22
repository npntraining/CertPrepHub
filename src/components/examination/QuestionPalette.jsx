import { Check, Flag, Circle, Minus } from 'lucide-react';

const STATE_CONFIG = {
  answered: {
    label: 'Answered',
    badgeClass:
      'border-emerald-600 bg-emerald-600 text-white',
    icon: Check,
    symbol: '✓',
  },
  not_answered: {
    label: 'Not Answered',
    badgeClass:
      'border-red-300 bg-red-50 text-red-700',
    icon: Minus,
    symbol: '—',
  },
  marked: {
    label: 'Marked for Review',
    badgeClass:
      'border-amber-500 bg-amber-500 text-white',
    icon: Flag,
    symbol: '⚑',
  },
  answered_marked: {
    label: 'Answered & Marked',
    badgeClass:
      'border-primary-600 bg-primary-600 text-white ring-2 ring-amber-400',
    icon: Flag,
    symbol: '★',
  },
  not_visited: {
    label: 'Not Visited',
    badgeClass:
      'border-slate-300 bg-white text-slate-700',
    icon: Circle,
    symbol: '○',
  },
};

export function QuestionPalette({
  questions = [],
  currentIndex = 0,
  getQuestionState,
  onSelectQuestion,
  stateConfig = STATE_CONFIG,
  defaultStateKey = 'not_visited',
}) {
  const fallbackCfg = stateConfig[defaultStateKey] || Object.values(stateConfig)[0];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-2" role="navigation" aria-label="Question palette">
        {questions.map((q, idx) => {
          const state = getQuestionState(q.id);
          const cfg = stateConfig[state] || fallbackCfg;
          const isCurrent = idx === currentIndex;

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              aria-label={`Question ${idx + 1}: ${cfg.label}${isCurrent ? ' (Current)' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative flex h-10 items-center justify-center rounded-lg border text-xs font-semibold transition-transform focus-ring ${cfg.badgeClass} ${
                isCurrent ? 'ring-2 ring-slate-900 ring-offset-2 scale-105' : ''
              }`}
            >
              <span>{idx + 1}</span>
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-bold text-slate-900 shadow"
              >
                {cfg.symbol}
              </span>
            </button>
          );
        })}
      </div>

      {/* Accessible Legend (icons + symbols + colors, never color-only) */}
      <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
        <p className="font-semibold text-slate-700">Status Legend</p>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {Object.entries(stateConfig).map(([key, cfg]) => (
            <div key={key} className="flex items-center gap-2 text-slate-600">
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${cfg.badgeClass}`}
              >
                {cfg.symbol}
              </span>
              <span>{cfg.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
