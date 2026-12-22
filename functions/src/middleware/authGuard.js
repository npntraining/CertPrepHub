import { HttpsError } from 'firebase-functions/v2/https';
import {
  flattenProfileRecord,
  registeredUserRef,
  resolveUserIdForAuthUid,
} from '../utils/firestorePaths.js';

export class AppError extends Error {
  constructor(code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export function toHttpsError(err) {
  if (err instanceof HttpsError) return err;
  if (err instanceof AppError) {
    return new HttpsError(err.code, err.message, err.details);
  }
  console.error('Unhandled Cloud Function error:', err);
  return new HttpsError('internal', 'An internal server error occurred.');
}

export function requireAuth(authContext) {
  if (!authContext || !authContext.uid) {
    throw new AppError('unauthenticated', 'Authentication is required for this operation.');
  }
  return {
    uid: authContext.uid,
    email: authContext.token?.email || authContext.email || '',
    displayName: authContext.token?.name || authContext.displayName || '',
    photoURL: authContext.token?.picture || authContext.photoURL || '',
    admin: Boolean(authContext.token?.admin),
  };
}

export function requireAdmin(authContext) {
  const user = requireAuth(authContext);
  if (!user.admin) {
    throw new AppError('permission-denied', 'Administrator privileges are required.');
  }
  return user;
}

export async function requireActiveAccount(db, uidOrUserId) {
  const userId = await resolveUserIdForAuthUid(db, uidOrUserId);
  if (!userId) {
    throw new AppError('failed-precondition', 'Student profile has not been initialized.');
  }
  const userSnap = await registeredUserRef(db, userId).get();
  if (!userSnap.exists) {
    throw new AppError('failed-precondition', 'Student profile has not been initialized.');
  }
  const userData = userSnap.data();
  if (userData.accountStatus && userData.accountStatus !== 'active') {
    throw new AppError('permission-denied', 'Your account is suspended or inactive.');
  }
  return flattenProfileRecord({ id: userSnap.id, ...userData });
}

export async function enforceRateLimit(db, bucketKey, { limit = 60, windowMs = 60000 } = {}) {
  const now = Date.now();
  const ref = db.collection('rateLimits').doc(bucketKey.replace(/[^a-zA-Z0-9_-]/g, '_'));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : null;
    if (!data || now - data.windowStartMs > windowMs) {
      tx.set(ref, { windowStartMs: now, count: 1, updatedAt: new Date(now).toISOString() });
      return;
    }
    if (data.count >= limit) {
      throw new AppError('resource-exhausted', 'Too many requests. Please slow down and try again.');
    }
    tx.update(ref, {
      count: data.count + 1,
      updatedAt: new Date(now).toISOString(),
    });
  });
}
