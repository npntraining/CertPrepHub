import { AlertTriangle } from 'lucide-react';
import { isFirebaseConfigured } from '@/config/firebase';

export function SetupBanner() {
  if (isFirebaseConfigured) return null;

  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
    >
      <div className="container-page flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Firebase environment variables are not configured yet. Set{' '}
          <code className="font-mono font-semibold">VITE_FIREBASE_*</code> or{' '}
          <code className="font-mono font-semibold">VITE_USE_FIREBASE_EMULATOR=true</code> in{' '}
          <code className="font-mono">.env</code> to connect authentication, Firestore, and Cloud Functions.
        </span>
      </div>
    </div>
  );
}
