import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye } from 'lucide-react';
import {
  exportTestReport,
  listAdminCollection,
  manageCatalogEntity,
  updateEnrollmentStatus,
  updateStudentAccountStatus,
} from '@/services/adminService';
import { formatDateTime } from '@/utils/format';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Tabs } from '@/components/common/Tabs';
import { DataTable } from '@/components/common/DataTable';
import { SearchInput } from '@/components/common/SearchInput';
import { Select } from '@/components/common/Select';
import { Input } from '@/components/common/Input';
import { Pagination } from '@/components/common/Pagination';
import { Skeleton } from '@/components/common/Skeleton';
import { StudentActivityModal } from '@/components/admin/StudentActivityModal';

function usePaginatedAdminList(collectionName, filterFn) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const query = useQuery({
    queryKey: ['admin', collectionName],
    queryFn: () => listAdminCollection(collectionName),
  });
  const items = (query.data?.items || []).filter((item) =>
    filterFn ? filterFn(item, search.trim().toLowerCase()) : true
  );
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return { ...query, search, setSearch, page: currentPage, setPage, totalPages, paged };
}

export function AdminStudentsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('registered');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const pageSize = 15;

  const regQuery = useQuery({
    queryKey: ['admin', 'registeredUsers'],
    queryFn: () => listAdminCollection('registeredUsers'),
  });
  const enrQuery = useQuery({
    queryKey: ['admin', 'enrolledUsers'],
    queryFn: () => listAdminCollection('enrolledUsers'),
  });

  const regItems = regQuery.data?.items || [];
  const enrItems = enrQuery.data?.items || [];

  const qLower = search.trim().toLowerCase();
  const activeSource = activeTab === 'enrolled' ? enrItems : regItems;
  const filtered = activeSource.filter((u) =>
    !qLower
      ? true
      : `${u.userId} ${u.fullName} ${u.email} ${u.mobile || ''} ${u.organization || ''} ${(u.certificationTitles || []).join(' ')}`
          .toLowerCase()
          .includes(qLower)
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSuspend = async (user) => {
    const nextStatus = user.accountStatus === 'active' ? 'suspended' : 'active';
    try {
      await updateStudentAccountStatus({ userId: user.userId || user.id, accountStatus: nextStatus });
      notifySuccess(`Account ${nextStatus}`);
      qc.invalidateQueries({ queryKey: ['admin', 'registeredUsers'] });
      qc.invalidateQueries({ queryKey: ['admin', 'enrolledUsers'] });
    } catch (err) {
      notifyError('Update failed', err?.message);
    }
  };

  const isLoading = activeTab === 'enrolled' ? enrQuery.isLoading : regQuery.isLoading;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Students Directory</h1>
          <p className="text-sm text-slate-600">
            Inspect all registered users, enrolled certification students, and every test taken.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search User ID, name, email..."
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Registered Users
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{regItems.length}</p>
          </div>
          <Badge tone="neutral">registeredUsers</Badge>
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Enrolled Users
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{enrItems.length}</p>
          </div>
          <Badge tone="success">enrolledUsers</Badge>
        </Card>
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={(tab) => {
          setActiveTab(tab);
          setPage(1);
        }}
        tabs={[
          { id: 'registered', label: 'Registered Users', count: regItems.length },
          { id: 'enrolled', label: 'Enrolled Users', count: enrItems.length },
        ]}
      />

      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : activeTab === 'registered' ? (
        <>
          <DataTable
            data={paged}
            emptyTitle="No registered users found"
            columns={[
              {
                key: 'userId',
                header: 'User ID',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(r.userId || r.id)}
                    className="font-semibold text-primary-600 hover:underline focus-ring"
                  >
                    {r.userId || r.id}
                  </button>
                ),
              },
              { key: 'fullName', header: 'Name', render: (r) => r.fullName || '—' },
              { key: 'email', header: 'Email' },
              { key: 'mobile', header: 'Mobile', render: (r) => r.mobile || '—' },
              {
                key: 'isEnrolled',
                header: 'Enrollment',
                render: (r) => (
                  <Badge tone={r.isEnrolled ? 'success' : 'neutral'}>
                    {r.isEnrolled ? 'Enrolled' : 'Registered'}
                  </Badge>
                ),
              },
              {
                key: 'accountStatus',
                header: 'Status',
                render: (r) => (
                  <Badge tone={r.accountStatus === 'active' ? 'success' : 'danger'}>
                    {r.accountStatus}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedUserId(r.userId || r.id)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Activity
                    </Button>
                    {r.role !== 'admin' && (
                      <Button
                        size="sm"
                        variant={r.accountStatus === 'active' ? 'danger' : 'secondary'}
                        onClick={() => toggleSuspend(r)}
                      >
                        {r.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </>
      ) : (
        <>
          <DataTable
            data={paged}
            emptyTitle="No enrolled users yet"
            emptyDescription="Students appear here once they subscribe to a certification or enroll in a free test."
            columns={[
              {
                key: 'userId',
                header: 'User ID',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(r.userId || r.id)}
                    className="font-semibold text-primary-600 hover:underline focus-ring"
                  >
                    {r.userId || r.id}
                  </button>
                ),
              },
              { key: 'fullName', header: 'Name', render: (r) => r.fullName || '—' },
              { key: 'email', header: 'Email' },
              {
                key: 'certificationsCount',
                header: 'Certifications',
                render: (r) => (
                  <div className="space-y-1">
                    <Badge tone="primary">
                      {r.certificationsCount ?? (r.enrolledCertificationIds || []).length} Enrolled
                    </Badge>
                    {Array.isArray(r.certificationTitles) && r.certificationTitles.length > 0 && (
                      <p className="max-w-xs truncate text-xs text-slate-500">
                        {r.certificationTitles.join(', ')}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'enrolledTestsCount',
                header: 'Tests Enrolled',
                render: (r) => r.enrolledTestsCount ?? 0,
              },
              {
                key: 'testsTakenCount',
                header: 'Tests Taken',
                render: (r) => r.testsTakenCount ?? 0,
              },
              {
                key: 'averageScore',
                header: 'Avg Score',
                render: (r) => (r.testsTakenCount > 0 ? `${r.averageScore}%` : '—'),
              },
              {
                key: 'actions',
                header: 'Action',
                render: (r) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedUserId(r.userId || r.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Tests
                  </Button>
                ),
              },
            ]}
          />
          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      <StudentActivityModal
        open={Boolean(selectedUserId)}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  );
}

export function AdminEnrollmentsPage() {
  const qc = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState(null);
  const { paged, isLoading, search, setSearch, page, setPage, totalPages } = usePaginatedAdminList(
    'testEnrollments',
    (e, q) =>
      !q ||
      `${e.testTitle} ${e.userId} ${e.studentName || ''} ${e.studentEmail || ''} ${e.certificationId || e.courseId}`
        .toLowerCase()
        .includes(q)
  );

  const changeStatus = async (row, status) => {
    try {
      await updateEnrollmentStatus({
        enrollmentId: row.enrollmentKey || `${row.userId}_${row.testId}`,
        userId: row.userId,
        certificationId: row.certificationId || row.courseId,
        testId: row.testId || row.id,
        status,
      });
      notifySuccess('Enrollment status updated');
      qc.invalidateQueries({ queryKey: ['admin', 'testEnrollments'] });
    } catch (err) {
      notifyError('Update failed', err?.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Manage Enrollments</h1>
        <div className="w-full sm:w-64">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search student, test, User ID..."
          />
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <>
          <DataTable
            data={paged}
            columns={[
              {
                key: 'userId',
                header: 'User ID',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(r.userId)}
                    className="font-semibold text-primary-600 hover:underline focus-ring"
                  >
                    {r.userId}
                  </button>
                ),
              },
              {
                key: 'studentName',
                header: 'Student',
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-900">{r.studentName || 'Student'}</p>
                    {r.studentEmail && <p className="text-xs text-slate-500">{r.studentEmail}</p>}
                  </div>
                ),
              },
              { key: 'courseTitle', header: 'Certificate', render: (r) => r.courseTitle || r.courseId },
              { key: 'testTitle', header: 'Test' },
              { key: 'attemptCount', header: 'Attempts' },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Select
                    value={r.status}
                    onChange={(e) => changeStatus(r, e.target.value)}
                    options={[
                      { value: 'enrolled', label: 'enrolled' },
                      { value: 'suspended', label: 'suspended' },
                      { value: 'revoked', label: 'revoked' },
                      { value: 'expired', label: 'expired' },
                    ]}
                  />
                ),
              },
            ]}
          />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
      <StudentActivityModal
        open={Boolean(selectedUserId)}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  );
}

export function AdminAttemptsPage() {
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const { paged, isLoading, search, setSearch, page, setPage, totalPages } = usePaginatedAdminList(
    'attempts',
    (a, q) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return (
        !q ||
        `${a.testTitle} ${a.userId} ${a.studentName || ''} ${a.studentEmail || ''} ${a.status}`
          .toLowerCase()
          .includes(q)
      );
    }
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Examination Attempts</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-40">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'submitted', label: 'Submitted' },
                { value: 'expired', label: 'Expired' },
              ]}
            />
          </div>
          <div className="w-full sm:w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search attempts..." />
          </div>
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <>
          <DataTable
            data={paged}
            columns={[
              {
                key: 'userId',
                header: 'User ID',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(r.userId)}
                    className="font-semibold text-primary-600 hover:underline focus-ring"
                  >
                    {r.userId}
                  </button>
                ),
              },
              {
                key: 'studentName',
                header: 'Student',
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-900">{r.studentName || 'Student'}</p>
                    {r.studentEmail && <p className="text-xs text-slate-500">{r.studentEmail}</p>}
                  </div>
                ),
              },
              { key: 'testTitle', header: 'Test' },
              { key: 'attemptNumber', header: 'Attempt #' },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Badge tone={r.status === 'in_progress' ? 'warning' : 'success'}>{r.status}</Badge>
                ),
              },
              { key: 'startedAt', header: 'Started', render: (r) => formatDateTime(r.startedAt) },
            ]}
          />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
      <StudentActivityModal
        open={Boolean(selectedUserId)}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  );
}

export function AdminResultsPage() {
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const { paged, isLoading, search, setSearch, page, setPage, totalPages } = usePaginatedAdminList(
    'results',
    (r, q) => {
      if (outcomeFilter === 'passed' && !r.passed) return false;
      if (outcomeFilter === 'failed' && r.passed) return false;
      return (
        !q ||
        `${r.testTitle} ${r.userId} ${r.studentName || ''} ${r.studentEmail || ''}`
          .toLowerCase()
          .includes(q)
      );
    }
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Tests Taken & Results</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-36">
            <Select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Outcomes' },
                { value: 'passed', label: 'Passed' },
                { value: 'failed', label: 'Failed' },
              ]}
            />
          </div>
          <div className="w-full sm:w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search results..." />
          </div>
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <>
          <DataTable
            data={paged}
            columns={[
              {
                key: 'userId',
                header: 'User ID',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(r.userId)}
                    className="font-semibold text-primary-600 hover:underline focus-ring"
                  >
                    {r.userId}
                  </button>
                ),
              },
              {
                key: 'studentName',
                header: 'Student',
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-900">{r.studentName || 'Student'}</p>
                    {r.studentEmail && <p className="text-xs text-slate-500">{r.studentEmail}</p>}
                  </div>
                ),
              },
              { key: 'testTitle', header: 'Test' },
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
                  <Badge tone={r.passed ? 'success' : 'danger'}>{r.passed ? 'Pass' : 'Fail'}</Badge>
                ),
              },
              { key: 'submittedAt', header: 'Submitted', render: (r) => formatDateTime(r.submittedAt) },
            ]}
          />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
      <StudentActivityModal
        open={Boolean(selectedUserId)}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  );
}

export function AdminReportsPage() {
  const [selectedTestId, setSelectedTestId] = useState('');
  const [downloading, setDownloading] = useState(false);
  const { data: testsData } = useQuery({
    queryKey: ['admin', 'tests'],
    queryFn: () => listAdminCollection('tests'),
  });

  const handleExportCsv = async () => {
    try {
      setDownloading(true);
      const res = await exportTestReport({
        reportType: 'results',
        testId: selectedTestId || null,
      });
      const blob = new Blob([res.content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      notifySuccess('Report exported', `${res.rowCount} rows exported to CSV.`);
    } catch (err) {
      notifyError('Export failed', err?.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Reports & CSV Export</h1>
      <Card className="space-y-4">
        <Select
          label="Filter by Examination (Optional)"
          placeholder="All Examinations"
          value={selectedTestId}
          onChange={(e) => setSelectedTestId(e.target.value)}
          options={(testsData?.items || []).map((t) => ({ value: t.id, label: t.title }))}
        />
        <Button onClick={handleExportCsv} loading={downloading}>
          <Download className="h-4 w-4" />
          Download CSV Report
        </Button>
      </Card>
    </div>
  );
}

export function AdminSettingsPage() {
  const [form, setForm] = useState({
    schemaVersion: 1,
    platformName: 'CertiPro',
    supportEmail: 'abhilashbadiger0000@gmail.com',
    defaultPassingPercentage: 70,
    autosaveDebounceMs: 1500,
    maxActiveAttemptsPerUser: 3,
    defaultAllowResume: true,
    defaultAllowReview: true,
    maintenanceMode: false,
  });

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await manageCatalogEntity({
        entityType: 'platformSettings',
        payload: {
          ...form,
          defaultPassingPercentage: Number(form.defaultPassingPercentage),
          autosaveDebounceMs: Number(form.autosaveDebounceMs),
          maxActiveAttemptsPerUser: Number(form.maxActiveAttemptsPerUser),
        },
      });
      notifySuccess('Platform settings saved');
    } catch (err) {
      notifyError('Save failed', err?.message);
    }
  };

  useEffect(() => {
    // Settings page initializes defaults and lets admin override & persist
  }, []);

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Platform Settings</h1>
      <Card>
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Platform Name"
            value={form.platformName}
            onChange={(e) => setForm({ ...form, platformName: e.target.value })}
          />
          <Input
            label="Support Email"
            type="email"
            value={form.supportEmail}
            onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
          />
          <Input
            label="Default Passing Percentage"
            type="number"
            value={form.defaultPassingPercentage}
            onChange={(e) => setForm({ ...form, defaultPassingPercentage: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
            />
            Maintenance Mode
          </label>
          <Button type="submit">Save Settings</Button>
        </form>
      </Card>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { paged, isLoading, search, setSearch, page, setPage, totalPages } = usePaginatedAdminList(
    'auditLogs',
    (l, q) => !q || `${l.action} ${l.actorEmail} ${l.targetId}`.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
        <div className="w-full sm:w-64">
          <SearchInput value={search} onChange={setSearch} placeholder="Filter audit logs..." />
        </div>
      </div>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <>
          <DataTable
            data={paged}
            columns={[
              { key: 'action', header: 'Action', render: (r) => <Badge tone="info">{r.action}</Badge> },
              { key: 'actorEmail', header: 'Actor', render: (r) => r.actorEmail || r.actorId },
              { key: 'targetType', header: 'Resource' },
              { key: 'targetId', header: 'Target ID' },
              { key: 'outcome', header: 'Outcome' },
              { key: 'timestamp', header: 'Timestamp', render: (r) => formatDateTime(r.timestamp) },
            ]}
          />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
