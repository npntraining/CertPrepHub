import { z } from 'zod';
import { AppError, enforceRateLimit, requireActiveAccount, requireAuth } from '../middleware/authGuard.js';
import { hasActiveCourseSubscription } from '../subscriptions/subscriptionService.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import {
  certAttemptsColRef,
  certResultRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  certificationRef,
  ensureEnrolledUserAndCert,
  resolveUserIdForAuthUid,
} from '../utils/firestorePaths.js';

const enrollSchema = z.object({
  testId: z.string().min(2),
  acceptedInstructions: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the examination instructions before enrolling.' }),
  }),
});

export async function enrollInTestHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  await enforceRateLimit(db, `enroll_${user.uid}`, { limit: 30, windowMs: 60000 });

  const parsed = enrollSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid enrollment request.');
  }

  const account = await requireActiveAccount(db, user.uid);
  if (!account.profileCompleted) {
    throw new AppError(
      'failed-precondition',
      'Please complete your student registration before enrolling in a test.'
    );
  }
  const userId = account.userId;

  const { testId } = parsed.data;
  const testSnap = await db.collection('tests').doc(testId).get();
  if (!testSnap.exists) {
    throw new AppError('not-found', 'Test not found.');
  }
  const test = testSnap.data();
  if (test.status !== 'published') {
    throw new AppError('failed-precondition', 'This test is not currently published for enrollment.');
  }

  if (test.isFree !== true) {
    const { active } = await hasActiveCourseSubscription(db, userId, test.courseId);
    if (!active) {
      throw new AppError(
        'failed-precondition',
        'An active 6-month or 1-year subscription for this course is required before enrolling.'
      );
    }
  }

  const courseSnap = await db.collection('courses').doc(test.courseId).get();
  const course = courseSnap.exists
    ? courseSnap.data()
    : { id: test.courseId, slug: test.courseId, title: test.courseId };

  const nowIso = new Date().toISOString();
  await ensureEnrolledUserAndCert(db, {
    userId,
    authUid: user.uid,
    course,
    accessType: test.isFree === true ? 'free' : 'paid',
    nowIso,
  });

  const enrollmentKey = `${userId}_${testId}`;
  const enrollmentRef = certTestEnrollmentRef(db, userId, test.courseId, testId);

  const enrollment = await db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(enrollmentRef);
    if (existingSnap.exists) {
      throw new AppError('already-exists', 'You are already enrolled in this test.');
    }

    const record = {
      id: test.id,
      enrollmentKey,
      userId,
      authUid: user.uid,
      certificationId: test.courseId,
      courseId: test.courseId,
      testId: test.id,
      testTitle: test.title,
      testType: test.type,
      status: 'enrolled',
      enrolledAt: nowIso,
      instructionsAcceptedAt: nowIso,
      attemptCount: 0,
      latestAttemptId: null,
      bestScore: null,
      completed: false,
      isCompleted: false,
      completedAt: null,
      updatedAt: nowIso,
    };
    tx.set(enrollmentRef, record);
    return record;
  });

  const allEnrollSnap = await certTestEnrollmentsColRef(db, userId, test.courseId).get();
  const certRef = certificationRef(db, userId, test.courseId);
  const certSnap = await certRef.get();
  if (certSnap.exists) {
    const prevProgress = certSnap.data().progress || {};
    await certRef.update({
      progress: {
        ...prevProgress,
        enrolledTestsCount: allEnrollSnap.size,
      },
      updatedAt: nowIso,
    });
  }

  await recordAuditLog(db, {
    actorId: userId,
    actorEmail: account.email || user.email,
    action: 'TEST_ENROLLED',
    targetType: 'testEnrollments',
    targetId: enrollmentKey,
    metadata: { testId, courseId: test.courseId },
  });

  return { enrollment };
}

export async function getEnrollmentStatusHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const testId = rawData?.testId;
  if (!testId || typeof testId !== 'string') {
    throw new AppError('invalid-argument', 'testId is required.');
  }

  const userId = await resolveUserIdForAuthUid(db, user.uid);
  const testSnap = await db.collection('tests').doc(testId).get();
  const test = testSnap.exists ? testSnap.data() : null;

  let subscription = null;
  let hasActiveSubscription = Boolean(test?.isFree === true);
  if (test?.courseId && userId) {
    const subCheck = await hasActiveCourseSubscription(db, userId, test.courseId);
    subscription = subCheck.subscription;
    if (test.isFree !== true) {
      hasActiveSubscription = subCheck.active;
    }
  }

  let enrollment = null;
  let activeAttempt = null;
  let latestResult = null;

  if (userId && test?.courseId) {
    const enrollmentSnap = await certTestEnrollmentRef(db, userId, test.courseId, testId).get();
    enrollment = enrollmentSnap.exists ? enrollmentSnap.data() : null;

    if (enrollment) {
      const attemptsSnap = await certAttemptsColRef(db, userId, test.courseId)
        .where('testId', '==', testId)
        .where('status', '==', 'in_progress')
        .limit(1)
        .get();

      if (!attemptsSnap.empty) {
        activeAttempt = attemptsSnap.docs[0].data();
      }

      if (enrollment.latestAttemptId) {
        const resSnap = await certResultRef(
          db,
          userId,
          test.courseId,
          enrollment.latestAttemptId
        ).get();
        if (resSnap.exists) {
          latestResult = resSnap.data();
        }
      }
    }
  }

  return { enrollment, activeAttempt, latestResult, subscription, hasActiveSubscription };
}
