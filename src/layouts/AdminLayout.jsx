import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderTree,
  BookOpen,
  Layers,
  FileText,
  Database,
  Upload,
  Users,
  ClipboardCheck,
  CreditCard,
  Activity,
  Award,
  FileBarChart,
  Settings,
  ScrollText,
  PanelLeft,
} from 'lucide-react';
import { Header } from '@/components/common/Header';
import { Sidebar } from '@/components/common/Sidebar';
import { MobileDrawer } from '@/components/common/MobileDrawer';
import { Button } from '@/components/common/Button';

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/certificates', label: 'Certificates', icon: BookOpen },
  { to: '/admin/modules', label: 'Modules', icon: Layers },
  { to: '/admin/tests', label: 'Tests', icon: FileText },
  { to: '/admin/question-bank', label: 'Question Bank', icon: Database },
  { to: '/admin/import-json', label: 'Import JSON', icon: Upload },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/enrollments', label: 'Enrollments', icon: ClipboardCheck },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/admin/attempts', label: 'Attempts', icon: Activity },
  { to: '/admin/results', label: 'Results', icon: Award },
  { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
];

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="container-page flex flex-1 gap-6 py-6">
        <div className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-24 card-surface p-3">
            <Sidebar items={ADMIN_NAV} title="Administration" />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-4 lg:hidden">
            <Button variant="secondary" size="sm" onClick={() => setSidebarOpen(true)}>
              <PanelLeft className="h-4 w-4" />
              Admin Menu
            </Button>
          </div>
          <Outlet />
        </div>
      </div>

      <MobileDrawer open={sidebarOpen} onClose={() => setSidebarOpen(false)} title="Administration">
        <Sidebar items={ADMIN_NAV} onNavigate={() => setSidebarOpen(false)} />
      </MobileDrawer>
    </div>
  );
}
