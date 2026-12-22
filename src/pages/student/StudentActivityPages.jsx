import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudentEnrolledCertificates } from '@/services/studentService';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ProgressBar } from '@/components/common/ProgressBar';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';

export function MyCoursesPage() {
  const { user } = useAuth();
  const { data: myCerts = [], isLoading } = useQuery({
    queryKey: ['student', 'enrolledCertificates', user?.uid],
    enabled: Boolean(user?.uid),
    queryFn: () => fetchStudentEnrolledCertificates(user.uid),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Certificates</h1>
        <p className="text-sm text-slate-600">
          Certificates where you hold an active access pass or have enrolled in tests.
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : myCerts.length === 0 ? (
        <EmptyState
          title="No certificates started yet"
          description="Subscribe to a certificate pass or enroll in any practice or mock test to see it here."
          action={
            <Link to="/certificates">
              <Button>Browse Certificates</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {myCerts.map((c) => (
            <Card key={c.certificationId} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={c.hasActiveSubscription ? 'success' : 'neutral'}>
                    {c.hasActiveSubscription ? 'Active Pass' : 'Enrolled'}
                  </Badge>
                  <span className="text-xs text-slate-500">
                    {c.enrolledTestsCount} tests • {c.attemptsCount} attempts
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900">{c.title}</h2>
                {c.shortDescription && (
                  <p className="text-sm text-slate-600">{c.shortDescription}</p>
                )}
              </div>
              <ProgressBar
                value={c.completionPercentage || 0}
                label={`${c.completedRequiredTestsCount || 0} of ${c.totalRequiredTestsCount || 0} required tests`}
              />
              <div className="flex flex-wrap gap-2">
                <Link to={`/student/dashboard/${c.certificationId}`}>
                  <Button size="sm">Open Details</Button>
                </Link>
                <Link to={`/certificates/${c.slug}`}>
                  <Button size="sm" variant="secondary">Browse Tests</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
