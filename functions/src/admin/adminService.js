import { z } from 'zod';
import { AppError, requireAdmin } from '../middleware/authGuard.js';
import {
  categorySchema,
  courseSchema,
  moduleItemSchema,
  platformSettingsSchema,
  testSchema,
  validateContentBundle,
} from '../validators/contentSchemas.js';
import {
  isV2Question,
  isV2TestPayload,
  normalizeV2TestFileToTests,
} from '../validators/quizV2Adapter.js';
import {
  buildVersionId,
  computeTestChecksum,
  extractPrivateAnswerKey,
  importContentBundle,
  stripPrivateQuestionFields,
} from './contentImportService.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { roundToTwo } from '../scoring/scoringEngine.js';
import {
  certAttemptsColRef,
  certPaymentsColRef,
  certResultsColRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  certificationsColRef,
  enrolledUserRef,
  flattenProfileRecord,
  registeredUserRef,
  resolveUserIdForAuthUid,
  userBookmarksColRef,
} from '../utils/firestorePaths.js';

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function validateContentJsonHandler(db, authContext, rawData) {
  requireAdmin(authContext);
  if (!rawData || typeof rawData !== 'object') {
    throw new AppError('invalid-argument', 'JSON payload object is required.');
  }

  // Support either full bundle or standalone test payload validated against existing Firestore catalog
  if (rawData.mode === 'single_test' || (rawData.questions && !rawData.courses)) {
    const rawTest = rawData.test || rawData;
    const isV2 =
      isV2TestPayload(rawTest) ||
      (Array.isArray(rawTest?.questions) && rawTest.questions.some(isV2Question));
    const candidateTest = isV2 ? normalizeV2TestFileToTests(rawTest)[0] || rawTest : rawTest;
    const parsed = testSchema.safeParse(candidateTest);
    if (!parsed.success) {
      return {
        valid: false,
        errors: parsed.error.issues.map((i) => ({
          file: 'uploaded-test.json',
          path: i.path.join('.'),
          message: i.message,
        })),
        warnings: [],
      };
    }
    const test = parsed.data;
    const [courseSnap, modulesSnap] = await Promise.all([
      db.collection('courses').doc(test.courseId).get(),
      db.collection('modules').where('courseId', '==', test.courseId).get(),
    ]);
    const errors = [];
    if (!courseSnap.exists) {
      errors.push({ file: 'uploaded-test.json', message: `Unknown courseId "${test.courseId}"` });
    }
    const modIds = new Set(modulesSnap.docs.map((d) => d.id));
    for (const mId of test.moduleIds) {
      if (!modIds.has(mId)) {
        errors.push({ file: 'uploaded-test.json', message: `Unknown moduleId "${mId}" for course "${test.courseId}"` });
      }
    }
    const maxMarks = roundToTwo(test.questions.reduce((s, q) => s + q.marks, 0));
    return {
      valid: errors.length === 0,
      errors,
      warnings: [],
      summary: {
        tests: 1,
        questions: test.questions.length,
        maxMarks,
      },
      preview: {
        ...test,
        questionCount: test.questions.length,
        maxMarks,
      },
    };
  }

  // Full bundle validation
  const [catsSnap, settingsSnap] = await Promise.all([
    db.collection('categories').get(),
    db.collection('platformSettings').doc('admin').get(),
  ]);

  const categoriesFile = rawData.categoriesFile || {
    schemaVersion: 1,
    categories: catsSnap.docs.map((d) => d.data()),
  };
  const platformSettings = rawData.platformSettings || (settingsSnap.exists ? settingsSnap.data() : {
    schemaVersion: 1,
    platformName: 'CertiPro',
    supportEmail: 'abhilashbadiger0000@gmail.com',
    defaultPassingPercentage: 70,
  });

  const validation = validateContentBundle({
    categoriesFile,
    platformSettings,
    courses: rawData.courses || [],
    modulesFiles: rawData.modulesFiles || [],
    tests: rawData.tests || [],
  });

  return validation;
}

export async function importContentJsonHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const dryRun = Boolean(rawData?.dryRun);

  if (rawData?.mode === 'single_test' || (rawData?.questions && !rawData?.courses)) {
    const testPayload = rawData.test || rawData;
    const validation = await validateContentJsonHandler(db, authContext, {
      mode: 'single_test',
      test: testPayload,
    });
    if (!validation.valid) {
      return { ok: false, dryRun, ...validation };
    }
    const test = validation.preview;
    const versionId = buildVersionId(test.id, test.contentVersion);
    const versionRef = db.collection('testVersions').doc(versionId);
    const versionSnap = await versionRef.get();

    if (versionSnap.exists && versionSnap.data().status === 'published') {
      const attemptsSnap = await db
        .collectionGroup('attempts')
        .where('versionId', '==', versionId)
        .limit(1)
        .get();
      if (!attemptsSnap.empty && versionSnap.data().checksum !== computeTestChecksum(test)) {
        return {
          ok: false,
          valid: false,
          errors: [
            {
              file: 'uploaded-test.json',
              message: `Version "${versionId}" is already in use by existing attempts. Increment contentVersion.`,
            },
          ],
        };
      }
    }

    if (dryRun) {
      return { ok: true, dryRun: true, ...validation };
    }

    const nowIso = new Date().toISOString();
    const { questions, ...meta } = test;
    const questionTypes = Array.from(new Set(questions.map((q) => q.type)));

    await db.collection('tests').doc(test.id).set(
      {
        ...meta,
        activeVersionId: versionId,
        questionTypes,
        questionCount: test.questionCount,
        maxMarks: test.maxMarks,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await versionRef.set({
      id: versionId,
      testId: test.id,
      courseId: test.courseId,
      moduleIds: test.moduleIds,
      contentVersion: test.contentVersion,
      status: test.status,
      checksum: computeTestChecksum(test),
      questionCount: test.questionCount,
      maxMarks: test.maxMarks,
      questionOrderIds: questions.map((q) => q.id),
      config: {
        type: test.type,
        difficulty: test.difficulty,
        durationMinutes: test.durationMinutes,
        passingPercentage: test.passingPercentage,
        maxAttempts: test.maxAttempts,
        isTimed: test.isTimed,
        shuffleQuestions: test.shuffleQuestions,
        shuffleOptions: test.shuffleOptions,
        allowResume: test.allowResume,
        allowReview: test.allowReview,
        feedbackMode: test.feedbackMode,
        lockAnswerOnInstantFeedback: test.lockAnswerOnInstantFeedback,
        negativeMarkingEnabled: test.negativeMarkingEnabled,
      },
      publishedAt: test.status === 'published' ? nowIso : null,
      updatedAt: nowIso,
      importedBy: admin.uid,
    });

    await db.collection('privateAnswerKeys').doc(versionId).set({
      id: versionId,
      testId: test.id,
      contentVersion: test.contentVersion,
      updatedAt: nowIso,
    });

    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      await versionRef.collection('questions').doc(q.id).set({
        ...stripPrivateQuestionFields(q),
        orderIndex: i,
      });
      await db
        .collection('privateAnswerKeys')
        .doc(versionId)
        .collection('answers')
        .doc(q.id)
        .set(extractPrivateAnswerKey(q));
    }

    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'IMPORT_SINGLE_TEST_JSON',
      targetType: 'testVersions',
      targetId: versionId,
      metadata: { testId: test.id, status: test.status, questionCount: test.questionCount },
    });

    return { ok: true, dryRun: false, ...validation, versionId };
  }

  return importContentBundle(db, rawData, {
    actorId: admin.uid,
    actorEmail: admin.email,
    dryRun,
  });
}

export async function createContentDraftHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const testData = { ...(rawData?.test || rawData), status: 'draft' };
  const result = await importContentJsonHandler(db, authContext, {
    mode: 'single_test',
    test: testData,
    dryRun: false,
  });
  if (result.ok) {
    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'CREATE_CONTENT_DRAFT',
      targetType: 'tests',
      targetId: testData.id,
    });
  }
  return result;
}

export async function publishTestVersionHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { testId, versionId } = rawData || {};
  if (!testId || !versionId) {
    throw new AppError('invalid-argument', 'testId and versionId are required.');
  }

  const versionRef = db.collection('testVersions').doc(versionId);
  const versionSnap = await versionRef.get();
  if (!versionSnap.exists) throw new AppError('not-found', 'Test version not found.');

  const nowIso = new Date().toISOString();
  await versionRef.update({ status: 'published', publishedAt: nowIso, updatedAt: nowIso });
  await db.collection('tests').doc(testId).set(
    {
      activeVersionId: versionId,
      contentVersion: versionSnap.data().contentVersion,
      status: 'published',
      questionCount: versionSnap.data().questionCount,
      maxMarks: versionSnap.data().maxMarks,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'PUBLISH_TEST_VERSION',
    targetType: 'tests',
    targetId: testId,
    metadata: { versionId },
  });

  return { ok: true, testId, versionId };
}

export async function archiveTestHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const testId = rawData?.testId;
  const targetStatus = rawData?.status || 'archived';
  if (!testId || !['archived', 'draft', 'published'].includes(targetStatus)) {
    throw new AppError('invalid-argument', 'Valid testId and status are required.');
  }

  const testRef = db.collection('tests').doc(testId);
  const snap = await testRef.get();
  if (!snap.exists) throw new AppError('not-found', 'Test not found.');

  const nowIso = new Date().toISOString();
  await testRef.update({ status: targetStatus, updatedAt: nowIso });

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'UPDATE_TEST_STATUS',
    targetType: 'tests',
    targetId: testId,
    metadata: { status: targetStatus },
  });

  return { ok: true, testId, status: targetStatus };
}

export async function restoreTestVersionHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { testId, versionId } = rawData || {};
  if (!testId || !versionId) {
    throw new AppError('invalid-argument', 'testId and versionId are required.');
  }

  const versionSnap = await db.collection('testVersions').doc(versionId).get();
  if (!versionSnap.exists || versionSnap.data().testId !== testId) {
    throw new AppError('not-found', 'Specified version does not belong to this test.');
  }

  const versionData = versionSnap.data();
  const nowIso = new Date().toISOString();
  await db.collection('tests').doc(testId).update({
    activeVersionId: versionId,
    contentVersion: versionData.contentVersion,
    questionCount: versionData.questionCount,
    maxMarks: versionData.maxMarks,
    status: 'published',
    ...(versionData.config || {}),
    updatedAt: nowIso,
  });

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'RESTORE_TEST_VERSION',
    targetType: 'tests',
    targetId: testId,
    metadata: { restoredVersionId: versionId },
  });

  return { ok: true, testId, activeVersionId: versionId };
}

export async function updateEnrollmentStatusHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { enrollmentId, userId, certificationId, testId, status } = rawData || {};
  if (
    (!enrollmentId && !(userId && certificationId && testId)) ||
    !['enrolled', 'suspended', 'revoked', 'expired'].includes(status)
  ) {
    throw new AppError('invalid-argument', 'Valid enrollment identifier and status are required.');
  }

  let ref = null;
  if (userId && certificationId && testId) {
    ref = certTestEnrollmentRef(db, userId, certificationId, testId);
    const snap = await ref.get();
    if (!snap.exists) ref = null;
  }
  if (!ref && enrollmentId) {
    const groupSnap = await db
      .collectionGroup('testEnrollments')
      .where('enrollmentKey', '==', enrollmentId)
      .limit(1)
      .get();
    if (!groupSnap.empty) {
      ref = groupSnap.docs[0].ref;
    }
  }
  if (!ref) throw new AppError('not-found', 'Enrollment not found.');

  await ref.update({ status, updatedAt: new Date().toISOString() });
  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'UPDATE_ENROLLMENT_STATUS',
    targetType: 'testEnrollments',
    targetId: enrollmentId || `${userId}_${testId}`,
    metadata: { status },
  });

  return { ok: true, enrollmentId: enrollmentId || `${userId}_${testId}`, status };
}

export async function updateStudentAccountStatusHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { userId: rawUserId, accountStatus } = rawData || {};
  if (!rawUserId || !['active', 'suspended'].includes(accountStatus)) {
    throw new AppError('invalid-argument', 'Valid userId and accountStatus are required.');
  }

  const resolvedUserId = await resolveUserIdForAuthUid(db, rawUserId);
  if (!resolvedUserId) throw new AppError('not-found', 'User not found.');

  const adminUserId = await resolveUserIdForAuthUid(db, admin.uid);
  if ((rawUserId === admin.uid || resolvedUserId === adminUserId) && accountStatus === 'suspended') {
    throw new AppError('failed-precondition', 'You cannot suspend your own administrator account.');
  }

  const ref = registeredUserRef(db, resolvedUserId);
  const snap = await ref.get();
  if (!snap.exists) throw new AppError('not-found', 'User not found.');

  const nowIso = new Date().toISOString();
  await ref.update({ accountStatus, updatedAt: nowIso });

  const enrRef = enrolledUserRef(db, resolvedUserId);
  const enrSnap = await enrRef.get();
  if (enrSnap.exists) {
    await enrRef.update({ accountStatus, updatedAt: nowIso });
  }

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'UPDATE_ACCOUNT_STATUS',
    targetType: 'registeredUsers',
    targetId: resolvedUserId,
    metadata: { accountStatus },
  });

  return { ok: true, userId: resolvedUserId, accountStatus };
}

export async function exportTestReportHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { reportType = 'results', testId = null } = rawData || {};

  if (reportType === 'normalized_test_json') {
    if (!testId) throw new AppError('invalid-argument', 'testId is required to export JSON.');
    const testSnap = await db.collection('tests').doc(testId).get();
    if (!testSnap.exists) throw new AppError('not-found', 'Test not found.');
    const test = testSnap.data();
    const versionId = test.activeVersionId;
    const [qSnap, kSnap] = await Promise.all([
      db.collection('testVersions').doc(versionId).collection('questions').get(),
      db.collection('privateAnswerKeys').doc(versionId).collection('answers').get(),
    ]);
    const keysMap = new Map(kSnap.docs.map((d) => [d.id, d.data()]));
    const questions = qSnap.docs
      .map((d) => d.data())
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
      .map((q) => {
        const key = keysMap.get(q.id) || {};
        const { orderIndex: _oi, ...restQ } = q;
        return {
          ...restQ,
          correctAnswers: key.correctAnswers || [],
          explanation: key.explanation || '',
          references: key.references || [],
        };
      });

    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'EXPORT_NORMALIZED_JSON',
      targetType: 'tests',
      targetId: testId,
    });

    return {
      format: 'json',
      filename: `${test.slug || test.id}.json`,
      content: JSON.stringify({ ...test, questions }, null, 2),
    };
  }

  let resultsQuery = db.collectionGroup('results');
  if (testId) {
    resultsQuery = resultsQuery.where('testId', '==', testId);
  }
  const snap = await resultsQuery.get();
  const rows = snap.docs
    .map((d) => d.data())
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));

  const headers = [
    'Result ID',
    'User ID',
    'Test ID',
    'Test Title',
    'Test Type',
    'Attempt Number',
    'Obtained Marks',
    'Max Marks',
    'Percentage',
    'Passed',
    'Accuracy %',
    'Time Taken (s)',
    'Submitted At',
  ];

  const csvLines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) =>
      [
        r.id,
        r.userId,
        r.testId,
        r.testTitle,
        r.testType,
        r.attemptNumber,
        r.obtainedMarks,
        r.maxMarks,
        r.percentage,
        r.passed ? 'PASS' : 'FAIL',
        r.accuracyPercentage,
        r.timeTakenSeconds,
        r.submittedAt,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'EXPORT_CSV_REPORT',
    targetType: 'results',
    targetId: testId || 'all',
    metadata: { rowCount: rows.length },
  });

  return {
    format: 'csv',
    filename: `exam-results-${testId || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`,
    content: csvLines.join('\n'),
    rowCount: rows.length,
  };
}

export async function getAdminAnalyticsHandler(db, authContext) {
  requireAdmin(authContext);

  const [
    usersSnap,
    enrolledSnap,
    coursesSnap,
    modulesSnap,
    testsSnap,
    enrollmentsSnap,
    attemptsSnap,
    resultsSnap,
    auditSnap,
  ] = await Promise.all([
    db.collection('registeredUsers').get(),
    db.collection('enrolledUsers').get(),
    db.collection('courses').get(),
    db.collection('modules').get(),
    db.collection('tests').get(),
    db.collectionGroup('testEnrollments').get(),
    db.collectionGroup('attempts').get(),
    db.collectionGroup('results').get(),
    db.collection('auditLogs').get(),
  ]);

  const users = usersSnap.docs.map((d) => flattenProfileRecord({ id: d.id, ...d.data() }));
  const regMap = new Map(users.map((u) => [u.userId, u]));
  const courses = coursesSnap.docs.map((d) => d.data());
  const modules = modulesSnap.docs.map((d) => d.data());
  const tests = testsSnap.docs.map((d) => d.data());
  const enrollments = enrollmentsSnap.docs.map((d) => d.data());
  const attempts = attemptsSnap.docs.map((d) => d.data());
  const results = resultsSnap.docs.map((d) => {
    const r = d.data();
    const stu = regMap.get(r.userId);
    return {
      ...r,
      studentName: stu?.fullName || 'Student',
      studentEmail: stu?.email || '',
    };
  });
  const recentResults = [...results]
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''))
    .slice(0, 10);
  const recentAuditLogs = auditSnap.docs
    .map((d) => d.data())
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, 10);

  const publishedTests = tests.filter((t) => t.status === 'published');
  const totalQuestions = publishedTests.reduce((s, t) => s + Number(t.questionCount || 0), 0);
  const completedAttempts = attempts.filter((a) => a.status === 'submitted' || a.status === 'expired').length;
  const inProgressAttempts = attempts.filter((a) => a.status === 'in_progress').length;

  const avgScore =
    results.length > 0
      ? roundToTwo(results.reduce((s, r) => s + Number(r.percentage || 0), 0) / results.length)
      : 0;
  const passRate =
    results.length > 0
      ? roundToTwo((results.filter((r) => r.passed).length / results.length) * 100)
      : 0;

  // Course popularity by enrollment count
  const courseEnrollMap = new Map();
  for (const e of enrollments) {
    courseEnrollMap.set(e.courseId, (courseEnrollMap.get(e.courseId) || 0) + 1);
  }
  const coursePopularity = courses.map((c) => ({
    courseId: c.id,
    title: c.title,
    enrollments: courseEnrollMap.get(c.id) || 0,
  }));

  // Test-wise performance
  const testStatsMap = new Map();
  for (const r of results) {
    const cur = testStatsMap.get(r.testId) || {
      testId: r.testId,
      testTitle: r.testTitle,
      attempts: 0,
      passed: 0,
      scoreSum: 0,
    };
    cur.attempts += 1;
    if (r.passed) cur.passed += 1;
    cur.scoreSum += Number(r.percentage || 0);
    testStatsMap.set(r.testId, cur);
  }

  const testPerformance = [...testStatsMap.values()]
    .map((t) => ({
      testId: t.testId,
      testTitle: t.testTitle,
      attempts: t.attempts,
      averageScore: roundToTwo(t.scoreSum / t.attempts),
      passRate: roundToTwo((t.passed / t.attempts) * 100),
    }))
    .sort((a, b) => b.attempts - a.attempts);

  // Daily trend buckets (last 14 days present in records)
  const dayBuckets = new Map();
  const bump = (iso, field) => {
    const day = (iso || '').slice(0, 10);
    if (!day) return;
    const entry = dayBuckets.get(day) || { date: day, registrations: 0, enrollments: 0, completions: 0 };
    entry[field] += 1;
    dayBuckets.set(day, entry);
  };
  users.forEach((u) => bump(u.createdAt, 'registrations'));
  enrollments.forEach((e) => bump(e.enrolledAt, 'enrollments'));
  results.forEach((r) => bump(r.submittedAt, 'completions'));

  const trends = [...dayBuckets.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);

  return {
    metrics: {
      totalStudents: users.filter((u) => u.role !== 'admin').length,
      enrolledStudents: enrolledSnap.size,
      activeStudents: users.filter((u) => u.role !== 'admin' && u.accountStatus === 'active').length,
      totalCourses: courses.length,
      totalModules: modules.length,
      publishedTests: publishedTests.length,
      totalQuestions,
      totalEnrollments: enrollments.length,
      completedAttempts,
      inProgressAttempts,
      averageScore: avgScore,
      passPercentage: passRate,
    },
    trends,
    coursePopularity,
    testPerformance,
    recentResults,
    recentAuditLogs,
  };
}

export async function manageCatalogEntityHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const { entityType, payload } = rawData || {};
  const nowIso = new Date().toISOString();

  const schemas = {
    category: { schema: categorySchema, collection: 'categories' },
    course: { schema: courseSchema, collection: 'courses' },
    module: { schema: moduleItemSchema, collection: 'modules' },
    platformSettings: { schema: platformSettingsSchema, collection: 'platformSettings' },
  };

  if (entityType === 'test_settings') {
    const updateSchema = z.object({
      id: z.string().min(2),
      title: z.string().min(3).max(180).optional(),
      durationMinutes: z.number().int().min(0).max(480).optional(),
      passingPercentage: z.number().min(1).max(100).optional(),
      maxAttempts: z.number().int().min(1).nullable().optional(),
      isTimed: z.boolean().optional(),
      shuffleQuestions: z.boolean().optional(),
      shuffleOptions: z.boolean().optional(),
      allowResume: z.boolean().optional(),
      allowReview: z.boolean().optional(),
      feedbackMode: z.enum(['instant', 'afterSubmission', 'disabled']).optional(),
      negativeMarkingEnabled: z.boolean().optional(),
      status: z.enum(['draft', 'published', 'archived']).optional(),
    });
    const parsed = updateSchema.safeParse(payload || {});
    if (!parsed.success) {
      throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid test settings.');
    }
    const { id, ...updates } = parsed.data;
    await db.collection('tests').doc(id).update({ ...updates, updatedAt: nowIso });
    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'UPDATE_TEST_SETTINGS',
      targetType: 'tests',
      targetId: id,
      metadata: updates,
    });
    return { ok: true, id };
  }

  const entry = schemas[entityType];
  if (!entry) {
    throw new AppError('invalid-argument', 'Unsupported entityType.');
  }

  const parsed = entry.schema.safeParse(payload || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Validation failed.');
  }
  const data = parsed.data;

  if (entityType === 'platformSettings') {
    await db.collection('platformSettings').doc('public').set(
      {
        platformName: data.platformName,
        supportEmail: data.supportEmail,
        defaultPassingPercentage: data.defaultPassingPercentage,
        defaultAllowResume: data.defaultAllowResume,
        defaultAllowReview: data.defaultAllowReview,
        autosaveDebounceMs: data.autosaveDebounceMs,
        maintenanceMode: data.maintenanceMode,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    await db.collection('platformSettings').doc('admin').set({ ...data, updatedAt: nowIso }, { merge: true });
    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'UPDATE_PLATFORM_SETTINGS',
      targetType: 'platformSettings',
      targetId: 'admin',
    });
    return { ok: true };
  }

  await db.collection(entry.collection).doc(data.id).set({ ...data, updatedAt: nowIso }, { merge: true });
  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: `UPSERT_${entityType.toUpperCase()}`,
    targetType: entry.collection,
    targetId: data.id,
  });

  return { ok: true, id: data.id };
}

export async function listAdminCollectionHandler(db, authContext, rawData) {
  requireAdmin(authContext);
  const allowed = new Set([
    'registeredUsers',
    'enrolledUsers',
    'users',
    'categories',
    'courses',
    'modules',
    'tests',
    'testVersions',
    'enrollments',
    'testEnrollments',
    'subscriptions',
    'payments',
    'attempts',
    'results',
    'auditLogs',
    'contentImports',
  ]);

  const collectionName = rawData?.collectionName;
  if (!allowed.has(collectionName)) {
    throw new AppError('invalid-argument', 'Invalid collection requested.');
  }

  const attachStudentMeta = async (rawItems) => {
    const usersSnap = await db.collection('registeredUsers').get();
    const regMap = new Map(
      usersSnap.docs.map((d) => {
        const u = flattenProfileRecord({ id: d.id, ...d.data() });
        return [u.userId, u];
      })
    );
    return rawItems.map((item) => {
      const stu = regMap.get(item.userId);
      return {
        ...item,
        studentName: stu?.fullName || 'Student',
        studentEmail: stu?.email || '',
      };
    });
  };

  let items = [];
  if (collectionName === 'users' || collectionName === 'registeredUsers') {
    const snap = await db.collection('registeredUsers').get();
    items = snap.docs.map((d) => flattenProfileRecord({ id: d.id, ...d.data() }));
  } else if (collectionName === 'enrolledUsers') {
    const [enrSnap, certsSnap, teSnap, resSnap, regSnap] = await Promise.all([
      db.collection('enrolledUsers').get(),
      db.collectionGroup('certifications').get(),
      db.collectionGroup('testEnrollments').get(),
      db.collectionGroup('results').get(),
      db.collection('registeredUsers').get(),
    ]);
    const regMap = new Map(
      regSnap.docs.map((d) => {
        const u = flattenProfileRecord({ id: d.id, ...d.data() });
        return [u.userId, u];
      })
    );
    const certTitleMap = new Map();
    const certCountMap = new Map();
    for (const cDoc of certsSnap.docs) {
      const c = cDoc.data();
      certCountMap.set(c.userId, (certCountMap.get(c.userId) || 0) + 1);
      if (!certTitleMap.has(c.userId)) certTitleMap.set(c.userId, []);
      certTitleMap.get(c.userId).push(c.certificationTitle || c.certificationId);
    }
    const teCountMap = new Map();
    for (const d of teSnap.docs) {
      const e = d.data();
      teCountMap.set(e.userId, (teCountMap.get(e.userId) || 0) + 1);
    }
    const resStatsMap = new Map();
    for (const d of resSnap.docs) {
      const r = d.data();
      const cur = resStatsMap.get(r.userId) || { count: 0, sum: 0 };
      cur.count += 1;
      cur.sum += Number(r.percentage || 0);
      resStatsMap.set(r.userId, cur);
    }
    items = enrSnap.docs.map((d) => {
      const eu = flattenProfileRecord({ id: d.id, ...d.data() });
      const stu = regMap.get(eu.userId) || eu;
      const rs = resStatsMap.get(eu.userId) || { count: 0, sum: 0 };
      return {
        ...eu,
        fullName: stu.fullName || eu.fullName,
        email: stu.email || eu.email,
        certificationsCount: certCountMap.get(eu.userId) || (eu.enrolledCertificationIds || []).length,
        certificationTitles: certTitleMap.get(eu.userId) || [],
        enrolledTestsCount: teCountMap.get(eu.userId) || 0,
        testsTakenCount: rs.count,
        averageScore: rs.count > 0 ? roundToTwo(rs.sum / rs.count) : 0,
      };
    });
  } else if (collectionName === 'enrollments' || collectionName === 'testEnrollments') {
    const snap = await db.collectionGroup('testEnrollments').get();
    items = await attachStudentMeta(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  } else if (collectionName === 'subscriptions') {
    const snap = await db.collectionGroup('certifications').get();
    const rawSubs = snap.docs
      .map((d) => d.data())
      .filter((c) => Boolean(c.subscription))
      .map((c) => ({
        id: `${c.userId}_${c.certificationId || c.courseId}`,
        userId: c.userId,
        courseId: c.certificationId || c.courseId,
        courseTitle: c.certificationTitle || c.certificationId,
        planId: c.subscription.planId,
        planLabel: c.subscription.planLabel,
        status: c.subscription.status,
        expiresAt: c.subscription.expiresAt,
        updatedAt: c.subscription.updatedAt || c.updatedAt,
      }));
    items = await attachStudentMeta(rawSubs);
  } else if (
    collectionName === 'payments' ||
    collectionName === 'attempts' ||
    collectionName === 'results'
  ) {
    const snap = await db.collectionGroup(collectionName).get();
    items = await attachStudentMeta(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  } else {
    const snap = await db.collection(collectionName).get();
    items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  // Sort most recent first where timestamp exists
  items.sort((a, b) => {
    const tA = a.timestamp || a.submittedAt || a.startedAt || a.enrolledAt || a.updatedAt || a.createdAt || '';
    const tB = b.timestamp || b.submittedAt || b.startedAt || b.enrolledAt || b.updatedAt || b.createdAt || '';
    return String(tB).localeCompare(String(tA));
  });

  return { items };
}

export async function getAdminVersionQuestionsHandler(db, authContext, rawData) {
  requireAdmin(authContext);
  const versionId = rawData?.versionId;
  if (!versionId) throw new AppError('invalid-argument', 'versionId is required.');
  const [qSnap, kSnap] = await Promise.all([
    db.collection('testVersions').doc(versionId).collection('questions').get(),
    db.collection('privateAnswerKeys').doc(versionId).collection('answers').get(),
  ]);
  const keyMap = new Map(kSnap.docs.map((d) => [d.id, d.data()]));
  const questions = qSnap.docs
    .map((d) => {
      const q = d.data();
      const key = keyMap.get(q.id) || {};
      return { ...q, correctAnswers: key.correctAnswers || [], explanation: key.explanation || '' };
    })
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));

  return { questions };
}

export async function getAdminStudentDetailsHandler(db, authContext, rawData) {
  requireAdmin(authContext);
  const rawUserId = rawData?.userId;
  if (!rawUserId || typeof rawUserId !== 'string') {
    throw new AppError('invalid-argument', 'userId is required.');
  }
  const userId = await resolveUserIdForAuthUid(db, rawUserId);
  if (!userId) {
    throw new AppError('not-found', `Student "${rawUserId}" not found.`);
  }

  const [regSnap, enrSnap, certsSnap, bookmarksSnap] = await Promise.all([
    registeredUserRef(db, userId).get(),
    enrolledUserRef(db, userId).get(),
    certificationsColRef(db, userId).get(),
    userBookmarksColRef(db, userId).get(),
  ]);

  if (!regSnap.exists) {
    throw new AppError('not-found', `Student "${userId}" not found.`);
  }

  const sortRecent = (arr) =>
    [...arr].sort((a, b) => {
      const tA = a.submittedAt || a.startedAt || a.enrolledAt || a.updatedAt || a.createdAt || '';
      const tB = b.submittedAt || b.startedAt || b.enrolledAt || b.updatedAt || b.createdAt || '';
      return String(tB).localeCompare(String(tA));
    });

  const perCert = await Promise.all(
    certsSnap.docs.map(async (cDoc) => {
      const c = cDoc.data();
      const certId = c.certificationId || c.courseId || cDoc.id;
      const certTitle = c.certificationTitle || certId;
      const [paySnap, teSnap, attSnap, resSnap] = await Promise.all([
        certPaymentsColRef(db, userId, cDoc.id).get(),
        certTestEnrollmentsColRef(db, userId, cDoc.id).get(),
        certAttemptsColRef(db, userId, cDoc.id).get(),
        certResultsColRef(db, userId, cDoc.id).get(),
      ]);
      return {
        cert: { ...c, certificationId: certId, certificationTitle: certTitle },
        payments: paySnap.docs.map((d) => ({ id: d.id, ...d.data(), courseTitle: certTitle })),
        enrollments: teSnap.docs.map((d) => ({ id: d.id, ...d.data(), courseTitle: certTitle })),
        attempts: attSnap.docs.map((d) => ({ id: d.id, ...d.data(), courseTitle: certTitle })),
        results: resSnap.docs.map((d) => ({ id: d.id, ...d.data(), courseTitle: certTitle })),
      };
    })
  );

  return {
    student: flattenProfileRecord({ id: regSnap.id, ...regSnap.data() }),
    enrolledSummary: enrSnap.exists
      ? flattenProfileRecord({ id: enrSnap.id, ...enrSnap.data() })
      : null,
    certifications: perCert.map((x) => x.cert),
    payments: sortRecent(perCert.flatMap((x) => x.payments)),
    enrollments: sortRecent(perCert.flatMap((x) => x.enrollments)),
    attempts: sortRecent(perCert.flatMap((x) => x.attempts)),
    results: sortRecent(perCert.flatMap((x) => x.results)),
    bookmarks: sortRecent(bookmarksSnap.docs.map((d) => ({ id: d.id, ...d.data() }))),
  };
}
