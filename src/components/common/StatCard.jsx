import { Card } from './Card';

export function StatCard({ title, value, subtitle, icon: Icon, tone = 'primary' }) {
  const toneStyles = {
    primary: 'bg-primary-50 text-primary-600 ring-1 ring-inset ring-primary-100',
    success: 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100',
    warning: 'bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100',
    danger: 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-100',
    neutral: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
  };

  return (
    <Card className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="mt-2 font-display text-2xl font-bold tracking-tight tabular-nums text-slate-900">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        )}
      </div>
      {Icon && (
        <div className={`shrink-0 rounded-xl p-2.5 ${toneStyles[tone] || toneStyles.primary}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </Card>
  );
}
