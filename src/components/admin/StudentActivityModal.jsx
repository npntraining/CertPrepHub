import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  Mail,
  Phone,
  UserCheck,
} from 'lucide-react';
import { getAdminStudentDetails } from '@/services/adminService';
import { formatInr } from '@/services/subscriptionService';
import { formatDate, formatDateTime, formatSecondsClock } from '@/utils/format';
import { Modal } from '@/components/common/Modal';
import { Badge } from '@/components/common/Badge';
import { Card } from '@/components/common/Card';
import { ProgressBar } from '@/components/common/ProgressBar';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';

export function StudentActivityModal({ open, userId, onClose }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'studentDetails', userId],
    enabled: Boolean(open && userId),
    queryFn: () => getAdminStudentDetails(userId),
  });

  const student = data?.student;
  const certifications = data?.certifications || [];
  const enrollments = data?.enrollments || [];
  const results = data?.results || [];
  const payments = data?.payments || [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={student ? `${student.fullName || 'Student'} (${student.userId})` : `Student ${userId || ''}`}
      maxWidth="max-w-5xl"
    >
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load student activity"
          description={error?.message || 'Please check administrator permissions and try again.'}
        />
      ) : !student ? (
        <EmptyState title="Student record not found" />
      ) : (
        <div className="space-y-6">
          {/* Personal Details & Summary */}
          <Card className="bg-slate-50/70">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">{student.userId}</Badge>
                  <Badge tone={student.accountStatus === 'active' ? 'success' : 'danger'}>
                    {student.accountStatus}
                  </Badge>
                  <Badge tone={student.isEnrolled ? 'success' : 'neutral'}>
                    {student.isEnrolled ? 'Enrolled User' : 'Registered Only'}
                  </Badge>
                </div>
                <h3 className="mt-2 text-lg font-bold text-slate-900">
                  {student.fullName || 'Unnamed Student'}
                </h3>
              </div>
              <div className="text-xs text-slate-500">
                <p>Joined: {formatDateTime(student.createdAt)}</p>
                <p>Last Login: {formatDateTime(student.lastLoginAt)}</p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{student.email || '—'}</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{student.mobile || 'No mobile'}</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{student.organization || 'No organization'}</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">
                  {student.educationQualification || student.experience || '—'}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                <p className="text-lg font-bold text-slate-900">{certifications.length}</p>
                <p className="text-[11px] font-medium text-slate-500">Certifications</p>
              </div>
              <div className="rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                <p className="text-lg font-bold text-slate-900">{enrollments.length}</p>
                <p className="text-[11px] font-medium text-slate-500">Tests Enrolled</p>
              </div>
              <div className="rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                <p className="text-lg font-bold text-slate-900">{results.length}</p>
                <p className="text-[11px] font-medium text-slate-500">Tests Taken</p>
              </div>
              <div className="rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                <p className="text-lg font-bold text-slate-900">{payments.length}</p>
                <p className="text-[11px] font-medium text-slate-500">Payment Orders</p>
              </div>
            </div>
          </Card>

          {/* Enrolled Certifications & Subscriptions */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BookOpen className="h-4 w-4 text-primary-600" />
              Enrolled Certifications ({certifications.length})
            </h4>
            {certifications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
                This student has not enrolled in any certification yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {certifications.map((cert) => {
                  const sub = cert.subscription;
                  const p = cert.progress || {};
                  return (
                    <Card key={cert.certificationId} className="space-y-2.5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {cert.certificationTitle}
                        </span>
                        <Badge tone={cert.accessType === 'paid' ? 'primary' : 'neutral'}>
                          {cert.accessType === 'paid' ? sub?.planLabel || 'Paid Pass' : 'Free Access'}
                        </Badge>
                      </div>
                      {sub && (
                        <p className="text-xs text-slate-600">
                          Subscription: <strong className="uppercase">{sub.status}</strong> • Expires{' '}
                          {formatDate(sub.expiresAt)}
                        </p>
                      )}
                      <ProgressBar
                        value={p.completionPercentage || 0}
                        label={`${p.completedRequiredTestsCount || 0} of ${p.totalRequiredTestsCount || 0} required • Best ${p.bestScore || 0}%`}
                      />
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tests Taken (Results) */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Award className="h-4 w-4 text-primary-600" />
              Tests Taken ({results.length})
            </h4>
            <DataTable
              data={results}
              emptyTitle="No tests submitted yet"
              emptyDescription="Completed practice tests and mock exams will appear here."
              columns={[
                { key: 'testTitle', header: 'Test' },
                {
                  key: 'testType',
                  header: 'Type',
                  render: (r) => <Badge tone="info">{r.testType}</Badge>,
                },
                { key: 'attemptNumber', header: 'Attempt #' },
                {
                  key: 'obtainedMarks',
                  header: 'Marks',
                  render: (r) => `${r.obtainedMarks}/${r.maxMarks}`,
                },
                { key: 'percentage', header: 'Score', render: (r) => `${r.percentage}%` },
                {
                  key: 'passed',
                  header: 'Outcome',
                  render: (r) => (
                    <Badge tone={r.passed ? 'success' : 'danger'}>
                      {r.passed ? 'Pass' : 'Fail'}
                    </Badge>
                  ),
                },
                {
                  key: 'timeTakenSeconds',
                  header: 'Time',
                  render: (r) => formatSecondsClock(r.timeTakenSeconds),
                },
                {
                  key: 'submittedAt',
                  header: 'Submitted',
                  render: (r) => formatDateTime(r.submittedAt),
                },
              ]}
            />
          </div>

          {/* Test Enrollments */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-primary-600" />
              Test Enrollments ({enrollments.length})
            </h4>
            <DataTable
              data={enrollments}
              emptyTitle="No test enrollments yet"
              columns={[
                { key: 'courseTitle', header: 'Certificate' },
                { key: 'testTitle', header: 'Test' },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <Badge tone={r.status === 'enrolled' ? 'success' : 'warning'}>{r.status}</Badge>
                  ),
                },
                { key: 'attemptCount', header: 'Attempts' },
                {
                  key: 'bestScore',
                  header: 'Best Score',
                  render: (r) =>
                    r.bestScore !== null && r.bestScore !== undefined ? `${r.bestScore}%` : '—',
                },
                {
                  key: 'enrolledAt',
                  header: 'Enrolled',
                  render: (r) => formatDateTime(r.enrolledAt),
                },
              ]}
            />
          </div>

          {/* Payments */}
          {payments.length > 0 && (
            <div className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CreditCard className="h-4 w-4 text-primary-600" />
                Payment History ({payments.length})
              </h4>
              <DataTable
                data={payments}
                emptyTitle="No payments"
                columns={[
                  { key: 'orderId', header: 'Order ID' },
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
                  {
                    key: 'createdAt',
                    header: 'Date',
                    render: (p) => formatDateTime(p.createdAt),
                  },
                ]}
              />
            </div>
          )}

          {!student.isEnrolled && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <UserCheck className="h-4 w-4 shrink-0 text-slate-500" />
              This user has completed account registration but has not subscribed or enrolled in any test yet.
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
