import { collection, doc, getDoc, runTransaction } from 'firebase/firestore';

export const USER_ID_PREFIX = 'User';
export const USER_ID_PAD = 3;

const authUidToUserIdCache = new Map();

export function formatSequentialUserId(num) {
  const n = Math.max(1, Number(num) || 1);
  return `${USER_ID_PREFIX}${String(n).padStart(USER_ID_PAD, '0')}`;
}

export function isSequentialUserId(value) {
  return typeof value === 'string' && /^User\d+$/.test(value.trim());
}

export function cacheUserIdMapping(authUid, userId) {
  if (authUid && isSequentialUserId(userId)) {
    authUidToUserIdCache.set(authUid, userId);
  }
}

export function clearUserIdCache() {
  authUidToUserIdCache.clear();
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
  return doc(db, 'counters', 'users');
}

export function authUidIndexRef(db, authUid) {
  return doc(db, 'authUidIndex', authUid);
}

export function attemptIndexRef(db, attemptId) {
  return doc(db, 'attemptIndex', attemptId);
}

export function paymentIndexRef(db, orderId) {
  return doc(db, 'paymentIndex', orderId);
}

export function registeredUserRef(db, userId) {
  return doc(db, 'registeredUsers', userId);
}

export function enrolledUserRef(db, userId) {
  return doc(db, 'enrolledUsers', userId);
}

export function certificationsColRef(db, userId) {
  return collection(db, 'enrolledUsers', userId, 'certifications');
}

export function certificationRef(db, userId, certificationId) {
  return doc(db, 'enrolledUsers', userId, 'certifications', certificationId);
}

export function certPaymentsColRef(db, userId, certificationId) {
  return collection(db, 'enrolledUsers', userId, 'certifications', certificationId, 'payments');
}

export function certPaymentRef(db, userId, certificationId, orderId) {
  return doc(db, 'enrolledUsers', userId, 'certifications', certificationId, 'payments', orderId);
}

export function certTestEnrollmentsColRef(db, userId, certificationId) {
  return collection(
    db,
    'enrolledUsers',
    userId,
    'certifications',
    certificationId,
    'testEnrollments'
  );
}

export function certTestEnrollmentRef(db, userId, certificationId, testId) {
  return doc(
    db,
    'enrolledUsers',
    userId,
    'certifications',
    certificationId,
    'testEnrollments',
    testId
  );
}

export function certAttemptsColRef(db, userId, certificationId) {
  return collection(db, 'enrolledUsers', userId, 'certifications', certificationId, 'attempts');
}

export function certAttemptRef(db, userId, certificationId, attemptId) {
  return doc(
    db,
    'enrolledUsers',
    userId,
    'certifications',
    certificationId,
    'attempts',
    attemptId
  );
}

export function certAttemptResponsesColRef(db, userId, certificationId, attemptId) {
  return collection(
    db,
    'enrolledUsers',
    userId,
    'certifications',
    certificationId,
    'attempts',
    attemptId,
    'responses'
  );
}

export function certAttemptResponseRef(db, userId, certificationId, attemptId, questionId) {
  return doc(
    db,
    'enrolledUsers',
    userId,
    'certifications',
    certificationId,
    'attempts',
    attemptId,
    'responses',
    questionId
  );
}

export function certResultsColRef(db, userId, certificationId) {
  return collection(db, 'enrolledUsers', userId, 'certifications', certificationId, 'results');
}

export function certResultRef(db, userId, certificationId, attemptId) {
  return doc(db, 'enrolledUsers', userId, 'certifications', certificationId, 'results', attemptId);
}

export function userBookmarksColRef(db, userId) {
  return collection(db, 'enrolledUsers', userId, 'bookmarks');
}

export function userBookmarkRef(db, userId, questionId) {
  return doc(db, 'enrolledUsers', userId, 'bookmarks', questionId);
}

export async function resolveUserIdFromAuthUid(db, idOrAuthUid) {
  if (!db || !idOrAuthUid) return null;
  if (isSequentialUserId(idOrAuthUid)) return idOrAuthUid;
  if (authUidToUserIdCache.has(idOrAuthUid)) {
    return authUidToUserIdCache.get(idOrAuthUid);
  }
  const idxSnap = await getDoc(authUidIndexRef(db, idOrAuthUid));
  if (!idxSnap.exists()) return null;
  const userId = idxSnap.data()?.userId || null;
  if (userId) cacheUserIdMapping(idOrAuthUid, userId);
  return userId;
}

export async function resolveAttemptLocation(db, attemptId) {
  if (!db || !attemptId) return null;
  const idxSnap = await getDoc(attemptIndexRef(db, attemptId));
  return idxSnap.exists() ? idxSnap.data() : null;
}

export async function resolvePaymentLocation(db, orderId) {
  if (!db || !orderId) return null;
  const idxSnap = await getDoc(paymentIndexRef(db, orderId));
  return idxSnap.exists() ? idxSnap.data() : null;
}

export async function allocateUserIdAndRegisterTx(db, firebaseUser, extraInit = {}) {
  const authUid = firebaseUser.uid;
  const nowIso = new Date().toISOString();
  const fallbackName =
    typeof extraInit?.fullName === 'string' ? extraInit.fullName.trim().slice(0, 120) : '';

  const regDoc = await runTransaction(db, async (tx) => {
    const idxRef = authUidIndexRef(db, authUid);
    const idxSnap = await tx.get(idxRef);

    if (!idxSnap.exists()) {
      const counterRef = usersCounterRef(db);
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().nextNumber || 1) : 1;
      const userId = formatSequentialUserId(nextNum);

      const personalDetails = buildPersonalDetails({
        fullName: firebaseUser.displayName || fallbackName || '',
        email: firebaseUser.email || '',
        photoURL: firebaseUser.photoURL || '',
      });

      const initialDoc = {
        userId,
        authUid,
        role: 'student',
        accountStatus: 'active',
        profileCompleted: false,
        isEnrolled: false,
        enrolledCertificationIds: [],
        personalDetails,
        acceptedTermsAt: null,
        createdAt: nowIso,
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      };

      tx.set(counterRef, {
        nextNumber: nextNum + 1,
        prefix: USER_ID_PREFIX,
        padLength: USER_ID_PAD,
        updatedAt: nowIso,
      });
      tx.set(idxRef, {
        authUid,
        userId,
        createdAt: nowIso,
      });
      tx.set(registeredUserRef(db, userId), initialDoc);
      return initialDoc;
    }

    const userId = idxSnap.data().userId;
    const regRef = registeredUserRef(db, userId);
    const regSnap = await tx.get(regRef);

    if (!regSnap.exists()) {
      const personalDetails = buildPersonalDetails({
        fullName: firebaseUser.displayName || fallbackName || '',
        email: firebaseUser.email || '',
        photoURL: firebaseUser.photoURL || '',
      });
      const recreated = {
        userId,
        authUid,
        role: 'student',
        accountStatus: 'active',
        profileCompleted: false,
        isEnrolled: false,
        enrolledCertificationIds: [],
        personalDetails,
        acceptedTermsAt: null,
        createdAt: nowIso,
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(regRef, recreated);
      return recreated;
    }

    const existing = regSnap.data();
    const existingPd = existing.personalDetails || {};
    const mergedPd = buildPersonalDetails(
      {
        fullName: existingPd.fullName || firebaseUser.displayName || fallbackName || '',
        email: existingPd.email || firebaseUser.email || '',
        photoURL: firebaseUser.photoURL || existingPd.photoURL || '',
      },
      existingPd
    );

    const updates = {
      lastLoginAt: nowIso,
      updatedAt: nowIso,
      personalDetails: mergedPd,
    };
    tx.update(regRef, updates);
    return { ...existing, ...updates };
  });

  cacheUserIdMapping(authUid, regDoc.userId);
  return regDoc;
}

export async function ensureSparkEnrolledUserAndCert(
  db,
  { userId, authUid, course, accessType = 'free', nowIso = new Date().toISOString() }
) {
  const certificationId = course?.id;
  if (!userId || !certificationId) {
    throw new Error('userId and certificationId are required to enroll.');
  }

  return runTransaction(db, async (tx) => {
    const regRef = registeredUserRef(db, userId);
    const enrRef = enrolledUserRef(db, userId);
    const certRef = certificationRef(db, userId, certificationId);

    const [regSnap, enrSnap, certSnap] = await Promise.all([
      tx.get(regRef),
      tx.get(enrRef),
      tx.get(certRef),
    ]);

    const regData = regSnap.exists() ? regSnap.data() : {};
    const existingEnr = enrSnap.exists() ? enrSnap.data() : null;
    const personalDetails = buildPersonalDetails(
      regData.personalDetails || existingEnr?.personalDetails || {}
    );
    const effectiveAuthUid = authUid || regData.authUid || existingEnr?.authUid || '';

    const certIds = Array.from(
      new Set([
        ...(existingEnr?.enrolledCertificationIds || regData.enrolledCertificationIds || []),
        certificationId,
      ])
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

    if (regSnap.exists()) {
      tx.update(regRef, {
        isEnrolled: true,
        enrolledCertificationIds: certIds,
        updatedAt: nowIso,
      });
    }

    if (!certSnap.exists()) {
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
    const nextAccess =
      existingCert.accessType === 'paid' || accessType === 'paid' ? 'paid' : 'free';
    if (nextAccess !== existingCert.accessType) {
      tx.update(certRef, { accessType: nextAccess, updatedAt: nowIso });
    }
    return {
      enrolledUser: enrDoc,
      certification: { ...existingCert, accessType: nextAccess },
    };
  });
}
