import { useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, FileCode2, Wand2 } from 'lucide-react';
import { importContentJson, validateContentJson } from '@/services/adminService';
import { normalizeV2TestFileToTests } from '@/utils/quizV2Adapter';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export function AdminImportJsonPage() {
  const [rawJson, setRawJson] = useState('');
  const [v2CourseId, setV2CourseId] = useState('');
  const [v2ModuleId, setV2ModuleId] = useState('');
  const [validationResult, setValidationResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawJson(String(reader.result || ''));
      setValidationResult(null);
    };
    reader.readAsText(file);
  };

  const parseInput = () => {
    try {
      return JSON.parse(rawJson);
    } catch (err) {
      notifyError('Invalid JSON syntax', err.message);
      return null;
    }
  };

  const handleDryRun = async () => {
    const parsed = parseInput();
    if (!parsed) return;
    try {
      setBusy(true);
      const res = await validateContentJson({ mode: 'single_test', test: parsed });
      setValidationResult(res);
      if (res.valid) notifySuccess('Dry-run validation passed');
      else notifyError('Validation errors found');
    } catch (err) {
      notifyError('Validation failed', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConvertV2 = () => {
    const parsed = parseInput();
    if (!parsed) return;
    try {
      const converted = normalizeV2TestFileToTests(parsed, {
        ...(v2CourseId.trim() ? { courseId: v2CourseId.trim() } : {}),
        ...(v2ModuleId.trim() ? { moduleIds: [v2ModuleId.trim()] } : {}),
      });
      if (!converted.length) {
        notifyError('Conversion failed', 'No quiz modules or questions detected in JSON.');
        return;
      }
      const output = converted.length === 1 ? converted[0] : converted;
      setRawJson(JSON.stringify(output, null, 2));
      setValidationResult(null);
      notifySuccess(
        `Converted ${converted.length} test${converted.length > 1 ? 's' : ''} to CertPrepHub JSON`
      );
    } catch (err) {
      notifyError('Conversion failed', err?.message);
    }
  };

  const handleImport = async (asDraft = false) => {
    const parsed = parseInput();
    if (!parsed) return;
    try {
      setBusy(true);
      const payload = asDraft ? { ...parsed, status: 'draft' } : parsed;
      const res = await importContentJson({ mode: 'single_test', test: payload, dryRun: false });
      setValidationResult(res);
      if (res.ok) {
        notifySuccess(asDraft ? 'Saved as draft' : 'Imported & published', res.versionId || '');
      } else {
        notifyError('Import rejected', res.errors?.[0]?.message || 'Validation error');
      }
    } catch (err) {
      notifyError('Import failed', err?.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Import & Validate JSON</h1>
        <p className="text-sm text-slate-600">
          Upload or paste a test JSON file, run server-side dry-run validation, preview structure,
          and publish or save as draft.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            Choose JSON File
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <FileCode2 className="h-4 w-4" />
            Canonical Test JSON Schema v1
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="v2-course-id"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Optional Course ID (for V2 conversion)
            </label>
            <input
              id="v2-course-id"
              type="text"
              value={v2CourseId}
              onChange={(e) => setV2CourseId(e.target.value)}
              placeholder="e.g., aws-cloud-practitioner"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-ring"
            />
          </div>
          <div>
            <label
              htmlFor="v2-module-id"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Optional Module ID (for V2 conversion)
            </label>
            <input
              id="v2-module-id"
              type="text"
              value={v2ModuleId}
              onChange={(e) => setV2ModuleId(e.target.value)}
              placeholder="e.g., cloud-storage-compute"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-ring"
            />
          </div>
        </div>

        <textarea
          rows={14}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='Paste test JSON here (CertPrepHub canonical OR V2 quiz format)...'
          className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 focus-ring"
        />

        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={handleConvertV2} disabled={!rawJson.trim() || busy}>
            <Wand2 className="h-4 w-4" />
            Convert V2 JSON
          </Button>
          <Button variant="secondary" onClick={handleDryRun} loading={busy} disabled={!rawJson.trim()}>
            Validate (Dry Run)
          </Button>
          <Button variant="secondary" onClick={() => handleImport(true)} loading={busy} disabled={!rawJson.trim()}>
            Save as Draft
          </Button>
          <Button onClick={() => handleImport(false)} loading={busy} disabled={!rawJson.trim()}>
            Validate & Publish
          </Button>
        </div>
      </Card>

      {validationResult && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            {validationResult.valid ? (
              <Badge tone="success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Valid Payload
              </Badge>
            ) : (
              <Badge tone="danger">
                <AlertCircle className="h-3.5 w-3.5" /> Validation Failed
              </Badge>
            )}
            {validationResult.summary && (
              <span className="text-xs text-slate-600">
                {validationResult.summary.questions} questions • {validationResult.summary.maxMarks} max marks
              </span>
            )}
          </div>

          {validationResult.errors?.length > 0 && (
            <ul className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              {validationResult.errors.map((err, i) => (
                <li key={i}>
                  <strong>{err.file}</strong> {err.path ? `[${err.path}]` : ''}: {err.message}
                </li>
              ))}
            </ul>
          )}

          {validationResult.preview && (
            <div className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-semibold">{validationResult.preview.title}</p>
              <p className="text-xs text-slate-500">
                Course: {validationResult.preview.courseId} • Version: v{validationResult.preview.contentVersion}
              </p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
