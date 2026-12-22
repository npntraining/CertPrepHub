const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80',
  primary: 'bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200/80',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80',
  warning: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80',
  danger: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200/80',
  info: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight ${TONES[tone] || TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
