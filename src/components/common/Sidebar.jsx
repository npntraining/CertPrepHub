import { NavLink } from 'react-router-dom';

function SidebarLink({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all focus-ring ${
          isActive
            ? 'bg-primary-50 font-semibold text-primary-700 ring-1 ring-inset ring-primary-200/70'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`
      }
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
}

export function Sidebar({ items = [], sections = null, title, onNavigate }) {
  return (
    <aside className="w-full">
      {Array.isArray(sections) && sections.length > 0 ? (
        <div className="space-y-4">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {section.title}
              </p>
              <nav className="space-y-0.5" aria-label={section.title}>
                {section.items.map((item) => (
                  <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
                ))}
              </nav>
            </div>
          ))}
        </div>
      ) : (
        <>
          {title && (
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {title}
            </p>
          )}
          <nav className="space-y-1" aria-label={title || 'Sidebar navigation'}>
            {items.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </nav>
        </>
      )}
    </aside>
  );
}
