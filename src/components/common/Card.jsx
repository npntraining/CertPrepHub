export function Card({ children, className = '', padding = 'p-5 sm:p-6', interactive = false, ...props }) {
  return (
    <div
      className={`card-surface ${
        interactive ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-card-hover' : ''
      } ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {title && (
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        )}
        {subtitle && (
          <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
