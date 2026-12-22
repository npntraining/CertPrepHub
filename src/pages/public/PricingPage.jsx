import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, ShieldCheck } from 'lucide-react';
import { useCourses } from '@/hooks/useCatalog';
import { useAuth } from '@/contexts/AuthContext';
import {
  formatInr,
  getCoursePricing,
  getUserSubscriptions,
  isSubscriptionCurrentlyActive,
} from '@/services/subscriptionService';
import { formatDate } from '@/utils/format';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { Skeleton } from '@/components/common/Skeleton';
import { CoursePricingSelector } from '@/components/subscriptions/CoursePricingSelector';
import { CheckoutModal } from '@/components/subscriptions/CheckoutModal';

export function PricingPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: courses = [], isLoading } = useCourses();

  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const selectedCourseId =
    searchParams.get('certificate') || searchParams.get('course') || courses[0]?.id || '';
  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;

  const { data: subData, refetch: refetchSubs } = useQuery({
    queryKey: ['student', 'subscriptions', user?.uid],
    enabled: Boolean(user?.uid),
    queryFn: getUserSubscriptions,
  });

  const subByCourse = Object.fromEntries(
    (subData?.subscriptions || []).map((s) => [s.courseId, s])
  );
  const activeSub = selectedCourse ? subByCourse[selectedCourse.id] : null;
  const isActive = isSubscriptionCurrentlyActive(activeSub);

  const handleSelectCourse = (courseId) => {
    const next = new URLSearchParams(searchParams);
    next.delete('course');
    next.set('certificate', courseId);
    setSearchParams(next, { replace: true });
  };

  const handleSelectPlan = (planId) => {
    if (!selectedCourse) return;
    if (!user) {
      navigate(`/login?returnTo=${encodeURIComponent(`/pricing?certificate=${selectedCourse.id}`)}`);
      return;
    }
    if (!profile?.profileCompleted) {
      navigate(
        `/student/onboarding?returnTo=${encodeURIComponent(`/pricing?certificate=${selectedCourse.id}`)}`
      );
      return;
    }
    setCheckoutPlan(planId);
  };

  return (
    <div className="container-page space-y-12 py-12">
      <div className="mx-auto max-w-3xl text-center">
        <Badge tone="primary">Flexible Per-Certificate Subscriptions</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Choose Your Certificate &amp; Plan (6 Months or 1 Year)
        </h1>
        <p className="mt-3 text-sm text-slate-600 sm:text-base">
          Register once, pick a 6-month or 1-year subscription for any certificate (AWS, GCP,
          Databricks, Azure, Python), and unlock every practice test and mock examination in that
          certificate.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : (
        <>
          {/* Certificate Selector */}
          <div className="space-y-4">
            <h2 className="text-center text-sm font-semibold uppercase tracking-wider text-slate-500">
              1. Select a Certificate
            </h2>
            <div className="flex flex-wrap justify-center gap-2.5">
              {courses.map((c) => {
                const selected = c.id === selectedCourse?.id;
                const unlocked = isSubscriptionCurrentlyActive(subByCourse[c.id]);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCourse(c.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors focus-ring ${
                      selected
                        ? 'border-primary-600 bg-primary-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>{c.title}</span>
                    {unlocked && (
                      <CheckCircle2
                        className={`h-4 w-4 ${selected ? 'text-white' : 'text-success'}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedCourse && (
            <div className="mx-auto max-w-4xl space-y-5">
              <Card className="flex flex-wrap items-center justify-between gap-4 bg-slate-50">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selectedCourse.title}</h2>
                  <p className="text-xs text-slate-600">
                    {selectedCourse.moduleCount ?? 0} Modules •{' '}
                    {selectedCourse.practiceTestCount ?? 0} Practice Tests •{' '}
                    {selectedCourse.mockTestCount ?? 0} Mock Exams •{' '}
                    {selectedCourse.totalQuestions ?? 0} Questions
                  </p>
                </div>
                {isActive ? (
                  <Badge tone="success">
                    Active ({activeSub.planLabel}) until {formatDate(activeSub.expiresAt)}
                  </Badge>
                ) : (
                  <Link
                    to={`/certificates/${selectedCourse.slug}`}
                    className="text-xs font-semibold text-primary-600 hover:underline"
                  >
                    Inspect Practice Tests →
                  </Link>
                )}
              </Card>

              <CoursePricingSelector
                course={selectedCourse}
                activeSubscription={activeSub}
                onSelectPlan={handleSelectPlan}
              />

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-primary-600" />
                  Razorpay Secured Checkout (UPI, Cards, Netbanking)
                </span>
                <span>• Instant Certificate Activation</span>
                <span>• Server-Authoritative Validity Tracking</span>
              </div>
            </div>
          )}

          {/* Comparison across all certificates */}
          <div className="space-y-4 pt-4">
            <h2 className="text-xl font-bold text-slate-900">All Certificate Plans at a Glance</h2>

            {/* Mobile Cards */}
            <div className="grid gap-3 md:hidden">
              {courses.map((c) => {
                const { sixMonthPrice, oneYearPrice } = getCoursePricing(c);
                const unlocked = isSubscriptionCurrentlyActive(subByCourse[c.id]);
                return (
                  <Card key={c.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/certificates/${c.slug}`}
                        className="font-semibold text-slate-900 hover:text-primary-600"
                      >
                        {c.title}
                      </Link>
                      {unlocked && <Badge tone="success">Subscribed</Badge>}
                    </div>
                    <p className="text-xs text-slate-500">
                      {c.practiceTestCount ?? 0} Practice • {c.mockTestCount ?? 0} Mock
                    </p>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                      <span className="tabular-nums">
                        6 Mo: <strong>{formatInr(sixMonthPrice)}</strong> • 1 Yr:{' '}
                        <strong className="text-primary-700">{formatInr(oneYearPrice)}</strong>
                      </span>
                      {!unlocked && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            handleSelectCourse(c.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Select
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <DataTable
                data={courses}
                columns={[
                  {
                    key: 'title',
                    header: 'Certificate',
                    render: (c) => (
                      <Link
                        to={`/certificates/${c.slug}`}
                        className="font-semibold text-slate-900 hover:text-primary-600"
                      >
                        {c.title}
                      </Link>
                    ),
                  },
                  {
                    key: 'tests',
                    header: 'Included Tests',
                    render: (c) =>
                      `${c.practiceTestCount ?? 0} Practice • ${c.mockTestCount ?? 0} Mock`,
                  },
                  {
                    key: 'sixMonth',
                    header: '6 Months',
                    render: (c) => (
                      <span className="tabular-nums">{formatInr(getCoursePricing(c).sixMonthPrice)}</span>
                    ),
                  },
                  {
                    key: 'oneYear',
                    header: '1 Year',
                    render: (c) => (
                      <span className="font-semibold tabular-nums text-primary-700">
                        {formatInr(getCoursePricing(c).oneYearPrice)}
                      </span>
                    ),
                  },
                  {
                    key: 'action',
                    header: 'Action',
                    render: (c) =>
                      isSubscriptionCurrentlyActive(subByCourse[c.id]) ? (
                        <Badge tone="success">Subscribed</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            handleSelectCourse(c.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Select
                        </Button>
                      ),
                  },
                ]}
              />
            </div>
          </div>
        </>
      )}

      <CheckoutModal
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        course={selectedCourse}
        planId={checkoutPlan || '1_year'}
        onSuccess={async () => {
          await refetchSubs();
          qc.invalidateQueries({ queryKey: ['student'] });
        }}
      />
    </div>
  );
}
