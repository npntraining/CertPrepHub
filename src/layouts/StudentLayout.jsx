import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  CreditCard,
  User,
  Settings,
  PanelLeft,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/common/Header';
import { Footer } from '@/components/common/Footer';
import { Sidebar } from '@/components/common/Sidebar';
import { MobileDrawer } from '@/components/common/MobileDrawer';
import { Button } from '@/components/common/Button';

const STUDENT_SECTIONS = [
  {
    title: 'Learning',
    items: [
      { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/student/my-certificates', label: 'My Certificates', icon: BookOpen },
      { to: '/student/subscriptions', label: 'Subscriptions', icon: CreditCard },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/student/profile', label: 'Profile', icon: User },
      { to: '/student/settings', label: 'Settings', icon: Settings },
    ],
  },
];

function StudentSidebarHeader({ user, profile }) {
  const displayName = profile?.fullName || user?.displayName || 'Student';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="mb-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
      <div className="flex items-center gap-2.5">
        {user?.photoURL ? (
          <img
            src={user.photoURL}
            alt={displayName}
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-600 text-xs font-bold text-white">
            {initial}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
          <p className="truncate text-[11px] text-slate-500">{user?.email || 'Student Account'}</p>
        </div>
      </div>
      <Link
        to="/certificates"
        className="mt-2.5 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-primary-600 ring-1 ring-inset ring-slate-200 hover:bg-primary-50"
      >
        <span>Browse Certificates</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function StudentLayout() {
  const { user, profile } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="container-page flex flex-1 gap-6 py-6 lg:py-8">
        <div className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24 card-surface p-3.5">
            <StudentSidebarHeader user={user} profile={profile} />
            <Sidebar sections={STUDENT_SECTIONS} title="Student Portal" />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-card lg:hidden">
            <Button variant="secondary" size="sm" onClick={() => setSidebarOpen(true)}>
              <PanelLeft className="h-4 w-4" />
              Student Menu
            </Button>
            <Link
              to="/certificates"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline"
            >
              Certificates
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <Outlet />
        </div>
      </div>

      <Footer />

      <MobileDrawer open={sidebarOpen} onClose={() => setSidebarOpen(false)} title="Student Portal">
        <StudentSidebarHeader user={user} profile={profile} />
        <Sidebar sections={STUDENT_SECTIONS} onNavigate={() => setSidebarOpen(false)} />
      </MobileDrawer>
    </div>
  );
}
