import { z } from 'zod';
import { AppError, enforceRateLimit, requireActiveAccount, requireAuth } from '../middleware/authGuard.js';
import { hasActiveCourseSubscription } from '../subscriptions/subscriptionService.js';
import { seededShuffle } from '../utils/shuffle.js';
import { evaluateQuestionResponse } from '../scoring/scoringEngine.js';
import {
  attemptIndexRef,
  certAttemptIntegrityEventsColRef,
  certAttemptRef,
  certAttemptResponsesColRef,
  certAttemptsColRef,
  certTestEnrollmentRef,
  resolveAttemptLocation,
} from '../utils/firestorePaths.js';

const startAttemptSchema = z.object({
  testId: z.string().min(2),
  acceptedStartConfirmation: z.literal(true, {
    errorMap: () => ({ message: 'Start confirmation is required.' }),
  }),
});

const saveAnswersSchema = z.object({
  attemptId: z.string().min(2),
  responses: z
    .array(
      z.object({
        questionId: z.string().min(1),
        answer: z.any().nullable(),
        markedForReview: z.boolean().optional(),
      })
    )
    .max(200),
  finalizeQuestionId: z.string().min(1).nullable().optional(),
});

const markReviewSchema = z.object({
  attemptId: z.string().min(2),
  questionId: z.string().min(1),
  markedForReview: z.boolean(),
});

export function isAttemptExpired(attempt, nowMs = Date.now()) {
  if (!attempt?.isTimed || !attempt?.expiresAt) return false;
  const expiryMs = new Date(attempt.expiresAt).getTime();
  return nowMs > expiryMs;
}

export async function startTestAttemptHandler(db, authContext, rawData, { finalizeAttemptFn } = {}) {
  const user = requireAuth(authContext);
  await enforceRateLimit(db, `start_${user.uid}`, { limit: 20, windowMs: 60000 });

  const parsed = startAttemptSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid start attempt payload.');
  }

  const account = await requireActiveAccount(db, user.uid);
  if (!account.profileCompleted) {
    throw new AppError('failed-precondition', 'Complete your student profile before starting a test.');
  }
  const userId = account.userId;

  const { testId } = parsed.data;
  const testRef = db.collection('tests').doc(testId);
  const testSnap = await testRef.get();
  if (!testSnap.exists) throw new AppError('not-found', 'Test not found.');
  const test = testSnap.data();

  if (test.status !== 'published') {
    throw new AppError('failed-precondition', 'This test is not published.');
  }
  if (test.isFree !== true) {
    const { active } = await hasActiveCourseSubscription(db, userId, test.courseId);
    if (!active) {
      throw new AppError(
        'permission-denied',
        'An active course subscription is required to start this test.'
      );
    }
  }

  const enrollmentId = `${userId}_${testId}`;
  const enrollmentRef = certTestEnrollmentRef(db, userId, test.courseId, testId);
  const enrollmentSnap = await enrollmentRef.get();
  if (!enrollmentSnap.exists) {
    throw new AppError('permission-denied', 'Enrollment is required before starting this test.');
  }
  const enrollment = enrollmentSnap.data();
  if (enrollment.status !== 'enrolled') {
    throw new AppError('permission-denied', `Your enrollment status is "${enrollment.status}".`);
  }

  // Check if an in_progress attempt already exists
  const activeSnap = await certAttemptsColRef(db, userId, test.courseId)
    .where('testId', '==', testId)
    .where('status', '==', 'in_progress')
    .limit(1)
    .get();

  if (!activeSnap.empty) {
    const existingAttempt = activeSnap.docs[0].data();
    if (isAttemptExpired(existingAttempt) && finalizeAttemptFn) {
      await finalizeAttemptFn(db, existingAttempt.id, { expiredAutoSubmit: true });
    } else if (existingAttempt.allowResume !== false) {
      return { attempt: existingAttempt, resumed: true, serverTime: new Date().toISOString() };
    } else {
      throw new AppError('failed-precondition', 'An active attempt already exists.');
    }
  }

  const freshEnrollment = (await enrollmentRef.get()).data();
  if (
    test.maxAttempts !== null &&
    test.maxAttempts !== undefined &&
    (freshEnrollment.attemptCount || 0) >= test.maxAttempts
  ) {
    throw new AppError('failed-precondition', 'Maximum permitted attempts reached for this test.');
  }

  const versionId = test.activeVersionId;
  const versionSnap = await db.collection('testVersions').doc(versionId).get();
  if (!versionSnap.exists) {
    throw new AppError('failed-precondition', 'Published test version metadata is missing.');
  }
  const versionData = versionSnap.data();

  const questionsSnap = await db
    .collection('testVersions')
    .doc(versionId)
    .collection('questions')
    .get();
  const questions = questionsSnap.docs
    .map((d) => d.data())
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));

  if (!questions.length) {
    throw new AppError('failed-precondition', 'No questions found in this test version.');
  }

  const attemptRef = certAttemptsColRef(db, userId, test.courseId).doc();
  const attemptId = attemptRef.id;
  const seed = `${attemptId}_${userId}_${versionId}`;

  const orderedQuestions = test.shuffleQuestions
    ? seededShuffle(questions, `${seed}_q`)
    : questions;
  const questionOrder = orderedQuestions.map((q) => q.id);

  const optionOrders = {};
  for (const q of orderedQuestions) {
    const rawOpts =
      Array.isArray(q.options) && q.options.length
        ? q.options
        : Array.isArray(q.wordBank)
        ? q.wordBank.map((w) => (typeof w === 'string' ? { id: w, text: w } : w))
        : null;
    if (rawOpts && rawOpts.length > 0) {
      const shuffledOpts = test.shuffleOptions
        ? seededShuffle(rawOpts, `${seed}_opt_${q.id}`)
        : rawOpts;
      optionOrders[q.id] = shuffledOpts.map((o) => o.id);
    }
  }

  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const durationMinutes = Number(test.durationMinutes || 0);
  const expiresAt = test.isTimed
    ? new Date(nowMs + durationMinutes * 60 * 1000).toISOString()
    : null;

  const attemptRecord = {
    id: attemptId,
    userId,
    authUid: user.uid,
    enrollmentId,
    certificationId: test.courseId,
    courseId: test.courseId,
    testId: test.id,
    testTitle: test.title,
    testType: test.type,
    versionId,
    contentVersion: versionData.contentVersion || test.contentVersion || 1,
    attemptNumber: (freshEnrollment.attemptCount || 0) + 1,
    status: 'in_progress',
    isTimed: Boolean(test.isTimed),
    durationMinutes,
    passingPercentage: test.passingPercentage,
    allowResume: test.allowResume !== false,
    allowReview: test.allowReview !== false,
    feedbackMode: test.feedbackMode || 'afterSubmission',
    lockAnswerOnInstantFeedback: test.lockAnswerOnInstantFeedback !== false,
    isInstantFeedback: test.type === 'practice' && test.feedbackMode === 'instant',
    negativeMarkingEnabled: Boolean(test.negativeMarkingEnabled),
    questionCount: orderedQuestions.length,
    maxMarks: versionData.maxMarks || test.maxMarks,
    questionOrder,
    optionOrders,
    startedAt,
    expiresAt,
    submittedAt: null,
    timeTakenSeconds: null,
    integrityEventsCount: 0,
    updatedAt: startedAt,
  };

  await Promise.all([
    attemptRef.set(attemptRecord),
    attemptIndexRef(db, attemptId).set({
      attemptId,
      userId,
      authUid: user.uid,
      certificationId: test.courseId,
      testId: test.id,
      createdAt: startedAt,
    }),
  ]);

  return { attempt: attemptRecord, resumed: false, serverTime: startedAt };
}

export async function resumeTestAttemptHandler(db, authContext, rawData, { finalizeAttemptFn } = {}) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);

  const attemptId = rawData?.attemptId;
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Attempt not found.');
  if (loc.authUid !== user.uid && loc.userId !== account.userId) {
    throw new AppError('permission-denied', 'You do not own this examination attempt.');
  }

  const attemptSnap = await certAttemptRef(db, loc.userId, loc.certificationId, attemptId).get();
  if (!attemptSnap.exists) throw new AppError('not-found', 'Attempt not found.');
  const attempt = attemptSnap.data();

  if (attempt.status === 'in_progress' && isAttemptExpired(attempt)) {
    if (finalizeAttemptFn) {
      const finalized = await finalizeAttemptFn(db, attemptId, { expiredAutoSubmit: true });
      return { attempt: { ...attempt, status: 'submitted' }, expired: true, result: finalized };
    }
  }

  return { attempt, expired: false, serverTime: new Date().toISOString() };
}

export async function getAttemptQuestionsHandler(db, authContext, rawData, { finalizeAttemptFn } = {}) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);

  const attemptId = rawData?.attemptId;
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Attempt not found.');
  if (loc.authUid !== user.uid && loc.userId !== account.userId) {
    throw new AppError('permission-denied', 'You are not authorized to access this attempt.');
  }

  const attemptSnap = await certAttemptRef(db, loc.userId, loc.certificationId, attemptId).get();
  if (!attemptSnap.exists) throw new AppError('not-found', 'Attempt not found.');
  const attempt = attemptSnap.data();

  const enrollmentSnap = await certTestEnrollmentRef(
    db,
    loc.userId,
    loc.certificationId,
    attempt.testId
  ).get();
  if (!enrollmentSnap.exists || enrollmentSnap.data().status !== 'enrolled') {
    throw new AppError('permission-denied', 'Valid active enrollment is required.');
  }

  const testSnap = await db.collection('tests').doc(attempt.testId).get();
  if (testSnap.exists && testSnap.data().isFree !== true) {
    const { active } = await hasActiveCourseSubscription(db, loc.userId, attempt.courseId);
    if (!active) {
      throw new AppError('permission-denied', 'Your course subscription is inactive or expired.');
    }
  }

  if (attempt.status !== 'in_progress') {
    throw new AppError('failed-precondition', 'This examination attempt has already been submitted.');
  }

  if (isAttemptExpired(attempt)) {
    if (finalizeAttemptFn) {
      await finalizeAttemptFn(db, attemptId, { expiredAutoSubmit: true });
    }
    throw new AppError('deadline-exceeded', 'Examination time has expired.');
  }

  const [questionsSnap, responsesSnap] = await Promise.all([
    db.collection('testVersions').doc(attempt.versionId).collection('questions').get(),
    certAttemptResponsesColRef(db, loc.userId, loc.certificationId, attemptId).get(),
  ]);

  const questionsMap = new Map();
  for (const d of questionsSnap.docs) {
    const q = d.data();
    const { correctAnswers: _ca, explanation: _ex, ...safeQ } = q;
    questionsMap.set(q.id, safeQ);
  }

  const orderedQuestions = (attempt.questionOrder || [])
    .map((qId) => {
      const q = questionsMap.get(qId);
      if (!q) return null;
      const optOrder = attempt.optionOrders?.[qId];
      const baseOpts =
        Array.isArray(q.options) && q.options.length
          ? q.options
          : Array.isArray(q.wordBank)
          ? q.wordBank.map((w) => (typeof w === 'string' ? { id: w, text: w } : w))
          : null;
      if (optOrder && baseOpts) {
        const optMap = new Map(baseOpts.map((o) => [o.id, o]));
        return {
          ...q,
          options: optOrder.map((oid) => optMap.get(oid)).filter(Boolean),
        };
      }
      return baseOpts && !q.options ? { ...q, options: baseOpts } : q;
    })
    .filter(Boolean);

  const savedResponses = {};
  for (const d of responsesSnap.docs) {
    savedResponses[d.id] = d.data();
  }

  return {
    attempt: {
      id: attempt.id,
      testId: attempt.testId,
      testTitle: attempt.testTitle,
      testType: attempt.testType,
      status: attempt.status,
      isTimed: attempt.isTimed,
      durationMinutes: attempt.durationMinutes,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      feedbackMode: attempt.feedbackMode,
      lockAnswerOnInstantFeedback: attempt.lockAnswerOnInstantFeedback,
      isInstantFeedback: attempt.isInstantFeedback,
      negativeMarkingEnabled: attempt.negativeMarkingEnabled,
      questionCount: attempt.questionCount,
      maxMarks: attempt.maxMarks,
      passingPercentage: attempt.passingPercentage,
    },
    questions: orderedQuestions,
    responses: savedResponses,
    serverTime: new Date().toISOString(),
  };
}

export async function saveAttemptAnswersHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  await enforceRateLimit(db, `save_${user.uid}`, { limit: 120, windowMs: 60000 });
  const account = await requireActiveAccount(db, user.uid);

  const parsed = saveAnswersSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid response payload.');
  }

  const { attemptId, responses, finalizeQuestionId } = parsed.data;
  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Attempt not found.');
  if (loc.authUid !== user.uid && loc.userId !== account.userId) {
    throw new AppError('permission-denied', 'You do not own this attempt.');
  }

  const attemptRef = certAttemptRef(db, loc.userId, loc.certificationId, attemptId);
  const attemptSnap = await attemptRef.get();
  if (!attemptSnap.exists) throw new AppError('not-found', 'Attempt not found.');
  const attempt = attemptSnap.data();

  if (attempt.status !== 'in_progress') {
    throw new AppError('failed-precondition', 'Attempt is already submitted; answers are locked.');
  }

  if (isAttemptExpired(attempt)) {
    throw new AppError('deadline-exceeded', 'Examination deadline has passed. New answers are rejected.');
  }

  const validQuestionSet = new Set(attempt.questionOrder || []);
  const nowIso = new Date().toISOString();
  const responsesCol = certAttemptResponsesColRef(db, loc.userId, loc.certificationId, attemptId);

  for (const item of responses) {
    if (!validQuestionSet.has(item.questionId)) {
      throw new AppError('invalid-argument', `Question "${item.questionId}" is not part of this attempt.`);
    }
    const respRef = responsesCol.doc(item.questionId);
    const existingSnap = await respRef.get();
    const existing = existingSnap.exists ? existingSnap.data() : null;

    if (existing?.locked) {
      if (finalizeQuestionId === item.questionId) {
        continue;
      }
      throw new AppError('failed-precondition', `Question "${item.questionId}" is locked after feedback reveal.`);
    }

    await respRef.set(
      {
        questionId: item.questionId,
        answer: item.answer ?? null,
        markedForReview:
          item.markedForReview !== undefined
            ? Boolean(item.markedForReview)
            : Boolean(existing?.markedForReview),
        locked: Boolean(existing?.locked),
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  let instantFeedback = null;
  if (finalizeQuestionId) {
    if (!(attempt.testType === 'practice' && attempt.feedbackMode === 'instant')) {
      throw new AppError('permission-denied', 'Instant feedback is not enabled for this examination.');
    }
    if (!validQuestionSet.has(finalizeQuestionId)) {
      throw new AppError('invalid-argument', 'Invalid finalizeQuestionId.');
    }

    const respRef = responsesCol.doc(finalizeQuestionId);
    const respSnap = await respRef.get();
    const respData = respSnap.exists ? respSnap.data() : { answer: null };

    const keySnap = await db
      .collection('privateAnswerKeys')
      .doc(attempt.versionId)
      .collection('answers')
      .doc(finalizeQuestionId)
      .get();

    if (!keySnap.exists) {
      throw new AppError('not-found', 'Answer key not found for this question.');
    }
    const answerKey = keySnap.data();
    const evaluation = evaluateQuestionResponse({
      answerKey,
      responsePayload: respData,
      negativeMarkingEnabled: attempt.negativeMarkingEnabled,
    });

    const lockAfterReveal = attempt.lockAnswerOnInstantFeedback !== false;
    await respRef.set(
      {
        locked: lockAfterReveal,
        feedbackRevealedAt: nowIso,
      },
      { merge: true }
    );

    instantFeedback = {
      questionId: finalizeQuestionId,
      isCorrect: evaluation.isCorrect,
      status: evaluation.status,
      correctAnswers: answerKey.correctAnswers,
      explanation: answerKey.explanation,
      locked: lockAfterReveal,
      references: answerKey.references || [],
    };
  }

  await attemptRef.update({ updatedAt: nowIso });
  return {
    savedCount: responses.length,
    serverTime: nowIso,
    instantFeedback,
  };
}

export async function markQuestionForReviewHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);

  const parsed = markReviewSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', 'Invalid mark-for-review payload.');
  }

  const { attemptId, questionId, markedForReview } = parsed.data;
  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Attempt not found.');
  if (loc.authUid !== user.uid && loc.userId !== account.userId) {
    throw new AppError('permission-denied', 'Unauthorized.');
  }

  const attemptRef = certAttemptRef(db, loc.userId, loc.certificationId, attemptId);
  const attemptSnap = await attemptRef.get();
  if (!attemptSnap.exists) throw new AppError('not-found', 'Attempt not found.');
  const attempt = attemptSnap.data();

  if (attempt.status !== 'in_progress' || isAttemptExpired(attempt)) {
    throw new AppError('failed-precondition', 'Cannot modify an inactive or expired attempt.');
  }

  const nowIso = new Date().toISOString();
  await certAttemptResponsesColRef(db, loc.userId, loc.certificationId, attemptId)
    .doc(questionId)
    .set(
      {
        questionId,
        markedForReview,
        updatedAt: nowIso,
      },
      { merge: true }
    );

  return { ok: true, serverTime: nowIso };
}

export async function logExamIntegrityEventHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const attemptId = rawData?.attemptId;
  const eventType = String(rawData?.eventType || 'visibility_change').slice(0, 64);
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc || loc.authUid !== user.uid) {
    throw new AppError('permission-denied', 'Unauthorized.');
  }

  const attemptRef = certAttemptRef(db, loc.userId, loc.certificationId, attemptId);
  const snap = await attemptRef.get();
  if (!snap.exists || snap.data().authUid !== user.uid) {
    throw new AppError('permission-denied', 'Unauthorized.');
  }
  if (snap.data().status !== 'in_progress') {
    return { logged: false };
  }

  await certAttemptIntegrityEventsColRef(db, loc.userId, loc.certificationId, attemptId).add({
    eventType,
    detail: String(rawData?.detail || '').slice(0, 200),
    timestamp: new Date().toISOString(),
  });
  await attemptRef.update({
    integrityEventsCount: (snap.data().integrityEventsCount || 0) + 1,
  });
  return { logged: true };
}
