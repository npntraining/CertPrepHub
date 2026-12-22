import { AppError, requireActiveAccount, requireAuth } from '../middleware/authGuard.js';
import { scoreAttempt } from '../scoring/scoringEngine.js';
import {
  certAttemptRef,
  certAttemptResponsesColRef,
  certResultDetailRef,
  certResultRef,
  certResultsColRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  certificationRef,
  resolveAttemptLocation,
  userBookmarkRef,
  userBookmarksColRef,
} from '../utils/firestorePaths.js';

/**
 * Authoritative server-side submission and finalization.
 * Idempotent: duplicate submissions return the existing finalized result without double-counting.
 */
export async function finalizeAttemptCore(
  db,
  attemptId,
  { actorUid = null, actorUserId = null, expiredAutoSubmit = false } = {}
) {
  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) {
    throw new AppError('not-found', 'Examination attempt not found.');
  }

  if (actorUid && loc.authUid !== actorUid && (!actorUserId || loc.userId !== actorUserId)) {
    throw new AppError('permission-denied', 'You do not own this examination attempt.');
  }

  const { userId, certificationId } = loc;
  const attemptRef = certAttemptRef(db, userId, certificationId, attemptId);
  const attemptSnap = await attemptRef.get();
  if (!attemptSnap.exists) {
    throw new AppError('not-found', 'Examination attempt not found.');
  }
  const attempt = attemptSnap.data();

  // Idempotent return if already submitted
  if (attempt.status === 'submitted' || attempt.status === 'expired') {
    const existingResultSnap = await certResultRef(db, userId, certificationId, attemptId).get();
    if (existingResultSnap.exists) {
      return existingResultSnap.data();
    }
  }

  const [keysSnap, responsesSnap, modulesSnap] = await Promise.all([
    db.collection('privateAnswerKeys').doc(attempt.versionId).collection('answers').get(),
    certAttemptResponsesColRef(db, userId, certificationId, attemptId).get(),
    db.collection('modules').where('courseId', '==', certificationId).get(),
  ]);

  const answerKeys = keysSnap.docs.map((d) => d.data());
  const responsesByQuestionId = {};
  for (const d of responsesSnap.docs) {
    responsesByQuestionId[d.id] = d.data();
  }
  const moduleNamesById = {};
  for (const d of modulesSnap.docs) {
    moduleNamesById[d.id] = d.data().title;
  }

  const scored = scoreAttempt({
    answerKeys,
    responsesByQuestionId,
    passingPercentage: attempt.passingPercentage,
    negativeMarkingEnabled: Boolean(attempt.negativeMarkingEnabled),
    moduleNamesById,
  });

  const nowMs = Date.now();
  const startMs = new Date(attempt.startedAt).getTime();
  let effectiveEndMs = nowMs;
  if (attempt.isTimed && attempt.expiresAt) {
    const expiryMs = new Date(attempt.expiresAt).getTime();
    if (nowMs > expiryMs) effectiveEndMs = expiryMs;
  }
  const timeTakenSeconds = Math.max(0, Math.round((effectiveEndMs - startMs) / 1000));
  const submittedAt = new Date(nowMs).toISOString();
  const finalStatus = expiredAutoSubmit ? 'expired' : 'submitted';

  const resultRef = certResultRef(db, userId, certificationId, attemptId);
  const detailRef = certResultDetailRef(db, userId, certificationId, attemptId);
  const enrollmentRef = certTestEnrollmentRef(db, userId, certificationId, attempt.testId);
  const certRef = certificationRef(db, userId, certificationId);

  const resultRecord = await db.runTransaction(async (tx) => {
    const [freshAttemptSnap, freshResultSnap, enrollmentSnap] = await Promise.all([
      tx.get(attemptRef),
      tx.get(resultRef),
      tx.get(enrollmentRef),
    ]);
    const freshAttempt = freshAttemptSnap.data();

    if (
      (freshAttempt.status === 'submitted' || freshAttempt.status === 'expired') &&
      freshResultSnap.exists
    ) {
      return freshResultSnap.data();
    }

    const enrollment = enrollmentSnap.exists ? enrollmentSnap.data() : null;

    const record = {
      id: attemptId,
      attemptId,
      userId,
      authUid: attempt.authUid || loc.authUid,
      enrollmentId: attempt.enrollmentId,
      certificationId,
      courseId: certificationId,
      testId: attempt.testId,
      testTitle: attempt.testTitle,
      testType: attempt.testType,
      versionId: attempt.versionId,
      contentVersion: attempt.contentVersion,
      attemptNumber: attempt.attemptNumber,
      isInstantFeedback: Boolean(attempt.isInstantFeedback),
      countsTowardMockStats: attempt.testType === 'mock' && !attempt.isInstantFeedback,
      obtainedMarks: scored.obtainedMarks,
      maxMarks: scored.maxMarks,
      negativeMarksDeducted: scored.negativeMarksDeducted,
      percentage: scored.percentage,
      passingPercentage: scored.passingPercentage,
      passed: scored.passed,
      totalQuestions: scored.totalQuestions,
      answeredCount: scored.answeredCount,
      correctCount: scored.correctCount,
      incorrectCount: scored.incorrectCount,
      unansweredCount: scored.unansweredCount,
      accuracyPercentage: scored.accuracyPercentage,
      timeTakenSeconds,
      moduleBreakdown: scored.moduleBreakdown,
      topicBreakdown: scored.topicBreakdown,
      difficultyBreakdown: scored.difficultyBreakdown,
      strongTopics: scored.strongTopics,
      weakTopics: scored.weakTopics,
      allowReview: attempt.allowReview !== false && attempt.feedbackMode !== 'disabled',
      feedbackMode: attempt.feedbackMode || 'afterSubmission',
      submissionReason: expiredAutoSubmit ? 'timer_expired' : 'manual_submit',
      submittedAt,
    };

    tx.set(resultRef, record);

    tx.set(detailRef, {
      attemptId,
      userId,
      authUid: attempt.authUid || loc.authUid,
      questionOutcomes: scored.questionOutcomes,
      submittedAt,
    });

    tx.update(attemptRef, {
      status: finalStatus,
      submittedAt,
      timeTakenSeconds,
      updatedAt: submittedAt,
    });

    if (enrollment) {
      const prevBest = enrollment.bestScore;
      const newBest =
        prevBest === null || prevBest === undefined
          ? scored.percentage
          : Math.max(prevBest, scored.percentage);
      tx.update(enrollmentRef, {
        attemptCount: (enrollment.attemptCount || 0) + 1,
        latestAttemptId: attemptId,
        bestScore: newBest,
        completed: Boolean(enrollment.completed || scored.passed),
        isCompleted: Boolean(enrollment.isCompleted || enrollment.completed || scored.passed),
        completedAt: enrollment.completedAt || (scored.passed ? submittedAt : null),
        updatedAt: submittedAt,
      });
    }

    return record;
  });

  await recomputeUserCourseProgress(db, userId, certificationId, certRef);

  return resultRecord;
}

async function recomputeUserCourseProgress(db, userId, courseId, certRef) {
  const [testsSnap, enrollmentsSnap, resultsSnap] = await Promise.all([
    db.collection('tests').where('courseId', '==', courseId).where('status', '==', 'published').get(),
    certTestEnrollmentsColRef(db, userId, courseId).get(),
    certResultsColRef(db, userId, courseId).get(),
  ]);

  const requiredTests = testsSnap.docs
    .map((d) => d.data())
    .filter((t) => t.isRequiredForCompletion !== false);
  const completedTestIds = new Set(
    enrollmentsSnap.docs
      .map((d) => d.data())
      .filter((e) => e.completed || e.isCompleted)
      .map((e) => e.testId)
  );

  const totalRequired = requiredTests.length;
  const completedRequired = requiredTests.filter((t) => completedTestIds.has(t.id)).length;
  const completionPercentage =
    totalRequired > 0 ? Math.round((completedRequired / totalRequired) * 100) : 0;

  const certResults = resultsSnap.docs.map((d) => d.data());
  const avgScore = certResults.length
    ? Math.round(certResults.reduce((s, r) => s + Number(r.percentage || 0), 0) / certResults.length)
    : 0;
  const bestScore = certResults.length
    ? Math.max(...certResults.map((r) => Number(r.percentage || 0)))
    : 0;

  const nowIso = new Date().toISOString();
  await certRef.set(
    {
      progress: {
        enrolledTestsCount: enrollmentsSnap.size,
        totalRequiredTestsCount: totalRequired,
        completedRequiredTestsCount: completedRequired,
        completionPercentage,
        averageScore: avgScore,
        bestScore,
      },
      updatedAt: nowIso,
    },
    { merge: true }
  );
}

export async function submitTestAttemptHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);
  const attemptId = rawData?.attemptId;
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const result = await finalizeAttemptCore(db, attemptId, {
    actorUid: user.uid,
    actorUserId: account.userId,
    expiredAutoSubmit: false,
  });
  return { result };
}

export async function getAttemptResultHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const attemptId = rawData?.attemptId;
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Result not found.');
  if (loc.authUid !== user.uid && !user.admin) {
    throw new AppError('permission-denied', 'You cannot view another student’s result.');
  }

  const resSnap = await certResultRef(db, loc.userId, loc.certificationId, attemptId).get();
  if (!resSnap.exists) throw new AppError('not-found', 'Result not found.');
  const result = resSnap.data();

  let recommendedTests = [];
  if (result.weakTopics?.length > 0) {
    const practiceSnap = await db
      .collection('tests')
      .where('courseId', '==', result.courseId)
      .where('status', '==', 'published')
      .where('type', '==', 'practice')
      .get();
    recommendedTests = practiceSnap.docs
      .map((d) => d.data())
      .filter((t) => t.id !== result.testId)
      .slice(0, 3);
  }

  return { result, recommendedTests };
}

export async function getAnswerReviewHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const attemptId = rawData?.attemptId;
  if (!attemptId) throw new AppError('invalid-argument', 'attemptId is required.');

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc) throw new AppError('not-found', 'Attempt result not found.');
  if (loc.authUid !== user.uid && !user.admin) {
    throw new AppError('permission-denied', 'You cannot access another student’s answer review.');
  }

  const [resSnap, attemptSnap] = await Promise.all([
    certResultRef(db, loc.userId, loc.certificationId, attemptId).get(),
    certAttemptRef(db, loc.userId, loc.certificationId, attemptId).get(),
  ]);

  if (!resSnap.exists || !attemptSnap.exists) {
    throw new AppError('not-found', 'Attempt result not found.');
  }
  const result = resSnap.data();
  const attempt = attemptSnap.data();

  if (!result.allowReview && !user.admin) {
    throw new AppError('permission-denied', 'Answer review is disabled by test policy.');
  }

  const [detailSnap, questionsSnap, bookmarksSnap] = await Promise.all([
    certResultDetailRef(db, loc.userId, loc.certificationId, attemptId).get(),
    db.collection('testVersions').doc(attempt.versionId).collection('questions').get(),
    userBookmarksColRef(db, loc.userId).get(),
  ]);

  const outcomesMap = new Map();
  if (detailSnap.exists) {
    for (const item of detailSnap.data().questionOutcomes || []) {
      outcomesMap.set(item.questionId, item);
    }
  }

  const questionsMap = new Map();
  for (const d of questionsSnap.docs) {
    questionsMap.set(d.id, d.data());
  }

  const bookmarkedQuestionIds = new Set(bookmarksSnap.docs.map((d) => d.data().questionId));

  const items = (attempt.questionOrder || [])
    .map((qId, idx) => {
      const q = questionsMap.get(qId);
      const outcome = outcomesMap.get(qId);
      if (!q || !outcome) return null;
      return {
        number: idx + 1,
        questionId: qId,
        type: q.type,
        topic: q.topic,
        difficulty: q.difficulty,
        question: q.question,
        passage: q.passage || null,
        documentContent: q.documentContent || null,
        docUrl: q.docUrl || null,
        imageUrl: q.imageUrl || null,
        image: q.image || null,
        images: q.images || null,
        codeSnippet: q.codeSnippet || null,
        codeLanguage: q.codeLanguage || null,
        codeTemplate: q.codeTemplate || null,
        isDragEnabled:
          typeof q.dragisEnabled === 'boolean'
            ? q.dragisEnabled
            : typeof q.isDragEnabled === 'boolean'
            ? q.isDragEnabled
            : null,
        dragisEnabled:
          typeof q.dragisEnabled === 'boolean'
            ? q.dragisEnabled
            : typeof q.isDragEnabled === 'boolean'
            ? q.isDragEnabled
            : null,
        hint: q.hint || null,
        referenceLink: q.referenceLink || q.refrenceLink || null,
        options: q.options || null,
        blanks: q.blanks || null,
        wordBank: q.wordBank || null,
        leftItems: q.leftItems || null,
        rightItems: q.rightItems || null,
        studentAnswer: outcome.studentAnswer,
        correctAnswers: outcome.correctAnswers,
        status: outcome.status,
        isCorrect: outcome.isCorrect,
        marksEarned: outcome.marksEarned,
        maxMarks: outcome.maxMarks,
        explanation: outcome.explanation,
        references: outcome.references || [],
        bookmarked: bookmarkedQuestionIds.has(qId),
      };
    })
    .filter(Boolean);

  return { result, items };
}

export async function toggleBookmarkHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);

  const { attemptId, questionId } = rawData || {};
  if (!attemptId || !questionId) {
    throw new AppError('invalid-argument', 'attemptId and questionId are required.');
  }

  const loc = await resolveAttemptLocation(db, attemptId);
  if (!loc || loc.authUid !== user.uid) {
    throw new AppError('not-found', 'Submitted result required before bookmarking.');
  }

  const resSnap = await certResultRef(db, loc.userId, loc.certificationId, attemptId).get();
  if (!resSnap.exists) {
    throw new AppError('not-found', 'Submitted result required before bookmarking.');
  }
  const result = resSnap.data();
  if (!result.allowReview) {
    throw new AppError('permission-denied', 'Question review and bookmarking are disabled for this test.');
  }

  const bookmarkRef = userBookmarkRef(db, account.userId, questionId);
  const existing = await bookmarkRef.get();

  if (existing.exists) {
    await bookmarkRef.delete();
    return { bookmarked: false, bookmarkId: questionId };
  }

  const qSnap = await db
    .collection('testVersions')
    .doc(result.versionId)
    .collection('questions')
    .doc(questionId)
    .get();
  const qData = qSnap.exists ? qSnap.data() : {};

  await bookmarkRef.set({
    id: questionId,
    userId: account.userId,
    authUid: user.uid,
    attemptId,
    testId: result.testId,
    testTitle: result.testTitle,
    certificationId: result.courseId,
    courseId: result.courseId,
    versionId: result.versionId,
    questionId,
    topic: qData.topic || 'General',
    question: qData.question || '',
    questionPreview: (qData.question || '').slice(0, 200),
    createdAt: new Date().toISOString(),
  });

  return { bookmarked: true, bookmarkId: questionId };
}
