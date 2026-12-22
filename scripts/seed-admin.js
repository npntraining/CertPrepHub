import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import {
  registeredUserRef,
  resolveUserIdForAuthUid,
} from '../functions/src/utils/firestorePaths.js';

async function main() {
  const args = process.argv.slice(2);
  const emailIdx = args.indexOf('--email');
  const uidIdx = args.indexOf('--uid');
  const revoke = args.includes('--revoke');
  const useEmulator = args.includes('--emulator');

  if (useEmulator) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
    process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  }

  const targetEmail = emailIdx !== -1 ? args[emailIdx + 1] : null;
  const targetUid = uidIdx !== -1 ? args[uidIdx + 1] : null;

  if (!targetEmail && !targetUid) {
    console.error('Usage: node scripts/seed-admin.js --email <admin@example.com> [--emulator] [--revoke]');
    process.exit(1);
  }

  if (
    !process.env.FIREBASE_AUTH_EMULATOR_HOST &&
    !process.env.GOOGLE_APPLICATION_CREDENTIALS
  ) {
    console.error('Set GOOGLE_APPLICATION_CREDENTIALS or pass --emulator.');
    process.exit(1);
  }

  if (getApps().length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'demo-exam-platform';
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
      const sa = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
      initializeApp({ credential: cert(sa), projectId });
    } else {
      initializeApp({ projectId });
    }
  }

  const auth = getAuth();
  const db = getFirestore();

  const userRecord = targetUid
    ? await auth.getUser(targetUid)
    : await auth.getUserByEmail(targetEmail);

  const newClaims = revoke
    ? { admin: false, role: 'student' }
    : { admin: true, role: 'admin' };

  await auth.setCustomUserClaims(userRecord.uid, newClaims);

  const nowIso = new Date().toISOString();
  const adminRef = db.collection('admins').doc(userRecord.uid);
  if (revoke) {
    await adminRef.delete().catch(() => {});
  } else {
    await adminRef.set(
      {
        authUid: userRecord.uid,
        email: userRecord.email || '',
        role: 'admin',
        createdAt: nowIso,
      },
      { merge: true }
    );
  }

  const existingUserId = await resolveUserIdForAuthUid(db, userRecord.uid);
  if (existingUserId) {
    await registeredUserRef(db, existingUserId).set(
      {
        role: revoke ? 'student' : 'admin',
        accountStatus: 'active',
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  await db.collection('auditLogs').add({
    actorId: 'cli-seed-admin',
    action: revoke ? 'REVOKE_ADMIN_CLAIM' : 'ASSIGN_ADMIN_CLAIM',
    targetType: 'admins',
    targetId: userRecord.uid,
    outcome: 'success',
    metadata: { email: userRecord.email, userId: existingUserId || null },
    timestamp: nowIso,
  });

  console.log(
    `${revoke ? 'Revoked' : 'Assigned'} admin privileges for ${userRecord.email} (${userRecord.uid}).`
  );
}

main().catch((err) => {
  console.error('seed-admin failed:', err);
  process.exit(1);
});
