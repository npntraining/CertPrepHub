export const USER_ID_PREFIX = 'User';
export const USER_ID_PAD = 3;

export function formatSequentialUserId(num) {
  const n = Math.max(1, Number(num) || 1);
  return `${USER_ID_PREFIX}${String(n).padStart(USER_ID_PAD, '0')}`;
}

export function isSequentialUserId(value) {
  return typeof value === 'string' && /^User\d+$/.test(value.trim());
}

export function buildPersonalDetails(data = {}, existing = {}) {
  return {
    fullName: String(data.fullName ?? existing.fullName ?? '').trim(),
    email: String(data.email ?? existing.email ?? '').trim(),
    photoURL: String(data.photoURL ?? existing.photoURL ?? '').trim(),
    mobile: String(data.mobile ?? existing.mobile ?? '').trim(),
    organization: String(data.organization ?? existing.organization ?? '').trim(),
    educationQualification: String(
      data.educationQualification ?? existing.educationQualification ?? ''
    ).trim(),
    experience: String(data.experience ?? existing.experience ?? '').trim(),
  };
}

export function flattenProfileRecord(docData) {
  if (!docData) return null;
  const pd = docData.personalDetails || {};
  const userId = docData.userId || docData.id || '';
  const authUid = docData.authUid || docData.uid || '';
  return {
    ...docData,
    id: userId,
    userId,
    uid: authUid,
    authUid,
    fullName: pd.fullName ?? docData.fullName ?? '',
    email: pd.email ?? docData.email ?? '',
    photoURL: pd.photoURL ?? docData.photoURL ?? '',
    mobile: pd.mobile ?? docData.mobile ?? '',
    organization: pd.organization ?? docData.organization ?? '',
    educationQualification: pd.educationQualification ?? docData.educationQualification ?? '',
    experience: pd.experience ?? docData.experience ?? '',
    personalDetails: buildPersonalDetails(pd, docData),
  };
}

export function usersCounterRef(db) {
  return db.collection('counters').doc('users');
}

export function authUidIndexRef(db, authUid) {
  return db.collection('authUidIndex').doc(authUid);
}

export function attemptIndexRef(db, attemptId) {
  return db.collection('attemptIndex').doc(attemptId);
}

export function paymentIndexRef(db, orderId) {
  return db.collection('paymentIndex').doc(orderId);
}

export function registeredUserRef(db, userId) {
  return db.collection('registeredUsers').doc(userId);
}

export function enrolledUserRef(db, userId) {
  return db.collection('enrolledUsers').doc(userId);
}

export function certificationsColRef(db, userId) {
  return enrolledUserRef(db, userId).collection('certifications');
}

export function certificationRef(db, userId, certificationId) {
  return certificationsColRef(db, userId).doc(certificationId);
}

export function certPaymentsColRef(db, userId, certificationId) {
  return certificationRef(db, userId, certificationId).collection('payments');
}

export function certPaymentRef(db, userId, certificationId, orderId) {
  return certPaymentsColRef(db, userId, certificationId).doc(orderId);
}

export function certTestEnrollmentsColRef(db, userId, certificationId) {
  return certificationRef(db, userId, certificationId).collection('testEnrollments');
}

export function certTestEnrollmentRef(db, userId, certificationId, testId) {
  return certTestEnrollmentsColRef(db, userId, certificationId).doc(testId);
}

export function certAttemptsColRef(db, userId, certificationId) {
  return certificationRef(db, userId, certificationId).collection('attempts');
}

export function certAttemptRef(db, userId, certificationId, attemptId) {
  return certAttemptsColRef(db, userId, certificationId).doc(attemptId);
}

export function certAttemptResponsesColRef(db, userId, certificationId, attemptId) {
  return certAttemptRef(db, userId, certificationId, attemptId).collection('responses');
}

export function certAttemptResponseRef(db, userId, certificationId, attemptId, questionId) {
  return certAttemptResponsesColRef(db, userId, certificationId, attemptId).doc(questionId);
}

export function certAttemptIntegrityEventsColRef(db, userId, certificationId, attemptId) {
  return certAttemptRef(db, userId, certificationId, attemptId).collection('integrityEvents');
}

export function certResultsColRef(db, userId, certificationId) {
  return certificationRef(db, userId, certificationId).collection('results');
}

export function certResultRef(db, userId, certificationId, attemptId) {
  return certResultsColRef(db, userId, certificationId).doc(attemptId);
}

export function certResultDetailRef(db, userId, certificationId, attemptId) {
  return certificationRef(db, userId, certificationId).collection('resultDetails').doc(attemptId);
}

export function userBookmarksColRef(db, userId) {
  return enrolledUserRef(db, userId).collection('bookmarks');
}

export function userBookmarkRef(db, userId, questionId) {
  return userBookmarksColRef(db, userId).doc(questionId);
}

export async function resolveUserIdForAuthUid(db, idOrAuthUid) {
  if (!idOrAuthUid) return null;
  if (isSequentialUserId(idOrAuthUid)) return idOrAuthUid;
  const snap = await authUidIndexRef(db, idOrAuthUid).get();
  if (!snap.exists) return null;
  return snap.data()?.userId || null;
}

export async function resolveAttemptLocation(db, attemptId) {
  if (!attemptId) return null;
  const snap = await attemptIndexRef(db, attemptId).get();
  return snap.exists ? snap.data() : null;
}

export async function resolvePaymentLocation(db, orderId) {
  if (!orderId) return null;
  const snap = await paymentIndexRef(db, orderId).get();
  return snap.exists ? snap.data() : null;
}

export async function ensureEnrolledUserAndCert(
  db,
  { userId, authUid, course, accessType = 'free', nowIso = new Date().toISOString() }
) {
  const certificationId = course?.id;
  if (!userId || !certificationId) {
    throw new Error('userId and certificationId are required to create enrolledUser.');
  }

  return db.runTransaction(async (tx) => {
    const regRef = registeredUserRef(db, userId);
    const enrRef = enrolledUserRef(db, userId);
    const certRef = certificationRef(db, userId, certificationId);

    const [regSnap, enrSnap, certSnap] = await Promise.all([
      tx.get(regRef),
      tx.get(enrRef),
      tx.get(certRef),
    ]);

    const regData = regSnap.exists ? regSnap.data() : {};
    const existingEnr = enrSnap.exists ? enrSnap.data() : null;
    const personalDetails = buildPersonalDetails(
      regData.personalDetails || existingEnr?.personalDetails || {}
    );
    const effectiveAuthUid = authUid || regData.authUid || existingEnr?.authUid || '';

    const certIds = Array.from(
      new Set([...(existingEnr?.enrolledCertificationIds || regData.enrolledCertificationIds || []), certificationId])
    );

    const enrDoc = {
      userId,
      authUid: effectiveAuthUid,
      accountStatus: regData.accountStatus || existingEnr?.accountStatus || 'active',
      personalDetails,
      enrolledCertificationIds: certIds,
      totalCertificationsEnrolled: certIds.length,
      enrolledAt: existingEnr?.enrolledAt || nowIso,
      updatedAt: nowIso,
    };
    tx.set(enrRef, enrDoc, { merge: true });

    if (regSnap.exists) {
      tx.update(regRef, {
        isEnrolled: true,
        enrolledCertificationIds: certIds,
        updatedAt: nowIso,
      });
    }

    if (!certSnap.exists) {
      const certDoc = {
        certificationId,
        courseId: certificationId,
        certificationSlug: course.slug || certificationId,
        certificationTitle: course.title || certificationId,
        userId,
        authUid: effectiveAuthUid,
        accessType,
        status: 'active',
        subscription: null,
        progress: {
          enrolledTestsCount: 0,
          completedRequiredTestsCount: 0,
          totalRequiredTestsCount: Number(course.requiredTestsCount || 0),
          completionPercentage: 0,
          averageScore: 0,
          bestScore: 0,
        },
        enrolledAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(certRef, certDoc);
      return { enrolledUser: enrDoc, certification: certDoc };
    }

    const existingCert = certSnap.data();
    const nextAccess = existingCert.accessType === 'paid' || accessType === 'paid' ? 'paid' : 'free';
    if (nextAccess !== existingCert.accessType) {
      tx.update(certRef, { accessType: nextAccess, updatedAt: nowIso });
    }
    return {
      enrolledUser: enrDoc,
      certification: { ...existingCert, accessType: nextAccess },
    };
  });
}
