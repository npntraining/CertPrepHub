import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileCheck2,
  History,
  PlayCircle,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudentCertificateDetail } from '@/services/studentService';
import { formatInr } from '@/services/subscriptionService';
import {
  formatDate,
  formatDateTime,
  formatDifficulty,
  formatDuration,
  formatSecondsClock,
} from '@/utils/format';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card, CardHeader } from '@/components/common/Card';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState } from '@/components/common/EmptyState';
import { ProgressBar } from '@/components/common/ProgressBar';
import { Skeleton } from '@/components/common/Skeleton';
import { Tabs } from '@/components/common/Tabs';

export function StudentCertificateDetailView({ cert }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [testFilter, setTestFilter] = useState('all');

  const enrollments = useMemo(() => cert?.enrollments || [], [cert]);
  const attempts = useMemo(() => cert?.attempts || [], [cert]);
  const activeAttempts = useMemo(() => cert?.activeAttempts || [], [cert]);
  const results = useMemo(() => cert?.results || [], [cert]);
  const payments = useMemo(() => cert?.payments || [], [cert]);
  const modules = useMemo(() => cert?.modules || [], [cert]);
  const allTests = useMemo(() => cert?.allTests || [], [cert]);

  const enrollmentByTestId = useMemo(
    () => Object.fromEntries(enrollments.map((e) => [e.testId, e])),
    [enrollments]
  );

  const activeAttemptByTestId = useMemo(() => {
    const map = {};
    for (const a of activeAttempts) {
      if (!map[a.testId]) map[a.testId] = a;
    }
    return map;
  }, [activeAttempts]);

  const latestResultByTestId = useMemo(() => {
    const map = {};
    for (const r of results) {
      if (!map[r.testId]) map[r.testId] = r;
    }
    return map;
  }, [results]);

  const bestScoreByTestId = useMemo(() => {
    const map = {};
    for (const r of results) {
      const pct = Number(r.percentage);
      if (!Number.isFinite(pct)) continue;
      if (map[r.testId] === undefined || pct > map[r.testId]) {
        map[r.testId] = Math.round(pct);
      }
    }
    return map;
  }, [results]);

  const filteredTests = useMemo(() => {
    return allTests.filter((t) => {
      if (testFilter === 'enrolled') return Boolean(enrollmentByTestId[t.id]);
      if (testFilter === 'practice') return t.type === 'practice';
      if (testFilter === 'mock') return t.type === 'mock';
      return true;
    });
  }, [allTests, testFilter, enrollmentByTestId]);

  const sub = cert.subscription || null;
  const subTone = cert.hasActiveSubscription
    ? 'success'
    : sub
    ? 'warning'
    : 'primary';
  const subLabel = cert.hasActiveSubscription
    ? `Active · ${sub?.planLabel || 'Access Pass'} until ${formatDate(sub?.expiresAt)}`
    : sub
    ? `Expired · ${sub?.planLabel || 'Access Pass'}`
    : 'Enrolled Certificate';

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/student/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <Link
          to={`/certificates/${cert.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline"
        >
          Open Certificate Catalog
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Certificate Hero Summary Card */}
      <Card padding="p-0" className="overflow-hidden">
        <div
          className={`h-1.5 w-full ${
            cert.hasActiveSubscription ? 'bg-emerald-500' : 'bg-primary-600'
          }`}
          aria-hidden="true"
        />
        <div className="space-y-5 p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary">{formatDifficulty(cert.difficulty)}</Badge>
                <Badge tone={subTone}>
                  {cert.hasActiveSubscription ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : (
                    <CreditCard className="h-3 w-3" />
                  )}
                  {subLabel}
                </Badge>
                {(cert.tags || []).slice(0, 4).map((tag) => (
                  <Badge key={tag} tone="neutral">{tag}</Badge>
                ))}
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                {cert.title}
              </h1>
              {(cert.shortDescription || cert.description) && (
                <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
                  {cert.shortDescription || cert.description}
                </p>
              )}
            </div>
          </div>

          {/* 4 Metric Tiles */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Completion
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
                {cert.completionPercentage}%
              </p>
              <p className="text-xs text-slate-500">
                {cert.completedRequiredTestsCount}/{cert.totalRequiredTestsCount} required
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tests Enrolled
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
                {cert.enrolledTestsCount}
                <span className="ml-1 text-sm font-medium text-slate-400">
                  / {cert.primaryCatalogTestsCount || allTests.length}
                </span>
              </p>
              <p className="text-xs text-slate-500">Practice &amp; mock exams</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Attempts
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
                {cert.attemptsCount}
              </p>
              <p className="text-xs text-slate-500">
                {activeAttempts.length > 0
                  ? `${activeAttempts.length} in progress`
                  : `${cert.completedResultsCount} completed`}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Best / Avg Score
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
                {cert.bestScore !== null ? `${cert.bestScore}%` : '—'}
              </p>
              <p className="text-xs text-slate-500">
                {cert.averageScore !== null ? `Average: ${cert.averageScore}%` : 'No results yet'}
              </p>
            </div>
          </div>

          <ProgressBar
            value={cert.completionPercentage}
            label={`${cert.completedRequiredTestsCount} of ${cert.totalRequiredTestsCount} required tests completed`}
          />

          {activeAttempts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/70 p-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-primary-700">
                  In-Progress Attempt
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                  {activeAttempts[0].testTitle}
                </p>
                <p className="text-xs text-slate-600">
                  Started {formatDateTime(activeAttempts[0].startedAt)}
                </p>
              </div>
              <Link to={`/student/exam/${activeAttempts[0].id}`}>
                <Button size="sm">
                  <PlayCircle className="h-4 w-4" />
                  Resume Attempt
                </Button>
              </Link>
            </div>
          )}
        </div>
      </Card>

      {/* Workspace Tabs */}
      <div className="space-y-5">
        <Tabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'tests', label: 'Tests', count: allTests.length },
            { id: 'attempts', label: 'Attempts', count: attempts.length },
            { id: 'results', label: 'Results', count: results.length },
          ]}
        />

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="grid gap-6 xl:grid-cols-12">
            <Card className="space-y-5 xl:col-span-7">
              <CardHeader
                title="Certificate Performance Summary"
                subtitle="Live metrics compiled from your completed evaluations in this certificate."
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-3.5">
                  <p className="text-[11px] font-medium text-emerald-700">Passed</p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-900">
                    {cert.passedResultsCount}
                    <span className="ml-1 text-xs font-medium text-emerald-700">
                      / {cert.completedResultsCount}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Study Time</p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900">
                    {formatSecondsClock(cert.totalTimeSeconds)}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:col-span-1">
                  <p className="text-[11px] font-medium text-slate-500">Domains</p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900">
                    {modules.length}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Latest Results</h3>
                  {results.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('results')}
                      className="text-xs font-semibold text-primary-600 hover:underline"
                    >
                      View all results
                    </button>
                  )}
                </div>
                {results.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No submitted results yet. Open the Tests tab to start your first test.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {results.slice(0, 3).map((r) => (
                      <Link
                        key={r.id}
                        to={`/student/results/${r.attemptId || r.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:border-primary-300 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {r.testTitle}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(r.submittedAt)} • {r.obtainedMarks}/{r.maxMarks} marks
                          </p>
                        </div>
                        <Badge tone={r.passed ? 'success' : 'danger'}>
                          {r.percentage}%
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            <Card className="space-y-4 xl:col-span-5">
              <CardHeader
                title="Access Pass & Payment History"
                subtitle="Subscription validity and receipts for this certificate."
              />

              {sub ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {sub.planLabel || 'Access Pass'}
                    </span>
                    <Badge tone={cert.hasActiveSubscription ? 'success' : 'warning'}>
                      {cert.hasActiveSubscription ? 'Active' : sub.status || 'Expired'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-600">
                    <div>
                      <p className="text-slate-400">Started</p>
                      <p className="font-medium text-slate-800">{formatDate(sub.startedAt)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Expires</p>
                      <p className="font-medium text-slate-800">{formatDate(sub.expiresAt)}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                  No active subscription pass recorded for this certificate yet.
                </div>
              )}

              {payments.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Payment Receipts
                  </h3>
                  {payments.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {p.planLabel || p.orderId || p.id}
                        </p>
                        <p className="text-slate-500">{formatDate(p.createdAt)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold tabular-nums text-slate-900">
                          {formatInr(p.amount ?? p.amountRupees ?? 0)}
                        </p>
                        <p className="text-[11px] capitalize text-slate-500">
                          {p.status || 'completed'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Link to={`/certificates/${cert.slug}`} className="flex-1">
                  <Button size="sm" className="w-full">
                    <CreditCard className="h-4 w-4" />
                    {cert.hasActiveSubscription ? 'Extend Access Pass' : 'Unlock Full Pass'}
                  </Button>
                </Link>
                <Link to="/student/subscriptions">
                  <Button size="sm" variant="secondary">Subscriptions</Button>
                </Link>
              </div>
            </Card>
          </div>
        )}

        {/* TESTS TAB */}
        {activeTab === 'tests' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All (${allTests.length})` },
                { id: 'enrolled', label: `Enrolled (${enrollments.length})` },
                {
                  id: 'practice',
                  label: `Practice (${allTests.filter((t) => t.type === 'practice').length})`,
                },
                {
                  id: 'mock',
                  label: `Mock Exams (${allTests.filter((t) => t.type === 'mock').length})`,
                },
              ].map((pill) => (
                <Button
                  key={pill.id}
                  size="sm"
                  variant={testFilter === pill.id ? 'primary' : 'secondary'}
                  onClick={() => setTestFilter(pill.id)}
                >
                  {pill.label}
                </Button>
              ))}
            </div>

            {filteredTests.length === 0 ? (
              <EmptyState
                icon={FileCheck2}
                title="No matching tests found"
                description="Try switching the filter or explore the certificate catalog for more tests."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredTests.map((t) => {
                  const enrollment = enrollmentByTestId[t.id];
                  const activeAttempt = activeAttemptByTestId[t.id];
                  const latestResult = latestResultByTestId[t.id];
                  const bestPct = bestScoreByTestId[t.id];
                  return (
                    <Card key={t.id} className="flex h-full flex-col justify-between gap-4">
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={t.type === 'mock' ? 'primary' : 'info'}>
                              {t.type === 'mock'
                                ? 'Mock Exam'
                                : t.isModuleDrill
                                ? 'Domain Drill'
                                : 'Practice Test'}
                            </Badge>
                            {enrollment && <Badge tone="success">Enrolled</Badge>}
                          </div>
                          {bestPct !== undefined && (
                            <Badge tone={latestResult?.passed ? 'success' : 'warning'}>
                              Best: {bestPct}%
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{t.title}</h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Target className="h-3.5 w-3.5 text-slate-400" />
                            {t.questionCount} Qs
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatDuration(t.durationMinutes)}
                          </span>
                          <span>Pass: {t.passingPercentage}%</span>
                          {enrollment && (
                            <span>Attempts: {enrollment.attemptCount || 0}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        {activeAttempt ? (
                          <Link to={`/student/exam/${activeAttempt.id}`} className="flex-1">
                            <Button size="sm" className="w-full">
                              <PlayCircle className="h-4 w-4" />
                              Resume Test
                            </Button>
                          </Link>
                        ) : latestResult ? (
                          <>
                            <Link
                              to={`/student/results/${latestResult.attemptId || latestResult.id}`}
                              className="flex-1"
                            >
                              <Button size="sm" variant="secondary" className="w-full">
                                <Award className="h-4 w-4" />
                                View Result
                              </Button>
                            </Link>
                            <Link to={`/tests/${t.id}`}>
                              <Button size="sm">Open Test</Button>
                            </Link>
                          </>
                        ) : (
                          <Link to={`/tests/${t.id}`} className="flex-1">
                            <Button
                              size="sm"
                              variant={enrollment ? 'primary' : 'secondary'}
                              className="w-full"
                            >
                              {enrollment ? 'Start Test' : 'Enroll & Start'}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ATTEMPTS TAB */}
        {activeTab === 'attempts' && (
          <DataTable
            data={attempts}
            emptyTitle="No attempts in this certificate yet"
            emptyDescription="Start any practice test or mock exam from the Tests tab to record an attempt."
            columns={[
              {
                key: 'testTitle',
                header: 'Test',
                render: (a) => (
                  <span className="font-semibold text-slate-900">{a.testTitle}</span>
                ),
              },
              { key: 'attemptNumber', header: 'Attempt #' },
              {
                key: 'status',
                header: 'Status',
                render: (a) => (
                  <Badge
                    tone={
                      a.status === 'submitted'
                        ? 'success'
                        : a.status === 'in_progress'
                        ? 'primary'
                        : 'warning'
                    }
                  >
                    {a.status}
                  </Badge>
                ),
              },
              {
                key: 'startedAt',
                header: 'Started',
                render: (a) => formatDateTime(a.startedAt),
              },
              {
                key: 'submittedAt',
                header: 'Submitted',
                render: (a) => formatDateTime(a.submittedAt),
              },
              {
                key: 'action',
                header: 'Action',
                render: (a) =>
                  a.status === 'in_progress' ? (
                    <Link to={`/student/exam/${a.id}`}>
                      <Button size="sm">Resume</Button>
                    </Link>
                  ) : (
                    <Link to={`/student/results/${a.id}`}>
                      <Button size="sm" variant="secondary">Result</Button>
                    </Link>
                  ),
              },
            ]}
          />
        )}

        {/* RESULTS TAB */}
        {activeTab === 'results' && (
          <DataTable
            data={results}
            emptyTitle="No submitted results yet"
            emptyDescription="Complete any test in this certificate to unlock detailed score reports and reviews."
            columns={[
              {
                key: 'testTitle',
                header: 'Test',
                render: (r) => (
                  <span className="font-semibold text-slate-900">{r.testTitle}</span>
                ),
              },
              {
                key: 'score',
                header: 'Score',
                render: (r) => `${r.obtainedMarks} / ${r.maxMarks}`,
              },
              {
                key: 'percentage',
                header: 'Result',
                render: (r) => (
                  <Badge tone={r.passed ? 'success' : 'danger'}>
                    {r.passed ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <History className="h-3 w-3" />
                    )}
                    {r.percentage}% ({r.passed ? 'Passed' : 'Not Passed'})
                  </Badge>
                ),
              },
              {
                key: 'accuracyPercentage',
                header: 'Accuracy',
                render: (r) =>
                  r.accuracyPercentage !== undefined ? `${r.accuracyPercentage}%` : '—',
              },
              {
                key: 'timeTakenSeconds',
                header: 'Time Taken',
                render: (r) => formatSecondsClock(r.timeTakenSeconds),
              },
              {
                key: 'submittedAt',
                header: 'Submitted',
                render: (r) => formatDateTime(r.submittedAt),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/student/results/${r.attemptId || r.id}`}>
                      <Button size="sm" variant="secondary">Report</Button>
                    </Link>
                    {r.allowReview !== false && (
                      <Link to={`/student/results/${r.attemptId || r.id}/review`}>
                        <Button size="sm">Review</Button>
                      </Link>
                    )}
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}

export function StudentCertificateDetailPage() {
  const { courseId } = useParams();
  const { user } = useAuth();

  const { data: cert, isLoading, error } = useQuery({
    queryKey: ['student', 'certificateDetail', user?.uid, courseId],
    enabled: Boolean(user?.uid && courseId),
    queryFn: () => fetchStudentCertificateDetail(user.uid, courseId),
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="py-10">
        <EmptyState
          title="Certificate not found in your dashboard"
          description={
            error?.message ||
            'You have not subscribed to or enrolled in tests for this certificate yet.'
          }
          action={
            <Link to="/student/dashboard">
              <Button>Back to Dashboard</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return <StudentCertificateDetailView cert={cert} />;
}
