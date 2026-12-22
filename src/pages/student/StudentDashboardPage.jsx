import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  History,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudentEnrolledCertificates } from '@/services/studentService';
import { formatDate, formatDateTime, formatDifficulty, formatSecondsClock } from '@/utils/format';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ProgressBar } from '@/components/common/ProgressBar';
import { Skeleton } from '@/components/common/Skeleton';

export function StudentDashboardPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { data: enrolledCerts = [], isLoading, error } = useQuery({
    queryKey: ['student', 'enrolledCertificates', user?.uid],
    enabled: Boolean(user?.uid),
    queryFn: () => fetchStudentEnrolledCertificates(user.uid),
  });

  const firstName = (profile?.fullName || user?.displayName || 'Student').split(' ')[0];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        description={
          error?.message || 'Sign in with a configured Firebase project to view your dashboard.'
        }
        action={
          <Link to="/certificates">
            <Button>Explore Certificates</Button>
          </Link>
        }
      />
    );
  }

  const allActiveAttempts = enrolledCerts
    .flatMap((c) => c.activeAttempts.map((a) => ({ ...a, certificationTitle: c.title })))
    .sort((a, b) => new Date(b?.startedAt || 0).getTime() - new Date(a?.startedAt || 0).getTime());

  const gridColsClass = enrolledCerts.length > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1';

  return (
    <div className="space-y-6">
      {/* Executive Welcome Header */}
      <Card className="relative overflow-hidden border-primary-100 bg-primary-50/45 p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-600">
              Learning Workspace
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="max-w-2xl text-sm text-slate-600">
              Manage your enrolled certificates, resume active tests, and inspect attempts, results,
              and access passes from one clean workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/student/subscriptions">
              <Button variant="secondary" size="sm">
                <CreditCard className="h-4 w-4" />
                My Subscriptions
              </Button>
            </Link>
            <Link to="/certificates">
              <Button size="sm">
                <BookOpen className="h-4 w-4" />
                Explore Certificates
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Continue Examination Banner */}
      {allActiveAttempts.length > 0 && (
        <Card className="border-primary-300 bg-primary-50/75">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary">In-Progress Attempt</Badge>
                <span className="truncate text-xs font-medium text-slate-600">
                  {allActiveAttempts[0].certificationTitle}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                {allActiveAttempts[0].testTitle}
              </h2>
              <p className="text-xs text-slate-600">
                Started {formatDateTime(allActiveAttempts[0].startedAt)}
              </p>
            </div>
            <Link to={`/student/exam/${allActiveAttempts[0].id}`}>
              <Button>
                <PlayCircle className="h-4 w-4" />
                Continue Examination
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Enrolled Certificates Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                My Enrolled Certificates
              </h2>
              <Badge tone="neutral">{enrolledCerts.length}</Badge>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">
              Click any certificate card to view all tests, attempts, results, and payment receipts.
            </p>
          </div>
        </div>

        {enrolledCerts.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No enrolled certificates yet"
            description="Subscribe to a certificate pass or enroll in a practice or mock test to start tracking your progress here."
            action={
              <Link to="/certificates">
                <Button>Browse Certificates</Button>
              </Link>
            }
          />
        ) : (
          <div className={`grid gap-6 ${gridColsClass}`}>
            {enrolledCerts.map((cert) => {
              const sub = cert.subscription;
              const detailHref = `/student/dashboard/${cert.certificationId}`;
              const activeAttempt = cert.activeAttempts[0] || null;
              const totalCatalogTests = cert.primaryCatalogTestsCount || cert.enrolledTestsCount || 0;

              return (
                <Card
                  key={cert.certificationId}
                  padding="p-0"
                  interactive
                  onClick={() => navigate(detailHref)}
                  className="group flex h-full cursor-pointer flex-col overflow-hidden"
                >
                  <div
                    className={`h-1.5 w-full ${
                      cert.hasActiveSubscription ? 'bg-emerald-500' : 'bg-primary-600'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="flex flex-1 flex-col gap-5 p-6">
                    {/* Badges + Last Updated */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="primary">{formatDifficulty(cert.difficulty)}</Badge>
                        {cert.hasActiveSubscription ? (
                          <Badge tone="success">
                            <ShieldCheck className="h-3 w-3" />
                            Active · {sub?.planLabel || 'Access Pass'}
                            {sub?.expiresAt ? ` until ${formatDate(sub.expiresAt)}` : ''}
                          </Badge>
                        ) : sub ? (
                          <Badge tone="warning">
                            <CreditCard className="h-3 w-3" />
                            Expired
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Enrolled</Badge>
                        )}
                        {activeAttempt && <Badge tone="info">In Progress</Badge>}
                      </div>
                      {cert.lastActivityAt && (
                        <span className="text-xs text-slate-500">
                          Updated {formatDate(cert.lastActivityAt)}
                        </span>
                      )}
                    </div>

                    {/* Title, Description, Tags */}
                    <div className="space-y-2">
                      <Link
                        to={detailHref}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-block rounded-md font-display text-xl font-extrabold tracking-tight text-slate-900 transition-colors hover:text-primary-600 focus-ring sm:text-2xl"
                      >
                        {cert.title}
                      </Link>
                      {cert.shortDescription && (
                        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
                          {cert.shortDescription}
                        </p>
                      )}
                      {(cert.tags || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {cert.tags.slice(0, 5).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Certificate Progress */}
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                          <CheckCircle2 className="h-4 w-4 text-success" />
                          Certificate Progress
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          {cert.completedRequiredTestsCount} of {cert.totalRequiredTestsCount} required
                          tests completed
                        </span>
                      </div>
                      <ProgressBar value={cert.completionPercentage} showPercent />
                    </div>

                    {/* 4-Column Detail Metrics Strip */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <FileCheck2 className="h-3.5 w-3.5 text-primary-600" />
                          Tests
                        </div>
                        <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900">
                          {cert.enrolledTestsCount}
                          {totalCatalogTests > 0 && (
                            <span className="ml-1 text-xs font-medium text-slate-400">
                              / {totalCatalogTests}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">Enrolled</p>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <History className="h-3.5 w-3.5 text-indigo-600" />
                          Attempts
                        </div>
                        <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900">
                          {cert.attemptsCount}
                        </p>
                        <p className="text-xs text-slate-500">
                          {cert.activeAttempts.length > 0
                            ? `${cert.activeAttempts.length} active`
                            : 'Submitted'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Results
                        </div>
                        <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900">
                          {cert.completedResultsCount}
                        </p>
                        <p className="text-xs text-slate-500">
                          {cert.passedResultsCount} passed
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <Award className="h-3.5 w-3.5 text-amber-600" />
                          Best Score
                        </div>
                        <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900">
                          {cert.bestScore !== null ? `${cert.bestScore}%` : '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {cert.averageScore !== null ? `Avg ${cert.averageScore}%` : 'No results yet'}
                        </p>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          Study time: <strong className="text-slate-700">{formatSecondsClock(cert.totalTimeSeconds)}</strong>
                        </span>
                        {sub?.expiresAt && cert.hasActiveSubscription && (
                          <span>
                            Valid until <strong className="text-slate-700">{formatDate(sub.expiresAt)}</strong>
                          </span>
                        )}
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {activeAttempt && (
                          <Link to={`/student/exam/${activeAttempt.id}`}>
                            <Button size="sm" variant="secondary">
                              <PlayCircle className="h-4 w-4" />
                              Resume
                            </Button>
                          </Link>
                        )}
                        <Link to={`/certificates/${cert.slug}`}>
                          <Button size="sm" variant="secondary">Browse Tests</Button>
                        </Link>
                        <Link to={detailHref}>
                          <Button size="sm">
                            Open Details
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
