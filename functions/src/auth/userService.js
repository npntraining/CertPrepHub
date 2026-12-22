import { z } from 'zod';
import { AppError, requireAuth } from '../middleware/authGuard.js';
import {
  USER_ID_PAD,
  USER_ID_PREFIX,
  authUidIndexRef,
  buildPersonalDetails,
  enrolledUserRef,
  flattenProfileRecord,
  formatSequentialUserId,
  registeredUserRef,
  usersCounterRef,
} from '../utils/firestorePaths.js';

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  mobile: z.string().trim().max(24).optional().or(z.literal('')),
  organization: z.string().trim().max(160).optional().or(z.literal('')),
  educationQualification: z.string().trim().max(120).optional().or(z.literal('')),
  experience: z.string().trim().max(120).optional().or(z.literal('')),
  acceptedTerms: z.boolean().optional(),
});

export async function initializeUserProfileHandler(db, authContext, rawData = {}) {
  const user = requireAuth(authContext);
  const nowIso = new Date().toISOString();
  const fallbackName =
    typeof rawData?.fullName === 'string' ? rawData.fullName.trim().slice(0, 120) : '';

  const regDoc = await db.runTransaction(async (tx) => {
    const idxRef = authUidIndexRef(db, user.uid);
    const idxSnap = await tx.get(idxRef);

    if (!idxSnap.exists) {
      const counterRef = usersCounterRef(db);
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists ? Number(counterSnap.data().nextNumber || 1) : 1;
      const userId = formatSequentialUserId(nextNum);

      const personalDetails = buildPersonalDetails({
        fullName: user.displayName || fallbackName || '',
        email: user.email,
        photoURL: user.photoURL || '',
      });

      const initialProfile = {
        userId,
        authUid: user.uid,
        role: user.admin ? 'admin' : 'student',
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
        authUid: user.uid,
        userId,
        createdAt: nowIso,
      });
      tx.set(registeredUserRef(db, userId), initialProfile);
      return initialProfile;
    }

    const userId = idxSnap.data().userId;
    const regRef = registeredUserRef(db, userId);
    const regSnap = await tx.get(regRef);

    if (!regSnap.exists) {
      const personalDetails = buildPersonalDetails({
        fullName: user.displayName || fallbackName || '',
        email: user.email,
        photoURL: user.photoURL || '',
      });
      const recreated = {
        userId,
        authUid: user.uid,
        role: user.admin ? 'admin' : 'student',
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
        fullName: existingPd.fullName || user.displayName || fallbackName || '',
        email: existingPd.email || user.email,
        photoURL: user.photoURL || existingPd.photoURL || '',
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

  return { profile: flattenProfileRecord(regDoc) };
}

export async function updateStudentProfileHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const parsed = profileUpdateSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid profile data.');
  }

  let regInit = await initializeUserProfileHandler(db, authContext, {
    fullName: parsed.data.fullName,
  });
  const userId = regInit.profile.userId;
  const regRef = registeredUserRef(db, userId);
  const existing = (await regRef.get()).data();

  if (existing.accountStatus !== 'active') {
    throw new AppError('permission-denied', 'Account is suspended.');
  }

  const data = parsed.data;
  const hasTerms = Boolean(existing.acceptedTermsAt || data.acceptedTerms);
  if (!existing.profileCompleted && !data.acceptedTerms) {
    throw new AppError(
      'invalid-argument',
      'You must accept the Terms & Conditions and Privacy Policy to complete registration.'
    );
  }

  const nowIso = new Date().toISOString();
  const updatedPd = buildPersonalDetails(
    {
      fullName: data.fullName,
      email: existing.personalDetails?.email || user.email || '',
      photoURL: existing.personalDetails?.photoURL || user.photoURL || '',
      mobile: data.mobile || '',
      organization: data.organization || '',
      educationQualification: data.educationQualification || '',
      experience: data.experience || '',
    },
    existing.personalDetails
  );

  const updates = {
    personalDetails: updatedPd,
    profileCompleted: hasTerms,
    acceptedTermsAt: existing.acceptedTermsAt || (data.acceptedTerms ? nowIso : null),
    updatedAt: nowIso,
  };

  await regRef.update(updates);

  const enrRef = enrolledUserRef(db, userId);
  const enrSnap = await enrRef.get();
  if (enrSnap.exists) {
    await enrRef.update({
      personalDetails: updatedPd,
      updatedAt: nowIso,
    });
  }

  return { profile: flattenProfileRecord({ ...existing, ...updates }) };
}
