import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CreditCard, CheckCircle2, Clock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCourses } from '@/hooks/useCatalog';
import {
  formatInr,
  getUserSubscriptions,
  isSubscriptionCurrentlyActive,
} from '@/services/subscriptionService';
import { formatDate, formatDateTime } from '@/utils/format';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { CheckoutModal } from '@/components/subscriptions/CheckoutModal';

export function SubscriptionsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: courses = [] } = useCourses();
  const [renewTarget, setRenewTarget] = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['student', 'subscriptions', user?.uid],
    enabled: Boolean(user?.uid),
    queryFn: getUserSubscriptions,
  });

  const subscriptions = data?.subscriptions || [];
  const payments = data?.payments || [];
  const courseMap = Object.fromEntries(courses.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Subscriptions & Payments</h1>
          <p className="text-sm text-slate-600">
            Manage your active 6-month and 1-year certificate plans and view payment history.
          </p>
        </div>
        <Link to="/pricing">
          <Button size="sm">
            <CreditCard className="h-4 w-4" />
            Browse Certificate Plans
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : subscriptions.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No certificate subscriptions yet"
          description="Subscribe to a 6-month or 1-year certificate plan to unlock practice tests and mock exams."
          action={
            <Link to="/pricing">
              <Button>View Certificate Plans</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {subscriptions.map((sub) => {
            const active = isSubscriptionCurrentlyActive(sub);
            const course = courseMap[sub.courseId];
            return (
              <Card key={sub.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{sub.courseTitle}</h2>
                    <p className="text-xs text-slate-500">Plan: {sub.planLabel}</p>
                  </div>
                  <Badge tone={active ? 'success' : 'danger'}>
                    {active ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" /> {sub.status === 'revoked' ? 'Revoked' : 'Expired'}
                      </>
                    )}
                  </Badge>
                </div>

                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                  <p>Started: {formatDate(sub.startedAt)}</p>
                  <p>
                    Valid Until:{' '}
                    <strong className="text-slate-900">{formatDate(sub.expiresAt)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {course && (
                    <Link to={`/certificates/${course.slug}`}>
                      <Button size="sm" variant="secondary">Open Certificate</Button>
                    </Link>
                  )}
                  {course && (
                    <Button
                      size="sm"
                      onClick={() => setRenewTarget({ course, planId: sub.planId || '1_year' })}
                    >
                      {active ? 'Extend Plan' : 'Renew Plan'}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="space-y-4">
        <CardHeader title="Payment History" />
        <DataTable
          data={payments}
          emptyTitle="No payment transactions yet"
          columns={[
            { key: 'courseTitle', header: 'Certificate' },
            { key: 'planLabel', header: 'Plan' },
            { key: 'amount', header: 'Amount', render: (p) => formatInr(p.amount) },
            {
              key: 'status',
              header: 'Status',
              render: (p) => (
                <Badge tone={p.status === 'paid' ? 'success' : 'neutral'}>{p.status}</Badge>
              ),
            },
            { key: 'mode', header: 'Gateway', render: (p) => p.mode || 'razorpay' },
            { key: 'createdAt', header: 'Date', render: (p) => formatDateTime(p.createdAt) },
          ]}
        />
      </Card>

      <CheckoutModal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        course={renewTarget?.course}
        planId={renewTarget?.planId}
        onSuccess={async () => {
          await refetch();
          qc.invalidateQueries({ queryKey: ['student'] });
        }}
      />
    </div>
  );
}
