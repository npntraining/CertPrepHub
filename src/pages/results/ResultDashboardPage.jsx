import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileSearch,
  Home,
  Repeat,
  Target,
  XCircle,
} from 'lucide-react';
import { getAttemptResult } from '@/services/examService';
import { formatDateTime, formatSecondsClock } from '@/utils/format';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { StatCard } from '@/components/common/StatCard';
import { ProgressBar } from '@/components/common/ProgressBar';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import {
  DistributionPieChart,
  PerformanceBarChart,
  ScoreRingChart,
} from '@/components/charts/ResultCharts';

function BreakdownProgressList({ items = [], emptyText }) {
  if (!items.length) {
    return <p className="py-8 text-center text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <div className="space-y-4">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, Number(item.scorePercentage ?? item.accuracyPercentage ?? 0)));
        const tone = pct >= 75 ? 'success' : pct >= 50 ? 'primary' : 'danger';
        return (
          <div key={item.name} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-slate-800">{item.name}</span>
              <span className="text-xs font-medium tabular-nums text-slate-500">
                {item.correct}/{item.total} correct ({pct}%)
              </span>
            </div>
            <ProgressBar value={pct} tone={tone} />
          </div>
        );
      })}
    </div>
  );
}

export function ResultDashboardPage() {
  const { attemptId } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ['student', 'attemptResult', attemptId],
    enabled: Boolean(attemptId),
    queryFn: () => getAttemptResult({ attemptId }),
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-52 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data?.result) {
    return (
      <div className="py-10">
        <EmptyState
          title="Result unavailable"
          description={error?.message || 'Could not load examination result.'}
          action={
            <Link to="/student/dashboard">
              <Button>Back to Dashboard</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const { result, recommendedTests = [] } = data;
  const certId = result.courseId || result.certificationId;
  const totalQ = Math.max(1, Number(result.totalQuestions || 0));
  const correctPct = Math.round((Number(result.correctCount || 0) / totalQ) * 100);
  const incorrectPct = Math.round((Number(result.incorrectCount || 0) / totalQ) * 100);
  const unansweredPct = Math.max(0, 100 - correctPct - incorrectPct);

  const handleDownloadReport = () => {
    const lines = [
      `CertPrepHub Result Report`,
      `Examination: ${result.testTitle}`,
      `Status: ${result.passed ? 'PASSED' : 'NOT PASSED'}`,
      `Score: ${result.obtainedMarks} / ${result.maxMarks} (${result.percentage}%)`,
      `Passing Percentage: ${result.passingPercentage}%`,
      `Accuracy: ${result.accuracyPercentage}%`,
      `Correct: ${result.correctCount} | Incorrect: ${result.incorrectCount} | Unanswered: ${result.unansweredCount}`,
      `Negative Marks Deducted: ${result.negativeMarksDeducted}`,
      `Time Taken: ${formatSecondsClock(result.timeTakenSeconds)}`,
      `Attempt #: ${result.attemptNumber}`,
      `Submitted At: ${result.submittedAt}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `result-${result.testId}-attempt-${result.attemptNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={certId ? `/student/dashboard/${certId}` : '/student/dashboard'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {certId ? 'Back to Certificate' : 'Back to Dashboard'}
        </Link>
        <Link
          to="/student/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary-600"
        >
          <Home className="h-3.5 w-3.5" />
          Student Dashboard
        </Link>
      </div>

      {/* Executive Result Hero Banner */}
      <Card
        padding="p-0"
        className={`overflow-hidden border-t-4 ${
          result.passed ? 'border-t-emerald-500' : 'border-t-red-500'
        }`}
      >
        <div className="grid gap-6 p-6 sm:p-7 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={result.passed ? 'success' : 'danger'}>
                {result.passed ? 'Passed' : 'Not Passed'}
              </Badge>
              <Badge tone="neutral">Attempt #{result.attemptNumber}</Badge>
              <span className="text-xs font-medium text-slate-500">
                Submitted {formatDateTime(result.submittedAt)}
              </span>
            </div>

            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                {result.testTitle}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {result.passed
                  ? `Great work! You scored ${result.percentage}%, clearing the ${result.passingPercentage}% passing benchmark.`
                  : `You scored ${result.percentage}% against the ${result.passingPercentage}% passing benchmark. Review your responses and target weak topics below.`}
              </p>
            </div>

            {/* Horizontal Question Composition Strip */}
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span className="text-slate-700">
                  Response Summary ({result.totalQuestions} Questions)
                </span>
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="text-emerald-700">{result.correctCount} Correct</span>
                  <span className="text-red-700">{result.incorrectCount} Incorrect</span>
                  <span className="text-slate-500">{result.unansweredCount} Unanswered</span>
                </div>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                {correctPct > 0 && (
                  <div className="bg-emerald-500" style={{ width: `${correctPct}%` }} />
                )}
                {incorrectPct > 0 && (
                  <div className="bg-red-500" style={{ width: `${incorrectPct}%` }} />
                )}
                {unansweredPct > 0 && (
                  <div className="bg-slate-400" style={{ width: `${unansweredPct}%` }} />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {result.allowReview && (
                <Link to={`/student/results/${attemptId}/review`}>
                  <Button>
                    <FileSearch className="h-4 w-4" />
                    Review Answers
                  </Button>
                </Link>
              )}
              <Link to={`/tests/${result.testId}`}>
                <Button variant="secondary">
                  <Repeat className="h-4 w-4" />
                  Retake / Test Page
                </Button>
              </Link>
              <Button variant="ghost" onClick={handleDownloadReport}>
                <Download className="h-4 w-4" />
                Download Report
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 lg:col-span-4">
            <ScoreRingChart percentage={result.percentage} passed={result.passed} />
            <p className="mt-2 text-xs font-medium tabular-nums text-slate-600">
              {result.obtainedMarks} / {result.maxMarks} marks • Pass: {result.passingPercentage}%
            </p>
          </div>
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Obtained Score"
          value={`${result.obtainedMarks} / ${result.maxMarks}`}
          subtitle={`${result.percentage}% (Pass: ${result.passingPercentage}%)`}
          icon={Award}
          tone={result.passed ? 'success' : 'danger'}
        />
        <StatCard
          title="Accuracy"
          value={`${result.accuracyPercentage}%`}
          subtitle={`${result.correctCount} correct of ${result.answeredCount} answered`}
          icon={Target}
          tone="primary"
        />
        <StatCard
          title="Time Taken"
          value={formatSecondsClock(result.timeTakenSeconds)}
          subtitle={result.submissionReason === 'timer_expired' ? 'Auto-submitted on expiry' : 'Manual submit'}
          icon={Clock}
          tone="neutral"
        />
        <StatCard
          title="Question Breakdown"
          value={`${result.correctCount}✓ / ${result.incorrectCount}✕`}
          subtitle={`${result.unansweredCount} unanswered • −${result.negativeMarksDeducted} penalty`}
          icon={result.passed ? CheckCircle2 : XCircle}
          tone={result.negativeMarksDeducted > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Balanced 2-Column Visual Charts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Response Distribution"
            subtitle={`Across all ${result.totalQuestions} questions`}
          />
          <div className="mt-4">
            <DistributionPieChart
              correct={result.correctCount}
              incorrect={result.incorrectCount}
              unanswered={result.unansweredCount}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Difficulty Breakdown"
            subtitle="Score percentage by question difficulty"
          />
          <div className="mt-4">
            <PerformanceBarChart data={result.difficultyBreakdown || []} />
          </div>
        </Card>
      </div>

      {/* Clear Progress Bars for Module & Topic Breakdowns */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Module-Wise Performance"
            subtitle="Percentage earned per syllabus module"
          />
          <div className="mt-4">
            <BreakdownProgressList
              items={result.moduleBreakdown || []}
              emptyText="No module breakdown available."
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Topic-Wise Accuracy"
            subtitle="Detailed performance per concept"
          />
          <div className="mt-4">
            <BreakdownProgressList
              items={result.topicBreakdown || []}
              emptyText="No topic breakdown available."
            />
          </div>
        </Card>
      </div>

      {/* Strong & Weak Topics + Recommendations */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <CardHeader title="Topic Strengths & Focus Areas" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Strong Topics (≥ 75%)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {result.strongTopics?.length ? (
                result.strongTopics.map((t) => <Badge key={t} tone="success">{t}</Badge>)
              ) : (
                <span className="text-sm text-slate-500">None above 75% in this attempt.</span>
              )}
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-danger">
              Weak Topics (&lt; {result.passingPercentage}%)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {result.weakTopics?.length ? (
                result.weakTopics.map((t) => <Badge key={t} tone="danger">{t}</Badge>)
              ) : (
                <span className="text-sm text-slate-500">No weak topics identified.</span>
              )}
            </div>
          </div>
        </Card>

        <Card className="space-y-3">
          <CardHeader
            title="Recommended Practice Tests"
            subtitle="Target weak areas in this certificate"
          />
          {recommendedTests.length === 0 ? (
            <p className="text-sm text-slate-500">
              Explore the certificates catalog for additional practice tests.
            </p>
          ) : (
            <div className="space-y-2">
              {recommendedTests.map((t) => (
                <Link
                  key={t.id}
                  to={`/tests/${t.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-sm transition-colors hover:border-primary-400 hover:bg-primary-50/30"
                >
                  <span className="font-semibold text-slate-900">{t.title}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary-600">
                    Practice
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
