import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  HelpCircle,
  Lock,
  PlayCircle,
  Repeat,
  ShieldAlert,
} from 'lucide-react';
import { useCourses, useTestById } from '@/hooks/useCatalog';
import { useAuth } from '@/contexts/AuthContext';
import { enrollInTest, getEnrollmentStatus } from '@/services/studentService';
import { startTestAttempt } from '@/services/examService';
import { resolveTestActionState } from '@/utils/testAction';
import { formatDate, formatDifficulty, formatDuration } from '@/utils/format';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { EnrollmentModal } from '@/components/tests/EnrollmentModal';
import { CoursePricingSelector } from '@/components/subscriptions/CoursePricingSelector';
import { CheckoutModal } from '@/components/subscriptions/CheckoutModal';

export function TestDetailsPage() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();

  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [enrolling, setEnrolling] = useState(false);
  const [starting, setStarting] = useState(false);
  const [confirmReady, setConfirmReady] = useState(false);

  const { data: test, isLoading } = useTestById(testId);
  const { data: courses = [] } = useCourses();
  const course = courses.find((c) => c.id === test?.courseId) || null;

  const { data: statusData, refetch: refetchStatus } = useQuery({
    queryKey: ['student', 'enrollmentStatus', user?.uid, testId],
    enabled: Boolean(user?.uid && testId),
    queryFn: () => getEnrollmentStatus(testId),
  });

  if (isLoading) {
    return (
      <div className="container-page space-y-5 py-10">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="container-page py-16">
        <EmptyState
          title="Test not found"
          description="This test does not exist, is unpublished, or has been archived."
          action={
            <Link to="/certificates" className="text-sm font-medium text-primary-600 hover:underline">
              Explore Certificates
            </Link>
          }
        />
      </div>
    );
  }

  const enrollment = statusData?.enrollment || null;
  const activeAttempt = statusData?.activeAttempt || null;
  const latestResult = statusData?.latestResult || null;
  const subscription = statusData?.subscription || null;
  const hasActiveSubscription =
    test.isFree === true || Boolean(statusData?.hasActiveSubscription);

  const action = resolveTestActionState({
    user,
    test,
    enrollment,
    activeAttempt,
    latestResult,
    hasActiveSubscription,
  });

  const handleOpenEnroll = () => {
    if (!user) {
      navigate(`/login?returnTo=${encodeURIComponent(`/tests/${test.id}`)}`);
      return;
    }
    if (!profile?.profileCompleted) {
      navigate(`/student/onboarding?returnTo=${encodeURIComponent(`/tests/${test.id}`)}`);
      return;
    }
    if (!hasActiveSubscription) {
      setCheckoutPlan('1_year');
      return;
    }
    setEnrollModalOpen(true);
  };

  const handleConfirmEnroll = async (accepted) => {
    try {
      setEnrolling(true);
      await enrollInTest({ testId: test.id, acceptedInstructions: accepted });
      notifySuccess('Enrolled successfully', 'You can now start the examination when ready.');
      setEnrollModalOpen(false);
      await refetchStatus();
      queryClient.invalidateQueries({ queryKey: ['student'] });
    } catch (err) {
      notifyError('Enrollment failed', err?.message || 'Could not complete enrollment.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleStartTest = async () => {
    if (action.actionType === 'resume' && action.attemptId) {
      navigate(`/student/exam/${action.attemptId}`);
      return;
    }
    if (!confirmReady) {
      notifyError('Confirmation required', 'Please check the confirmation box before starting.');
      return;
    }
    try {
      setStarting(true);
      const res = await startTestAttempt({
        testId: test.id,
        acceptedStartConfirmation: true,
      });
      if (res?.attempt?.id) {
        navigate(`/student/exam/${res.attempt.id}`);
      }
    } catch (err) {
      notifyError('Unable to start test', err?.message || 'Please check your enrollment and subscription status.');
    } finally {
      setStarting(false);
    }
  };

  const step1Done = Boolean(user && profile?.profileCompleted);
  const step2Done = Boolean(user && hasActiveSubscription);
  const step3Done = Boolean(enrollment);

  return (
    <div className="container-page max-w-4xl space-y-6 py-10">
      <Link
        to={test.type === 'mock' ? '/mock-tests' : '/practice-tests'}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-primary-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {test.type === 'mock' ? 'Mock Tests' : 'Practice Tests'}
      </Link>

      {/* 3-Step Access Stepper */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-card sm:grid-cols-3">
        {[
          { num: 1, title: 'Register / Sign In', done: step1Done },
          { num: 2, title: 'Certificate Subscription (6M / 1Y)', done: step2Done },
          { num: 3, title: 'Enroll & Start Test', done: step3Done },
        ].map((step) => (
          <div
            key={step.num}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors ${
              step.done
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                : 'bg-slate-50 text-slate-600'
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                step.done ? 'bg-success text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'
              }`}
            >
              {step.done ? '✓' : step.num}
            </span>
            <span>{step.title}</span>
          </div>
        ))}
      </div>

      <Card className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={test.type === 'mock' ? 'primary' : 'info'}>
                {test.type === 'mock' ? 'Mock Examination' : 'Practice Test'}
              </Badge>
              <Badge tone="neutral">{formatDifficulty(test.difficulty)}</Badge>
              {test.isFree !== true && (
                <Badge tone={hasActiveSubscription ? 'success' : 'warning'}>
                  {hasActiveSubscription && subscription?.expiresAt
                    ? `Certificate Plan Active until ${formatDate(subscription.expiresAt)}`
                    : 'Requires Certificate Subscription'}
                </Badge>
              )}
              {enrollment && (
                <Badge tone={enrollment.status === 'enrolled' ? 'success' : 'danger'}>
                  Enrollment: {enrollment.status}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{test.title}</h1>
            <p className="text-sm text-slate-600">{test.description}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Questions</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-900">
              <HelpCircle className="h-4 w-4 text-primary-600" />
              {test.questionCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Marks</p>
            <p className="mt-0.5 font-semibold text-slate-900">{test.maxMarks}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Duration</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-primary-600" />
              {test.isTimed ? formatDuration(test.durationMinutes) : 'Untimed'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Passing Score</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-900">
              <Award className="h-4 w-4 text-primary-600" />
              {test.passingPercentage}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Permitted Attempts</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-900">
              <Repeat className="h-4 w-4 text-primary-600" />
              {test.maxAttempts === null
                ? 'Unlimited'
                : `${enrollment?.attemptCount || 0} / ${test.maxAttempts} used`}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Negative Marking</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {test.negativeMarkingEnabled ? 'Enabled' : 'Disabled'}
            </p>
          </div>
        </div>

        <div className="space-y-3 text-sm">
          <h2 className="font-semibold text-slate-900">Examination Policies &amp; Instructions</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-slate-600">
            <li>
              <strong>Feedback Policy:</strong>{' '}
              {test.feedbackMode === 'instant'
                ? 'Instant feedback per question (locks answer after explanation reveal).'
                : test.feedbackMode === 'afterSubmission'
                ? 'Results and explanations released after final submission.'
                : 'Score summary only; answer review disabled.'}
            </li>
            <li>
              <strong>Question Types:</strong>{' '}
              {(test.questionTypes || []).join(', ').replaceAll('_', ' ') || 'Standard'}
            </li>
            {(test.instructions || []).map((inst, i) => (
              <li key={i}>{inst}</li>
            ))}
          </ul>
        </div>

        {action.actionType === 'start' && (
          <div className="flex items-start gap-2.5 rounded-xl border border-primary-200 bg-primary-50/60 p-4">
            <input
              id="confirm-start-exam"
              type="checkbox"
              checked={confirmReady}
              onChange={(e) => setConfirmReady(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus-ring"
            />
            <label htmlFor="confirm-start-exam" className="text-sm font-medium text-slate-800">
              I am ready to begin. Starting the test launches the server-authoritative timer.
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          {action.actionType === 'login' && (
            <Button onClick={handleOpenEnroll}>
              <Lock className="h-4 w-4" />
              Sign In to Subscribe &amp; Enroll
            </Button>
          )}

          {action.actionType === 'subscribe' && (
            <Button onClick={handleOpenEnroll}>
              <CreditCard className="h-4 w-4" />
              {action.label}
            </Button>
          )}

          {action.actionType === 'enroll' && (
            <Button onClick={handleOpenEnroll}>
              <CheckCircle2 className="h-4 w-4" />
              Enroll Now
            </Button>
          )}

          {(action.actionType === 'start' || action.actionType === 'resume') && (
            <Button
              onClick={handleStartTest}
              loading={starting}
              disabled={action.actionType === 'start' && !confirmReady}
            >
              <PlayCircle className="h-4 w-4" />
              {action.label}
            </Button>
          )}

          {action.actionType === 'restricted' && (
            <Button variant="danger" disabled>
              <ShieldAlert className="h-4 w-4" />
              Access Restricted
            </Button>
          )}

          {action.actionType === 'exhausted' && (
            <Button variant="secondary" disabled>
              No Attempts Remaining
            </Button>
          )}

          {action.attemptId && action.actionType !== 'resume' && (
            <Link to={`/student/results/${action.attemptId}`}>
              <Button variant="secondary">View Latest Result</Button>
            </Link>
          )}
        </div>
      </Card>

      {/* Inline Subscription Selector when user needs to unlock this certificate */}
      {test.isFree !== true && !hasActiveSubscription && course && (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Subscribe to {course.title} to Unlock This Test
            </h2>
            <p className="text-sm text-slate-600">
              Choose a 6-month or 1-year plan to unlock all practice tests and mock examinations in
              this certificate.
            </p>
          </div>
          <CoursePricingSelector
            course={course}
            activeSubscription={subscription}
            onSelectPlan={(planId) => {
              if (!user) {
                navigate(`/login?returnTo=${encodeURIComponent(`/tests/${test.id}`)}`);
                return;
              }
              if (!profile?.profileCompleted) {
                navigate(`/student/onboarding?returnTo=${encodeURIComponent(`/tests/${test.id}`)}`);
                return;
              }
              setCheckoutPlan(planId);
            }}
          />
        </section>
      )}

      <EnrollmentModal
        open={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        test={test}
        onConfirmEnroll={handleConfirmEnroll}
        loading={enrolling}
      />

      <CheckoutModal
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        course={course}
        planId={checkoutPlan || '1_year'}
        onSuccess={async () => {
          await refetchStatus();
          queryClient.invalidateQueries({ queryKey: ['student'] });
        }}
      />
    </div>
  );
}
