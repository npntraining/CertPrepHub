import { validateContentBundle } from '../validators/contentSchemas.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export function buildVersionId(testId, contentVersion) {
  return `${testId}_v${contentVersion}`;
}

export function stripPrivateQuestionFields(question) {
  const { correctAnswers, explanation: _exp, ...publicQuestion } = question;
  const isMultiSelect =
    question.type === 'multiple_choice' ||
    (question.type === 'google-doc-mcq' &&
      (Boolean(question.multiSelect) || (correctAnswers?.length || 0) > 1));
  return {
    ...publicQuestion,
    isMultiSelect,
    expectedAnswerCount: (correctAnswers || []).length,
  };
}

export function extractPrivateAnswerKey(question) {
  const references = Array.isArray(question.references) ? [...question.references] : [];
  const rawRef = question.referenceLink || question.refrenceLink;
  if (rawRef && !references.some((r) => r?.url === rawRef)) {
    references.push({ label: 'Reference Document', url: rawRef });
  }
  return {
    questionId: question.id,
    type: question.type,
    moduleId: question.moduleId || null,
    topic: question.topic,
    difficulty: question.difficulty,
    correctAnswers: question.correctAnswers,
    explanation: question.explanation,
    marks: question.marks,
    negativeMarks: question.negativeMarks || 0,
    partialMarking: Boolean(question.partialMarking),
    multiSelect: Boolean(question.multiSelect),
    codeTemplate: question.codeTemplate || null,
    blanks: question.blanks || null,
    options: question.options || null,
    wordBank: question.wordBank || null,
    references,
  };
}

/**
 * Computes derived counts from published catalog items.
 */
export function computeDerivedCounts({ categories, courses, modules, tests }) {
  const publishedTests = tests.filter((t) => t.status === 'published');
  const publishedModules = modules.filter((m) => m.isPublished !== false);
  const publishedCourses = courses.filter((c) => c.isPublished !== false);

  const enrichedModules = modules.map((mod) => {
    const modTests = publishedTests.filter((t) => (t.moduleIds || []).includes(mod.id));
    const practiceCount = modTests.filter((t) => t.type === 'practice').length;
    const questionCount = modTests.reduce((sum, t) => sum + (t.questionCount || 0), 0);
    return {
      ...mod,
      practiceTestCount: practiceCount,
      testCount: modTests.length,
      questionCount,
    };
  });

  const enrichedCourses = courses.map((course) => {
    const courseMods = publishedModules.filter((m) => m.courseId === course.id);
    const courseTests = publishedTests.filter((t) => t.courseId === course.id);
    const practiceTestCount = courseTests.filter((t) => t.type === 'practice').length;
    const mockTestCount = courseTests.filter((t) => t.type === 'mock').length;
    const requiredTestsCount = courseTests.filter((t) => t.isRequiredForCompletion !== false).length;
    const totalQuestions = courseTests.reduce((sum, t) => sum + (t.questionCount || 0), 0);
    return {
      ...course,
      moduleCount: courseMods.length,
      practiceTestCount,
      mockTestCount,
      testCount: courseTests.length,
      requiredTestsCount,
      totalQuestions,
    };
  });

  const enrichedCategories = categories.map((cat) => {
    const catCourses = publishedCourses.filter((c) => c.categoryId === cat.id);
    return {
      ...cat,
      courseCount: catCourses.length,
    };
  });

  return {
    categories: enrichedCategories,
    courses: enrichedCourses,
    modules: enrichedModules,
  };
}

/**
 * Imports a validated content bundle into Firestore idempotently with version safety.
 * Never overwrites a published testVersion that is already referenced by any examination attempt.
 */
export async function importContentBundle(db, bundle, {
  actorId = 'system',
  actorEmail = null,
  dryRun = false,
} = {}) {
  const validation = validateContentBundle(bundle);
  if (!validation.valid) {
    return {
      ok: false,
      dryRun,
      ...validation,
      imported: null,
    };
  }

  const { categories, platformSettings, courses, modules, tests } = validation.data;
  const nowIso = new Date().toISOString();

  // Safety check: ensure we never overwrite an existing version used by any attempt
  const versionConflicts = [];
  for (const test of tests) {
    const versionId = buildVersionId(test.id, test.contentVersion);
    const versionRef = db.collection('testVersions').doc(versionId);
    const versionSnap = await versionRef.get();
    if (versionSnap.exists) {
      const existingData = versionSnap.data();
      if (existingData.status === 'published') {
        const attemptsSnap = await db
          .collectionGroup('attempts')
          .where('versionId', '==', versionId)
          .limit(1)
          .get();

        if (!attemptsSnap.empty) {
          // Check if the payload meaningfully differs from existing published version
          if (existingData.checksum && existingData.checksum !== computeTestChecksum(test)) {
            versionConflicts.push({
              testId: test.id,
              versionId,
              message: `Published version "${versionId}" is referenced by existing attempts and cannot be overwritten. Increment contentVersion.`,
            });
          }
        }
      }
    }
  }

  if (versionConflicts.length > 0) {
    return {
      ok: false,
      dryRun,
      valid: false,
      errors: versionConflicts,
      warnings: validation.warnings,
      summary: validation.summary,
    };
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      ...validation,
      imported: validation.summary,
    };
  }

  const derived = computeDerivedCounts({ categories, courses, modules, tests });

  // Write platform settings
  if (platformSettings) {
    await db.collection('platformSettings').doc('public').set(
      {
        platformName: platformSettings.platformName,
        supportEmail: platformSettings.supportEmail,
        defaultPassingPercentage: platformSettings.defaultPassingPercentage,
        defaultAllowResume: platformSettings.defaultAllowResume,
        defaultAllowReview: platformSettings.defaultAllowReview,
        autosaveDebounceMs: platformSettings.autosaveDebounceMs,
        maintenanceMode: platformSettings.maintenanceMode,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    await db.collection('platformSettings').doc('admin').set(
      {
        ...platformSettings,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  for (const cat of derived.categories) {
    await db.collection('categories').doc(cat.id).set(
      { ...cat, updatedAt: nowIso },
      { merge: true }
    );
  }

  for (const course of derived.courses) {
    await db.collection('courses').doc(course.id).set(
      { ...course, updatedAt: nowIso },
      { merge: true }
    );
  }

  for (const mod of derived.modules) {
    await db.collection('modules').doc(mod.id).set(
      { ...mod, updatedAt: nowIso },
      { merge: true }
    );
  }

  for (const test of tests) {
    const versionId = buildVersionId(test.id, test.contentVersion);
    const checksum = computeTestChecksum(test);
    const { questions, ...testMetadata } = test;
    const questionTypes = Array.from(new Set(questions.map((q) => q.type)));

    const publicTestDoc = {
      ...testMetadata,
      activeVersionId: versionId,
      questionTypes,
      questionCount: test.questionCount,
      maxMarks: test.maxMarks,
      updatedAt: nowIso,
    };

    await db.collection('tests').doc(test.id).set(publicTestDoc, { merge: true });

    await db.collection('testVersions').doc(versionId).set({
      id: versionId,
      testId: test.id,
      courseId: test.courseId,
      moduleIds: test.moduleIds,
      contentVersion: test.contentVersion,
      status: test.status,
      checksum,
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
        isRequiredForCompletion: test.isRequiredForCompletion,
      },
      publishedAt: test.status === 'published' ? nowIso : null,
      updatedAt: nowIso,
      importedBy: actorId,
    });

    await db.collection('privateAnswerKeys').doc(versionId).set({
      id: versionId,
      testId: test.id,
      contentVersion: test.contentVersion,
      updatedAt: nowIso,
    });

    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      await db
        .collection('testVersions')
        .doc(versionId)
        .collection('questions')
        .doc(q.id)
        .set({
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
  }

  const importLogRef = db.collection('contentImports').doc();
  await importLogRef.set({
    id: importLogRef.id,
    actorId,
    actorEmail,
    summary: validation.summary,
    warningsCount: validation.warnings.length,
    importedAt: nowIso,
  });

  await recordAuditLog(db, {
    actorId,
    actorEmail,
    action: 'CONTENT_IMPORT',
    targetType: 'contentImports',
    targetId: importLogRef.id,
    outcome: 'success',
    metadata: validation.summary,
  });

  return {
    ok: true,
    dryRun: false,
    valid: true,
    errors: [],
    warnings: validation.warnings,
    summary: validation.summary,
    imported: validation.summary,
  };
}

export function computeTestChecksum(test) {
  const canonical = JSON.stringify({
    id: test.id,
    contentVersion: test.contentVersion,
    durationMinutes: test.durationMinutes,
    passingPercentage: test.passingPercentage,
    negativeMarkingEnabled: test.negativeMarkingEnabled,
    questions: test.questions,
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}
