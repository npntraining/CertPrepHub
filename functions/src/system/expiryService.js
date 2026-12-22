import { finalizeAttemptCore } from '../results/resultService.js';
import { recordAuditLog } from '../utils/auditLogger.js';

/**
 * Finds timed in_progress attempts across all enrolledUsers/{userId}/certifications/{certId}/attempts
 * whose expiresAt <= now and finalizes them idempotently.
 */
export async function finalizeExpiredAttemptsJob(db, nowIso = new Date().toISOString()) {
  const snap = await db
    .collectionGroup('attempts')
    .where('status', '==', 'in_progress')
    .where('expiresAt', '<=', nowIso)
    .get();

  let finalizedCount = 0;
  for (const docSnap of snap.docs) {
    const attempt = docSnap.data();
    if (!attempt.isTimed || !attempt.expiresAt) continue;
    try {
      await finalizeAttemptCore(db, attempt.id, { expiredAutoSubmit: true });
      finalizedCount += 1;
    } catch (err) {
      console.error(`Failed to auto-finalize expired attempt ${attempt.id}:`, err);
    }
  }

  if (finalizedCount > 0) {
    await recordAuditLog(db, {
      actorId: 'system-scheduler',
      action: 'FINALIZE_EXPIRED_ATTEMPTS',
      targetType: 'attempts',
      targetId: 'batch',
      metadata: { finalizedCount },
    });
  }

  return { finalizedCount };
}
