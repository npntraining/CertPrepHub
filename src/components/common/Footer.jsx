import { Link, useLocation } from 'react-router-dom';

const FOOTER_LINKS = [
  { to: '/certificates', label: 'Certificates' },
  // { to: '/practice-tests', label: 'Practice Tests' },
  // { to: '/mock-tests', label: 'Mock Tests' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/#faq', label: 'FAQ' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/legal', label: 'Privacy & Terms' },
];

export function Footer() {
  const location = useLocation();

  const handleLinkClick = (to) => {
    if (to === '/#faq' && location.pathname === '/') {
      requestAnimationFrame(() => {
        document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  return (
    <footer className="border-t border-slate-200/90 bg-white">
      <div className="container-page flex flex-col items-center justify-between gap-3 py-5 sm:flex-row">
        <div className="flex items-center gap-2.5 text-xs text-slate-500">
          <Link
            to="/"
            className="brand-wordmark rounded-lg no-underline focus-ring"
          >
            CertiPro
          </Link>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span>© {new Date().getFullYear()} All rights reserved.</span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => handleLinkClick(item.to)}
              className="transition-colors hover:text-primary-600 focus-ring rounded"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
