import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatSecondsClock } from '@/utils/format';

export function ExamTimer({
  isTimed,
  expiresAt,
  durationMinutes = 0,
  serverTimeOffsetMs = 0,
  onTimeWarning,
  onExpire,
}) {
  const expiredCalledRef = useRef(false);
  const firedWarningsRef = useRef(new Set());

  const computeRemaining = () => {
    if (!isTimed || !expiresAt) return null;
    const expiryMs = new Date(expiresAt).getTime();
    const serverNowMs = Date.now() + serverTimeOffsetMs;
    return Math.max(0, Math.floor((expiryMs - serverNowMs) / 1000));
  };

  const [remainingSeconds, setRemainingSeconds] = useState(computeRemaining);

  useEffect(() => {
    firedWarningsRef.current = new Set();
    expiredCalledRef.current = false;
  }, [expiresAt]);

  useEffect(() => {
    if (!isTimed || !expiresAt) return undefined;

    const tick = () => {
      const next = computeRemaining();
      setRemainingSeconds(next);

      if (next !== null && next > 0) {
        if (
          next <= 300 &&
          next > 60 &&
          Number(durationMinutes) > 5 &&
          !firedWarningsRef.current.has('5min')
        ) {
          firedWarningsRef.current.add('5min');
          onTimeWarning?.('5min');
        }
        if (next <= 60 && !firedWarningsRef.current.has('1min')) {
          firedWarningsRef.current.add('1min');
          onTimeWarning?.('1min');
        }
      }

      if (next !== null && next <= 0 && !expiredCalledRef.current) {
        expiredCalledRef.current = true;
        onExpire?.();
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimed, expiresAt, durationMinutes, serverTimeOffsetMs]);

  if (!isTimed) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
        <Clock className="h-4 w-4 text-primary-600" />
        <span>Untimed</span>
      </div>
    );
  }

  const isCritical = remainingSeconds !== null && remainingSeconds <= 120;
  const isWarning = remainingSeconds !== null && remainingSeconds <= 300 && !isCritical;

  return (
    <div
      role="timer"
      aria-live="polite"
      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums shadow-sm ${
        isCritical
          ? 'border-red-300 bg-red-50 text-danger'
          : isWarning
          ? 'border-amber-300 bg-amber-50 text-amber-800'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <Clock className="h-4 w-4 shrink-0" />
      <span>{formatSecondsClock(remainingSeconds)}</span>
    </div>
  );
}
