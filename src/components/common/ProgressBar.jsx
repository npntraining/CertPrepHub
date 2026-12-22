export function ProgressBar({ value = 0, label, showPercent = true, tone = 'primary' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const barColors = {
    primary: 'bg-primary-600',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };

  return (
    <div className="w-full">
      {(label || showPercent) && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
          <span>{label}</span>
          {showPercent && <span>{clamped}%</span>}
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColors[tone] || barColors.primary}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
