import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  Users,
} from 'lucide-react';
import { getAdminAnalytics } from '@/services/adminService';
import { formatDateTime } from '@/utils/format';
import { Card, CardHeader } from '@/components/common/Card';
import { StatCard } from '@/components/common/StatCard';
import { Badge } from '@/components/common/Badge';
import { DataTable } from '@/components/common/DataTable';
import { Skeleton } from '@/components/common/Skeleton';
import { PerformanceBarChart, TrendLineChart } from '@/components/charts/ResultCharts';

export function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'analytics'],
    queryFn: getAdminAnalytics,
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const m = data?.metrics || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administrator Overview</h1>
        <p className="text-sm text-slate-600">
          Platform metrics derived directly from Firestore records and completed attempts.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Registered Students"
          value={m.totalStudents ?? 0}
          subtitle={`${m.enrolledStudents ?? 0} enrolled • ${m.activeStudents ?? 0} active`}
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Catalog Content"
          value={`${m.totalCourses ?? 0} Certificates`}
          subtitle={`${m.totalModules ?? 0} modules • ${m.publishedTests ?? 0} tests • ${m.totalQuestions ?? 0} Qs`}
          icon={BookOpen}
          tone="neutral"
        />
        <StatCard
          title="Enrollments & Attempts"
          value={m.totalEnrollments ?? 0}
          subtitle={`${m.completedAttempts ?? 0} completed • ${m.inProgressAttempts ?? 0} active`}
          icon={ClipboardCheck}
          tone="warning"
        />
        <StatCard
          title="Platform Performance"
          value={`${m.averageScore ?? 0}% avg`}
          subtitle={`Pass rate: ${m.passPercentage ?? 0}%`}
          icon={Award}
          tone="success"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Completions Trend" subtitle="Daily submitted examinations" />
          <div className="mt-3">
            <TrendLineChart data={data?.trends || []} xKey="date" yKey="completions" />
          </div>
        </Card>
        <Card>
          <CardHeader title="Certificate Popularity" subtitle="Total enrollments per certificate" />
          <div className="mt-3">
            <PerformanceBarChart
              data={data?.coursePopularity || []}
              dataKey="enrollments"
              nameKey="title"
            />
          </div>
        </Card>
      </div>

      <Card className="space-y-4">
        <CardHeader title="Test-Wise Performance" />
        <DataTable
          keyField="testId"
          data={data?.testPerformance || []}
          emptyTitle="No test submissions yet"
          columns={[
            { key: 'testTitle', header: 'Test' },
            { key: 'attempts', header: 'Attempts' },
            { key: 'averageScore', header: 'Avg Score', render: (r) => `${r.averageScore}%` },
            { key: 'passRate', header: 'Pass Rate', render: (r) => `${r.passRate}%` },
          ]}
        />
      </Card>

      <Card className="space-y-4">
        <CardHeader title="Recent Tests Taken" />
        <DataTable
          data={data?.recentResults || []}
          emptyTitle="No test submissions yet"
          columns={[
            { key: 'userId', header: 'User ID' },
            {
              key: 'studentName',
              header: 'Student',
              render: (r) => r.studentName || 'Student',
            },
            { key: 'testTitle', header: 'Test' },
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
      </Card>

      <Card className="space-y-4">
        <CardHeader title="Recent Audit Activity" />
        <DataTable
          data={data?.recentAuditLogs || []}
          emptyTitle="No audit events yet"
          columns={[
            { key: 'action', header: 'Action', render: (r) => <Badge tone="info">{r.action}</Badge> },
            { key: 'actorEmail', header: 'Actor', render: (r) => r.actorEmail || r.actorId },
            { key: 'targetId', header: 'Target' },
            { key: 'timestamp', header: 'Time', render: (r) => formatDateTime(r.timestamp) },
          ]}
        />
      </Card>
    </div>
  );
}
