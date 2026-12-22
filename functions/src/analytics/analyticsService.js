import { requireAuth } from '../middleware/authGuard.js';
import { roundToTwo } from '../scoring/scoringEngine.js';
import {
  certAttemptsColRef,
  certResultsColRef,
  certTestEnrollmentsColRef,
  certificationsColRef,
  resolveUserIdForAuthUid,
} from '../utils/firestorePaths.js';

export async function getStudentAnalyticsHandler(db, authContext) {
  const user = requireAuth(authContext);
  const userId = await resolveUserIdForAuthUid(db, user.uid);

  const [coursesSnap, testsSnap, certsSnap] = await Promise.all([
    db.collection('courses').where('isPublished', '==', true).get(),
    db.collection('tests').where('status', '==', 'published').get(),
    userId ? certificationsColRef(db, userId).get() : Promise.resolve({ docs: [] }),
  ]);

  const publishedCourses = coursesSnap.docs.map((d) => d.data());
  const publishedTests = testsSnap.docs.map((d) => d.data());
  const certs = certsSnap.docs.map((d) => d.data());

  let enrollments = [];
  let attempts = [];
  let results = [];

  if (userId && certsSnap.docs.length > 0) {
    const [enrollSnaps, attemptSnaps, resultSnaps] = await Promise.all([
      Promise.all(certsSnap.docs.map((c) => certTestEnrollmentsColRef(db, userId, c.id).get())),
      Promise.all(certsSnap.docs.map((c) => certAttemptsColRef(db, userId, c.id).get())),
      Promise.all(certsSnap.docs.map((c) => certResultsColRef(db, userId, c.id).get())),
    ]);
    enrollments = enrollSnaps.flatMap((s) => s.docs.map((d) => d.data()));
    attempts = attemptSnaps.flatMap((s) => s.docs.map((d) => d.data()));
    results = resultSnaps
      .flatMap((s) => s.docs.map((d) => d.data()))
      .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  }

  const activeAttempts = attempts.filter((a) => a.status === 'in_progress');
  const completedEnrollments = enrollments.filter((e) => e.completed || e.isCompleted);
  const pendingEnrollments = enrollments.filter(
    (e) => !(e.completed || e.isCompleted) && e.status === 'enrolled'
  );

  // Keep instant-feedback practice results separate from realistic mock stats
  const standardResults = results.filter((r) => !r.isInstantFeedback);
  const practiceCompletedCount = results.filter((r) => r.testType === 'practice').length;
  const mockCompletedCount = standardResults.filter((r) => r.testType === 'mock').length;

  const avgScore =
    standardResults.length > 0
      ? roundToTwo(
          standardResults.reduce((sum, r) => sum + Number(r.percentage || 0), 0) /
            standardResults.length
        )
      : 0;
  const bestScore =
    standardResults.length > 0
      ? Math.max(...standardResults.map((r) => Number(r.percentage || 0)))
      : 0;

  const totalLearningSeconds = results.reduce((sum, r) => sum + Number(r.timeTakenSeconds || 0), 0);

  const topicMap = new Map();
  const moduleMap = new Map();

  for (const r of standardResults) {
    for (const tb of r.topicBreakdown || []) {
      const cur = topicMap.get(tb.name) || { name: tb.name, correct: 0, answered: 0, total: 0 };
      cur.correct += tb.correct || 0;
      cur.answered += tb.answered || 0;
      cur.total += tb.total || 0;
      topicMap.set(tb.name, cur);
    }
    for (const mb of r.moduleBreakdown || []) {
      const cur = moduleMap.get(mb.name) || { name: mb.name, correct: 0, answered: 0, total: 0 };
      cur.correct += mb.correct || 0;
      cur.answered += mb.answered || 0;
      cur.total += mb.total || 0;
      moduleMap.set(mb.name, cur);
    }
  }

  const topicPerformance = [...topicMap.values()].map((t) => ({
    ...t,
    accuracy: t.answered > 0 ? roundToTwo((t.correct / t.answered) * 100) : 0,
  }));
  const modulePerformance = [...moduleMap.values()].map((m) => ({
    ...m,
    accuracy: m.answered > 0 ? roundToTwo((m.correct / m.answered) * 100) : 0,
  }));

  const weakTopics = topicPerformance
    .filter((t) => t.answered > 0 && t.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy);

  const performanceTrend = [...standardResults]
    .reverse()
    .slice(-12)
    .map((r) => ({
      date: (r.submittedAt || '').slice(0, 10),
      testTitle: r.testTitle,
      percentage: r.percentage,
    }));

  const enrolledTestIds = new Set(enrollments.map((e) => e.testId));
  const recommendedTests = publishedTests.filter((t) => !enrolledTestIds.has(t.id)).slice(0, 4);

  const certProgressMap = new Map(certs.map((c) => [c.certificationId || c.courseId, c.progress || {}]));
  const enrolledCourseIds = new Set([
    ...certs.map((c) => c.certificationId || c.courseId),
    ...enrollments.map((e) => e.courseId),
  ]);
  const courseProgress = publishedCourses
    .filter((c) => enrolledCourseIds.has(c.id))
    .map((c) => {
      const p = certProgressMap.get(c.id);
      return {
        courseId: c.id,
        certificationId: c.id,
        slug: c.slug,
        title: c.title,
        completedRequiredTestsCount: p?.completedRequiredTestsCount || 0,
        totalRequiredTestsCount: p?.totalRequiredTestsCount || c.requiredTestsCount || 0,
        completionPercentage: p?.completionPercentage || 0,
      };
    });

  return {
    summary: {
      enrolledTests: enrollments.length,
      completedTests: completedEnrollments.length,
      pendingTests: pendingEnrollments.length,
      activeAttempts: activeAttempts.length,
      practiceCompleted: practiceCompletedCount,
      mockCompleted: mockCompletedCount,
      averageScore: avgScore,
      bestScore,
      totalLearningSeconds,
    },
    activeAttempts,
    recentEnrollments: enrollments
      .sort((a, b) => (b.enrolledAt || '').localeCompare(a.enrolledAt || ''))
      .slice(0, 5),
    recentResults: results.slice(0, 5),
    courseProgress,
    performanceTrend,
    modulePerformance,
    topicPerformance,
    weakTopics,
    recommendedTests,
  };
}
