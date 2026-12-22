import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Skeleton } from '@/components/common/Skeleton';

export function ProtectedRoute({ requireCompletedProfile = false }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="container-page space-y-4 py-12">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (profile?.accountStatus === 'suspended') {
    return <Navigate to="/unauthorized" replace />;
  }

  if (
    requireCompletedProfile &&
    profile &&
    !profile.profileCompleted &&
    location.pathname !== '/student/onboarding'
  ) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/student/onboarding?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  return <Outlet />;
}
