import { Link } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';

const FOOTER_LINKS = [
  { to: '/certificates', label: 'Certificates' },
  // { to: '/practice-tests', label: 'Practice Tests' },
  // { to: '/mock-tests', label: 'Mock Tests' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/faq', label: 'FAQ' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/privacy-policy', label: 'Privacy' },
  { to: '/terms-and-conditions', label: 'Terms' },
];

export function Footer() {
  return (
    <footer className="border-t border-slate-200/90 bg-white">
      <div className="container-page flex flex-col items-center justify-between gap-3 py-5 sm:flex-row">
        <div className="flex items-center gap-2.5 text-xs text-slate-500">
          <Link to="/" className="flex items-center gap-2 rounded-lg focus-ring">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-extrabold tracking-tight text-slate-900">
              CertPrepHub
            </span>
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
