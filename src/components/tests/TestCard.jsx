import { Link, useNavigate } from 'react-router-dom';
import { Clock, HelpCircle, CheckCircle2, Award, Repeat } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { formatDifficulty, formatDuration } from '@/utils/format';
import { resolveTestActionState } from '@/utils/testAction';
import { useAuth } from '@/contexts/AuthContext';

export function TestCard({
  test,
  enrollment,
  activeAttempt,
  latestResult,
  hasActiveSubscription = true,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const action = resolveTestActionState({
    user,
    test,
    enrollment,
    activeAttempt,
    latestResult,
    hasActiveSubscription,
  });

  const handlePrimary = () => {
    if (action.actionType === 'login') {
      navigate(`/login?returnTo=${encodeURIComponent(`/tests/${test.id}`)}`);
      return;
    }
    if (action.actionType === 'resume' && action.attemptId) {
      navigate(`/student/exam/${action.attemptId}`);
      return;
    }
    navigate(`/tests/${test.id}`);
  };

  return (
    <Card interactive padding="p-0" className="flex h-full flex-col overflow-hidden">
      <div
        className={`h-1 w-full ${test.type === 'mock' ? 'bg-primary-600' : 'bg-sky-500'}`}
        aria-hidden="true"
      />
      <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={test.type === 'mock' ? 'primary' : 'info'}>
              {test.type === 'mock' ? 'Mock Exam' : 'Practice Test'}
            </Badge>
            <div className="flex items-center gap-1.5">
              {enrollment && (
                <Badge tone={enrollment.status === 'enrolled' ? 'success' : 'danger'}>
                  {enrollment.status === 'enrolled' ? 'Enrolled' : enrollment.status}
                </Badge>
              )}
              <Badge tone="neutral">{formatDifficulty(test.difficulty)}</Badge>
            </div>
          </div>

          <h3 className="mt-3.5 text-base font-bold leading-snug text-slate-900">
            <Link to={`/tests/${test.id}`} className="rounded hover:text-primary-600 focus-ring">
              {test.title}
            </Link>
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
            {test.description}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-medium tabular-nums text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-primary-600" />
              {test.questionCount} Questions
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-primary-600" />
              {test.isTimed ? formatDuration(test.durationMinutes) : 'Untimed'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
              <Award className="h-3.5 w-3.5 shrink-0 text-primary-600" />
              Pass: {test.passingPercentage}%
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
              <Repeat className="h-3.5 w-3.5 shrink-0 text-primary-600" />
              {test.maxAttempts === null || test.maxAttempts === undefined
                ? 'Unlimited'
                : `${enrollment?.attemptCount || 0}/${test.maxAttempts} attempts`}
            </span>
          </div>

          {enrollment?.bestScore !== null && enrollment?.bestScore !== undefined && (
            <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Best Score: {enrollment.bestScore}%
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
          <Button
            variant={action.variant}
            size="sm"
            disabled={action.disabled}
            onClick={handlePrimary}
            className="flex-1"
          >
            {action.label}
          </Button>
          {action.secondaryLabel && action.attemptId && (
            <Link to={`/student/results/${action.attemptId}`}>
              <Button variant="secondary" size="sm">
                {action.secondaryLabel}
              </Button>
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
