import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { useCourseBySlug, useCourseModules, useFreePracticeTest, useTests } from '@/hooks/useCatalog';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getDoc } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { certificationRef, resolveUserIdFromAuthUid } from '@/utils/firestorePaths';
import { formatInr, getCoursePricing, getCourseSubscriptionStatus } from '@/services/subscriptionService';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Tabs } from '@/components/common/Tabs';
import { ProgressBar } from '@/components/common/ProgressBar';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { ModuleCard } from '@/components/courses/ModuleCard';
import { TestCard } from '@/components/tests/TestCard';
import { FreePracticeTestPanel } from '@/components/tests/FreePracticeTestPanel';
import { CoursePricingSelector } from '@/components/subscriptions/CoursePricingSelector';
import { CheckoutModal } from '@/components/subscriptions/CheckoutModal';
import { formatDate, formatDifficulty } from '@/utils/format';

export function CourseDetailsPage() {
  const { courseSlug } = useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selectedTab, setSelectedTab] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState('1_year');
  const [checkoutPlan, setCheckoutPlan] = useState(null);

  const { data: course, isLoading: courseLoading } = useCourseBySlug(courseSlug);
  const { data: modules = [], isLoading: modLoading } = useCourseModules(course?.id);
  const { data: tests = [] } = useTests(course ? { courseId: course.id } : {});
  const { data: freeTest } = useFreePracticeTest(course);

  const { data: progress } = useQuery({
    queryKey: ['student', 'courseProgress', user?.uid, course?.id],
    enabled: Boolean(user?.uid && course?.id && db),
    queryFn: async () => {
      const userId = await resolveUserIdFromAuthUid(db, user.uid);
      if (!userId) return null;
      const snap = await getDoc(certificationRef(db, userId, course.id));
      return snap.exists() ? snap.data()?.progress || null : null;
    },
  });

  const { data: subData, refetch: refetchSub } = useQuery({
    queryKey: ['student', 'courseSub', user?.uid, course?.id],
    enabled: Boolean(user?.uid && course?.id),
    queryFn: () => getCourseSubscriptionStatus(course.id),
  });

  if (courseLoading) {
    return (
      <div className="container-page space-y-6 py-10">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="container-page py-16">
        <EmptyState
          title="Certificate not found"
          description="This certificate does not exist or is not currently published."
          action={
            <Link to="/certificates" className="text-sm font-medium text-primary-600 hover:underline">
              Back to Certificates
            </Link>
          }
        />
      </div>
    );
  }

  const practiceTests = tests.filter((t) => t.type === 'practice');
  const mockTests = tests.filter((t) => t.type === 'mock');
  const hasFreeTest = Boolean(freeTest?.questions?.length);
  const tabs = [
    ...(hasFreeTest
      ? [{ id: 'free', label: 'Free Practice Test', count: freeTest.questions.length }]
      : []),
    { id: 'modules', label: 'Domain-Wise Practice Tests', count: modules.length },
    { id: 'practice', label: 'All-Domain Practice Tests', count: practiceTests.length },
    { id: 'mock', label: 'Full-Length Mock Tests', count: mockTests.length },
  ];
  const defaultTab = hasFreeTest ? 'free' : 'modules';
  const activeTab =
    selectedTab && tabs.some((t) => t.id === selectedTab) ? selectedTab : defaultTab;
  const questionTotal =
    course.totalQuestions ?? tests.reduce((s, t) => s + (t.questionCount || 0), 0);
  const hasActiveSub = Boolean(subData?.hasActiveSubscription);
  const activeSub = subData?.subscription || null;
  const pricing = getCoursePricing(course);
  const activePassPrice = selectedPlan === '1_year' ? pricing.oneYearPrice : pricing.sixMonthPrice;
  const activePassMonthly =
    selectedPlan === '1_year'
      ? Math.round(pricing.oneYearPrice / 12)
      : Math.round(pricing.sixMonthPrice / 6);

  const handleSelectPlan = (planId) => {
    if (!user) {
      navigate(`/login?returnTo=${encodeURIComponent(`/certificates/${course.slug}`)}`);
      return;
    }
    if (!profile?.profileCompleted) {
      navigate(`/student/onboarding?returnTo=${encodeURIComponent(`/certificates/${course.slug}`)}`);
      return;
    }
    setCheckoutPlan(planId);
  };

  return (
    <div className="container-page space-y-8 py-10">
      <Link
        to="/certificates"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-primary-600"
      >
        <ArrowLeft className="h-4 w-4" />
        All Certificates
      </Link>

      {/* 2-Column Responsive Hero & Access Pass */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <Card padding="p-0" className="overflow-hidden lg:col-span-7">
          <div className="h-1.5 w-full bg-primary-600" aria-hidden="true" />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{formatDifficulty(course.difficulty)}</Badge>
              {hasActiveSub ? (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Subscribed ({activeSub?.planLabel}) until {formatDate(activeSub?.expiresAt)}
                </Badge>
              ) : (
                <Badge tone="warning">
                  <Lock className="h-3 w-3" />
                  Subscription Required (6M / 1Y)
                </Badge>
              )}
              {(course.tags || []).map((tag) => (
                <Badge key={tag} tone="neutral">{tag}</Badge>
              ))}
            </div>
            <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {course.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {course.description}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="font-display text-lg font-bold tabular-nums text-slate-900">
                  {modules.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">Domain-Wise</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="font-display text-lg font-bold tabular-nums text-slate-900">
                  {practiceTests.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">All-Domain Practice</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="font-display text-lg font-bold tabular-nums text-slate-900">
                  {mockTests.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">Full-Length Mocks</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="font-display text-lg font-bold tabular-nums text-slate-900">
                  {questionTotal}
                </p>
                <p className="text-[11px] font-medium text-slate-500">Questions</p>
              </div>
            </div>

            {user && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900">
                    <CheckCircle2 className="h-4 w-4 text-success" />
                    Your Certificate Progress
                  </span>
                  <span className="text-xs text-slate-600">
                    {progress?.completedRequiredTestsCount || 0} / {course.requiredTestsCount || 0} required tests
                  </span>
                </div>
                <div className="mt-2.5">
                  <ProgressBar value={progress?.completionPercentage || 0} showPercent />
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Certificate Access Pass */}
        <Card className="border-primary-200/80 shadow-elevated lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
              {hasActiveSub ? 'Active Access Pass' : 'Certificate Access Pass'}
            </span>
            {pricing.savingsPct > 0 && selectedPlan === '1_year' && (
              <Badge tone="primary">Save {pricing.savingsPct}%</Badge>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            {[
              { id: '6_months', label: '6 Months' },
              { id: '1_year', label: '1 Year' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedPlan(opt.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-ring ${
                  selectedPlan === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-baseline gap-2">
            <span className="font-display text-3xl font-extrabold tabular-nums text-slate-900">
              {formatInr(activePassPrice)}
            </span>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              (~{formatInr(activePassMonthly)}/mo)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {selectedPlan === '1_year' ? '365 days full certificate access' : '180 days full certificate access'}
          </p>

          <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              All {modules.length} domain-wise &amp; {practiceTests.length} all-domain practice tests
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              All {mockTests.length} full-length mock tests &amp; detailed reviews
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary-600" />
              Instant activation via Razorpay (UPI, Cards, Netbanking)
            </li>
          </ul>

          <div className="mt-5">
            <Button
              size="lg"
              className="w-full"
              onClick={() => handleSelectPlan(selectedPlan)}
            >
              <CreditCard className="h-4 w-4" />
              {hasActiveSub
                ? `Extend by ${selectedPlan === '1_year' ? '1 Year' : '6 Months'}`
                : `Unlock for ${formatInr(activePassPrice)}`}
            </Button>
          </div>
        </Card>
      </div>

      <div>
        <Tabs
          activeTab={activeTab}
          onChange={setSelectedTab}
          tabs={tabs}
        />

        <div className="mt-6">
          {activeTab === 'free' && hasFreeTest && (
            <FreePracticeTestPanel
              test={freeTest}
              hasActiveSubscription={hasActiveSub}
              onUnlockClick={() => handleSelectPlan(selectedPlan)}
            />
          )}

          {activeTab === 'modules' && (
            <div className="space-y-4">
              {modLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : modules.length === 0 ? (
                <EmptyState
                  title="No domain-wise practice tests available"
                  description="Domain-wise practice drills for this certificate will appear here."
                />
              ) : (
                modules.map((mod) => (
                  <ModuleCard key={mod.id} module={mod} courseSlug={course.slug} />
                ))
              )}
            </div>
          )}

          {activeTab === 'practice' && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {practiceTests.length === 0 ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <EmptyState title="No all-domain practice tests available" />
                </div>
              ) : (
                practiceTests.map((t) => (
                  <TestCard key={t.id} test={t} hasActiveSubscription={hasActiveSub} />
                ))
              )}
            </div>
          )}

          {activeTab === 'mock' && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {mockTests.length === 0 ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <EmptyState title="No full-length mock tests available" />
                </div>
              ) : (
                mockTests.map((t) => (
                  <TestCard key={t.id} test={t} hasActiveSubscription={hasActiveSub} />
                ))
              )}
            </div>
          )}
        </div>
      </div>

      

      <CheckoutModal
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        course={course}
        planId={checkoutPlan || '1_year'}
        onSuccess={async () => {
          await refetchSub();
          qc.invalidateQueries({ queryKey: ['student'] });
        }}
      />
    </div>
  );
}
