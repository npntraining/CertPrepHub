export async function recordAuditLog(db, {
  actorId,
  actorEmail = null,
  action,
  targetType,
  targetId,
  outcome = 'success',
  metadata = {},
}) {
  const ref = db.collection('auditLogs').doc();
  const payload = {
    id: ref.id,
    actorId: actorId || 'system',
    actorEmail,
    action,
    targetType,
    targetId,
    outcome,
    metadata,
    timestamp: new Date().toISOString(),
  };
  await ref.set(payload);
  return payload;
}
