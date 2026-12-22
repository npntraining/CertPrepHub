import { Link } from 'react-router-dom';
import { ShieldAlert, FileQuestion } from 'lucide-react';
import { Button } from '@/components/common/Button';

export function NotFoundPage() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <FileQuestion className="h-12 w-12 text-primary-600" />
      <h1 className="mt-4 text-3xl font-bold text-slate-900">404 â€” Page Not Found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The page you requested could not be found or may have moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to Homepage</Button>
      </Link>
    </div>
  );
}

export function UnauthorizedPage() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <ShieldAlert className="h-12 w-12 text-danger" />
      <h1 className="mt-4 text-3xl font-bold text-slate-900">Access Restricted</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        You do not have permission to view this area. Administrator custom claims are required for
        admin routes.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/">
          <Button variant="secondary">Homepage</Button>
        </Link>
        <Link to="/student/dashboard">
          <Button>Student Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
