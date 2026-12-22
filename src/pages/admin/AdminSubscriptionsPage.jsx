import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listAdminCollection } from '@/services/adminService';
import { adminManageSubscription, formatInr } from '@/services/subscriptionService';
import { formatDate, formatDateTime } from '@/utils/format';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { Input } from '@/components/common/Input';
import { Select } from '@/components/common/Select';
import { Modal } from '@/components/common/Modal';
import { SearchInput } from '@/components/common/SearchInput';
import { Skeleton } from '@/components/common/Skeleton';

export function AdminSubscriptionsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [grantOpen, setGrantOpen] = useState(false);
  const [form, setForm] = useState({
    userId: '',
    courseId: '',
    planId: '6_months',
    reason: 'Manual admin grant',
  });
  const [busy, setBusy] = useState(false);

  const { data: subsData, isLoading } = useQuery({
    queryKey: ['admin', 'subscriptions'],
    queryFn: () => listAdminCollection('subscriptions'),
  });
  const { data: paysData } = useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () => listAdminCollection('payments'),
  });
  const { data: coursesData } = useQuery({
    queryKey: ['admin', 'courses'],
    queryFn: () => listAdminCollection('courses'),
  });

  const filteredSubs = (subsData?.items || []).filter(
    (s) =>
      !search.trim() ||
      `${s.userId} ${s.courseTitle} ${s.courseId}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleGrant = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      await adminManageSubscription({ ...form, action: 'grant' });
      notifySuccess('Subscription granted');
      setGrantOpen(false);
      qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
    } catch (err) {
      notifyError('Grant failed', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (sub) => {
    try {
      await adminManageSubscription({
        userId: sub.userId,
        courseId: sub.courseId,
        action: 'revoke',
        reason: 'Revoked by administrator',
      });
      notifySuccess('Subscription revoked');
      qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
    } catch (err) {
      notifyError('Revoke failed', err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Subscriptions & Payments</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Filter UID or certificate..." />
          </div>
          <Button onClick={() => setGrantOpen(true)}>Grant Subscription</Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <DataTable
          data={filteredSubs}
          emptyTitle="No subscriptions recorded"
          columns={[
            { key: 'userId', header: 'User ID' },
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
            { key: 'courseTitle', header: 'Certificate' },
            { key: 'planLabel', header: 'Plan' },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.status === 'active' ? 'success' : 'danger'}>{r.status}</Badge>
              ),
            },
            { key: 'expiresAt', header: 'Expires', render: (r) => formatDate(r.expiresAt) },
            {
              key: 'actions',
              header: 'Action',
              render: (r) =>
                r.status === 'active' && (
                  <Button size="sm" variant="danger" onClick={() => handleRevoke(r)}>
                    Revoke
                  </Button>
                ),
            },
          ]}
        />
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Recent Payment Orders</h2>
        <DataTable
          data={paysData?.items || []}
          emptyTitle="No payment orders yet"
          columns={[
            { key: 'orderId', header: 'Order ID' },
            { key: 'userEmail', header: 'Email' },
            { key: 'courseTitle', header: 'Certificate' },
            { key: 'amount', header: 'Amount', render: (p) => formatInr(p.amount) },
            {
              key: 'status',
              header: 'Status',
              render: (p) => (
                <Badge tone={p.status === 'paid' ? 'success' : 'neutral'}>{p.status}</Badge>
              ),
            },
            { key: 'createdAt', header: 'Created', render: (p) => formatDateTime(p.createdAt) },
          ]}
        />
      </Card>

      <Modal open={grantOpen} onClose={() => setGrantOpen(false)} title="Grant Certificate Subscription">
        <form onSubmit={handleGrant} className="space-y-3">
          <Input
            label="Student ID (User001) or Firebase UID"
            required
            placeholder="e.g. User001"
            value={form.userId}
            onChange={(e) => setForm({ ...form, userId: e.target.value })}
          />
          <Select
            label="Certificate"
            required
            placeholder="Select certificate..."
            value={form.courseId}
            onChange={(e) => setForm({ ...form, courseId: e.target.value })}
            options={(coursesData?.items || []).map((c) => ({ value: c.id, label: c.title }))}
          />
          <Select
            label="Plan Duration"
            value={form.planId}
            onChange={(e) => setForm({ ...form, planId: e.target.value })}
            options={[
              { value: '6_months', label: '6 Months (180 days)' },
              { value: '1_year', label: '1 Year (365 days)' },
            ]}
          />
          <Input
            label="Reason"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
          <Button type="submit" loading={busy}>Grant Access</Button>
        </form>
      </Modal>
    </div>
  );
}
