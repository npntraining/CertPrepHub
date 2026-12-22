import { Cloud, CloudOff, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/common/Button';

export function SyncStatusBadge({ syncStatus, dirtyCount = 0, onRetry }) {
  if (syncStatus === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return (
      <div
        role="status"
        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-danger"
      >
        <CloudOff className="h-3.5 w-3.5" />
        <span>
          Offline {dirtyCount > 0 ? `(${dirtyCount} unsaved)` : 'â€” answers queued'}
        </span>
      </div>
    );
  }

  if (syncStatus === 'error') {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-danger">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>Sync failed ({dirtyCount} unsaved)</span>
        {onRetry && (
          <Button size="sm" variant="ghost" onClick={onRetry} className="h-auto px-1.5 py-0 text-xs underline">
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (syncStatus === 'saving') {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>Saving...</span>
      </div>
    );
  }

  if (syncStatus === 'dirty' || dirtyCount > 0) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
        <Cloud className="h-3.5 w-3.5" />
        <span>Unsaved ({dirtyCount})</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" />
      <span>Saved</span>
    </div>
  );
}
