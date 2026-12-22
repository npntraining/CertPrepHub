import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, CheckCircle2, Download, RotateCcw } from 'lucide-react';
import {
  archiveTest,
  exportTestReport,
  getAdminVersionQuestions,
  listAdminCollection,
  manageCatalogEntity,
  publishTestVersion,
  restoreTestVersion,
} from '@/services/adminService';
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

export function AdminCategoriesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => listAdminCollection('categories'),
  });
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ id: '', slug: '', title: '', description: '', sortOrder: 1, isPublished: true });

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await manageCatalogEntity({
        entityType: 'category',
        payload: { ...form, sortOrder: Number(form.sortOrder) },
      });
      notifySuccess('Category saved');
      setFormOpen(false);
      qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
    } catch (err) {
      notifyError('Save failed', err?.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Manage Categories</h1>
        <Button
          onClick={() => {
            setForm({ id: '', slug: '', title: '', description: '', sortOrder: 1, isPublished: true });
            setFormOpen(true);
          }}
        >
          Add Category
        </Button>
      </div>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <DataTable
          data={data?.items || []}
          columns={[
            { key: 'id', header: 'ID' },
            { key: 'title', header: 'Title' },
            { key: 'courseCount', header: 'Certificates', render: (r) => r.courseCount ?? 0 },
            {
              key: 'isPublished',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.isPublished ? 'success' : 'neutral'}>
                  {r.isPublished ? 'Published' : 'Hidden'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Edit',
              render: (r) => (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setForm(r);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </Button>
              ),
            },
          ]}
        />
      )}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Save Category">
        <form onSubmit={handleSave} className="space-y-3">
          <Input label="ID" required value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
          <Input label="Slug" required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input label="Description" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input label="Sort Order" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} />
            Published
          </label>
          <Button type="submit">Save Category</Button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminCoursesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'courses'],
    queryFn: () => listAdminCollection('courses'),
  });

  const togglePublish = async (course) => {
    try {
      await manageCatalogEntity({
        entityType: 'course',
        payload: { ...course, schemaVersion: 1, isPublished: !course.isPublished },
      });
      notifySuccess('Certificate updated');
      qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
    } catch (err) {
      notifyError('Update failed', err?.message);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Manage Certificates</h1>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <DataTable
          data={data?.items || []}
          columns={[
            { key: 'title', header: 'Certificate' },
            { key: 'categoryId', header: 'Category' },
            { key: 'difficulty', header: 'Difficulty' },
            { key: 'moduleCount', header: 'Modules', render: (r) => r.moduleCount ?? 0 },
            { key: 'totalQuestions', header: 'Questions', render: (r) => r.totalQuestions ?? 0 },
            {
              key: 'isPublished',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.isPublished ? 'success' : 'neutral'}>
                  {r.isPublished ? 'Published' : 'Draft'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <Button size="sm" variant="secondary" onClick={() => togglePublish(r)}>
                  {r.isPublished ? 'Unpublish' : 'Publish'}
                </Button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

export function AdminModulesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'modules'],
    queryFn: () => listAdminCollection('modules'),
  });

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Manage Modules</h1>
      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <DataTable
          data={data?.items || []}
          columns={[
            { key: 'title', header: 'Module' },
            { key: 'courseId', header: 'Certificate ID' },
            { key: 'sortOrder', header: 'Order' },
            { key: 'practiceTestCount', header: 'Practice Tests', render: (r) => r.practiceTestCount ?? 0 },
            {
              key: 'isPublished',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.isPublished !== false ? 'success' : 'neutral'}>
                  {r.isPublished !== false ? 'Published' : 'Hidden'}
                </Badge>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

export function AdminTestsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedTest, setSelectedTest] = useState(null);
  const { data: testsData, isLoading } = useQuery({
    queryKey: ['admin', 'tests'],
    queryFn: () => listAdminCollection('tests'),
  });
  const { data: versionsData } = useQuery({
    queryKey: ['admin', 'testVersions'],
    queryFn: () => listAdminCollection('testVersions'),
  });

  const tests = (testsData?.items || []).filter((t) =>
    !search.trim() || `${t.title} ${t.id}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleStatus = async (testId, status) => {
    try {
      await archiveTest({ testId, status });
      notifySuccess(`Test marked as ${status}`);
      qc.invalidateQueries({ queryKey: ['admin', 'tests'] });
    } catch (err) {
      notifyError('Update failed', err?.message);
    }
  };

  const handleExportJson = async (testId) => {
    try {
      const res = await exportTestReport({ reportType: 'normalized_test_json', testId });
      const blob = new Blob([res.content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      notifySuccess('Exported normalized JSON');
    } catch (err) {
      notifyError('Export failed', err?.message);
    }
  };

  const handleRestoreVersion = async (testId, versionId) => {
    try {
      await restoreTestVersion({ testId, versionId });
      notifySuccess('Restored version', versionId);
      setSelectedTest(null);
      qc.invalidateQueries({ queryKey: ['admin', 'tests'] });
    } catch (err) {
      notifyError('Restore failed', err?.message);
    }
  };

  const versionsForSelected = (versionsData?.items || []).filter(
    (v) => v.testId === selectedTest?.id
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Manage Tests & Versions</h1>
        <div className="w-full sm:w-64">
          <SearchInput value={search} onChange={setSearch} placeholder="Filter tests..." />
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <DataTable
          data={tests}
          columns={[
            { key: 'title', header: 'Test Title' },
            { key: 'type', header: 'Type', render: (r) => <Badge tone="info">{r.type}</Badge> },
            { key: 'contentVersion', header: 'Ver.', render: (r) => `v${r.contentVersion || 1}` },
            { key: 'questionCount', header: 'Qs' },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.status === 'published' ? 'success' : r.status === 'draft' ? 'warning' : 'neutral'}>
                  {r.status}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  {r.status !== 'published' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() =>
                        publishTestVersion({ testId: r.id, versionId: r.activeVersionId })
                          .then(() => {
                            notifySuccess('Test published');
                            qc.invalidateQueries({ queryKey: ['admin', 'tests'] });
                          })
                          .catch((e) => notifyError('Publish error', e.message))
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Publish
                    </Button>
                  )}
                  {r.status !== 'archived' && (
                    <Button size="sm" variant="secondary" onClick={() => handleStatus(r.id, 'archived')}>
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setSelectedTest(r)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Versions
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleExportJson(r.id)}>
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={Boolean(selectedTest)}
        onClose={() => setSelectedTest(null)}
        title={`Versions â€” ${selectedTest?.title || ''}`}
      >
        <div className="space-y-3">
          {versionsForSelected.length === 0 ? (
            <p className="text-sm text-slate-500">No version snapshots found.</p>
          ) : (
            versionsForSelected.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {v.id} {selectedTest?.activeVersionId === v.id ? '(Active)' : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {v.questionCount} questions â€¢ {v.maxMarks} marks â€¢ {v.status}
                  </p>
                </div>
                {selectedTest?.activeVersionId !== v.id && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleRestoreVersion(selectedTest.id, v.id)}
                  >
                    Restore
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}

export function AdminQuestionBankPage() {
  const [selectedVersion, setSelectedVersion] = useState('');
  const { data: versionsData } = useQuery({
    queryKey: ['admin', 'testVersions'],
    queryFn: () => listAdminCollection('testVersions'),
  });
  const versions = versionsData?.items || [];
  const activeVersion = selectedVersion || versions[0]?.id || '';

  const { data: qData, isLoading } = useQuery({
    queryKey: ['admin', 'versionQuestions', activeVersion],
    enabled: Boolean(activeVersion),
    queryFn: () => getAdminVersionQuestions(activeVersion),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Question Bank Inspector</h1>
        <div className="w-full sm:w-80">
          <Select
            value={activeVersion}
            onChange={(e) => setSelectedVersion(e.target.value)}
            options={versions.map((v) => ({ value: v.id, label: `${v.id} (${v.questionCount} Qs)` }))}
          />
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <div className="space-y-3">
          {(qData?.questions || []).map((q, idx) => (
            <Card key={q.id} className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  #{idx + 1} ({q.id}) â€” {q.topic}
                </span>
                <div className="flex gap-1.5">
                  <Badge tone="info">{q.type}</Badge>
                  <Badge tone="neutral">{q.marks}m</Badge>
                </div>
              </div>
              <p className="text-slate-700">{q.question}</p>
              <p className="text-xs text-emerald-700">
                Correct Answer(s): {(q.correctAnswers || []).join(', ')}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
