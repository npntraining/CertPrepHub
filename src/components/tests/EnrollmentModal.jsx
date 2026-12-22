import { useState } from 'react';
import { ShieldCheck, Clock, HelpCircle, AlertCircle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { formatDuration } from '@/utils/format';

export function EnrollmentModal({ open, onClose, test, onConfirmEnroll, loading }) {
  const [accepted, setAccepted] = useState(false);

  if (!test) return null;

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title="Confirm Test Enrollment"
      description="Individual test enrollment is required before accessing examination questions."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={() => onConfirmEnroll(accepted)}
            disabled={!accepted || loading}
            loading={loading}
          >
            <ShieldCheck className="h-4 w-4" />
            Confirm & Enroll
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="font-semibold text-slate-900">{test.title}</h4>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <HelpCircle className="h-3.5 w-3.5" />
              {test.questionCount} Questions ({test.maxMarks} Marks)
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {test.isTimed ? formatDuration(test.durationMinutes) : 'Untimed'}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-slate-900">Examination Rules:</p>
          <ul className="list-disc space-y-1 pl-5 text-slate-600">
            <li>Enrolling does not start the examination timer. The timer starts only when you click Start Test.</li>
            <li>
              {test.maxAttempts === null
                ? 'Unlimited attempts are permitted for this test.'
                : `Maximum ${test.maxAttempts} attempt(s) permitted.`}
            </li>
            <li>
              {test.negativeMarkingEnabled
                ? 'Negative marking applies for incorrect responses.'
                : 'No negative marking applies.'}
            </li>
            <li>All scoring and deadlines are enforced server-side.</li>
          </ul>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3">
          <input
            id="accept-exam-instructions"
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus-ring"
          />
          <label
            htmlFor="accept-exam-instructions"
            className="text-xs font-medium text-slate-700"
          >
            I have read and agree to the examination instructions, attempt limits, and evaluation policy.
          </label>
        </div>

        {!accepted && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <AlertCircle className="h-3.5 w-3.5" />
            Accept the instructions above to complete enrollment.
          </p>
        )}
      </div>
    </Modal>
  );
}
