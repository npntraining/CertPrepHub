import { httpsCallable } from 'firebase/functions';
import { getDoc, getDocs } from 'firebase/firestore';
import { db, functions, isFirebaseConfigured, isSparkMode } from '@/config/firebase';
import {
  certAttemptsColRef,
  certPaymentsColRef,
  certResultsColRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  certificationsColRef,
  resolveUserIdFromAuthUid,
  userBookmarksColRef,
} from '@/utils/firestorePaths';
import { loadPublicCatalogFromJson } from '@/services/catalogService';
import {
  sparkEnrollInTest,
  sparkGetEnrollmentStatus,
  sparkGetStudentAnalytics,
  sparkInitializeUserProfile,
  sparkToggleBookmark,
  sparkUpdateStudentProfile,
} from './sparkClientBackend';

function callFn(name, payload = {}) {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Firebase Functions are not configured.');
  }
  return httpsCallable(functions, name)(payload).then((res) => res.data);
}

function sortDesc(items, field) {
  return [...items].sort((a, b) => new Date(b?.[field] || 0).getTime() - new Date(a?.[field] || 0).getTime());
}

async function fetchCertSubcollectionItems(authUidOrUserId, colBuilder, sortField) {
  if (!db || !authUidOrUserId) return [];
  const userId = await resolveUserIdFromAuthUid(db, authUidOrUserId);
  if (!userId) return [];
  const certsSnap = await getDocs(certificationsColRef(db, userId));
  if (certsSnap.empty) return [];
  const snaps = await Promise.all(certsSnap.docs.map((c) => getDocs(colBuilder(db, userId, c.id))));
  const items = snaps.flatMap((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  return sortField ? sortDesc(items, sortField) : items;
}

export function initializeUserProfile(payload = {}) {
  if (isSparkMode) return sparkInitializeUserProfile(payload);
  return callFn('initializeUserProfile', payload);
}

export function updateStudentProfile(payload) {
  if (isSparkMode) return sparkUpdateStudentProfile(payload);
  return callFn('updateStudentProfile', payload);
}

export function enrollInTest({ testId, acceptedInstructions }) {
  if (isSparkMode) return sparkEnrollInTest({ testId, acceptedInstructions });
  return callFn('enrollInTest', { testId, acceptedInstructions });
}

export function getEnrollmentStatus(testId) {
  if (isSparkMode) return sparkGetEnrollmentStatus(testId);
  return callFn('getEnrollmentStatus', { testId });
}

export function getStudentAnalytics() {
  if (isSparkMode) return sparkGetStudentAnalytics();
  return callFn('getStudentAnalytics', {});
}

export function toggleBookmark(payload) {
  if (isSparkMode) return sparkToggleBookmark(payload);
  return callFn('toggleBookmark', payload);
}

export function fetchStudentEnrollments(userId) {
  return fetchCertSubcollectionItems(userId, certTestEnrollmentsColRef, 'enrolledAt');
}

export function fetchStudentAttempts(userId) {
  return fetchCertSubcollectionItems(userId, certAttemptsColRef, 'startedAt');
}

export function fetchStudentResults(userId) {
  return fetchCertSubcollectionItems(userId, certResultsColRef, 'submittedAt');
}

export async function fetchStudentBookmarks(userIdOrAuthUid) {
  if (!db || !userIdOrAuthUid) return [];
  const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
  if (!userId) return [];
  const snap = await getDocs(userBookmarksColRef(db, userId));
  return sortDesc(
    snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    'createdAt'
  );
}

export async function fetchCourseProgressList(userIdOrAuthUid) {
  if (!db || !userIdOrAuthUid) return [];
  const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
  if (!userId) return [];
  const snap = await getDocs(certificationsColRef(db, userId));
  return snap.docs.map((d) => {
    const c = d.data();
    const p = c.progress || {};
    return {
      id: d.id,
      courseId: c.certificationId || d.id,
      certificationId: c.certificationId || d.id,
      slug: c.certificationSlug || d.id,
      title: c.certificationTitle || d.id,
      ...p,
      updatedAt: c.updatedAt,
    };
  });
}

function getLatestIso(values = []) {
  let latestMs = 0;
  let latestIso = null;
  for (const val of values) {
    if (!val) continue;
    const ms = new Date(val).getTime();
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = val;
    }
  }
  return latestIso;
}

export async function fetchStudentEnrolledCertificates(authUidOrUserId) {
  if (!db || !authUidOrUserId) return [];
  const userId = await resolveUserIdFromAuthUid(db, authUidOrUserId);
  if (!userId) return [];

  const [certsSnap, catalog] = await Promise.all([
    getDocs(certificationsColRef(db, userId)),
    loadPublicCatalogFromJson(),
  ]);

  if (certsSnap.empty) return [];

  const nowMs = Date.now();
  const entries = await Promise.all(
    certsSnap.docs.map(async (certDoc) => {
      const data = certDoc.data() || {};
      const certificationId = data.certificationId || data.courseId || certDoc.id;

      const [enrollmentsSnap, attemptsSnap, resultsSnap, paymentsSnap] = await Promise.all([
        getDocs(certTestEnrollmentsColRef(db, userId, certDoc.id)),
        getDocs(certAttemptsColRef(db, userId, certDoc.id)),
        getDocs(certResultsColRef(db, userId, certDoc.id)),
        getDocs(certPaymentsColRef(db, userId, certDoc.id)).catch(() => ({ docs: [] })),
      ]);

      const enrollments = sortDesc(
        enrollmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'enrolledAt'
      );
      const attempts = sortDesc(
        attemptsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'startedAt'
      );
      const results = sortDesc(
        resultsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'submittedAt'
      );
      const payments = sortDesc(
        paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'createdAt'
      );

      const subscription = data.subscription || null;
      const hasActiveSubscription = Boolean(
        subscription?.status === 'active' &&
          subscription?.expiresAt &&
          new Date(subscription.expiresAt).getTime() > nowMs
      );

      if (
        !subscription &&
        enrollments.length === 0 &&
        attempts.length === 0 &&
        results.length === 0
      ) {
        return null;
      }

      const course =
        catalog.courses.find(
          (c) =>
            c.id === certificationId ||
            (data.certificationSlug && c.slug === data.certificationSlug)
        ) || null;
      const allTests = catalog.tests.filter((t) => t.courseId === certificationId);
      const primaryTests = allTests.filter((t) => !t.isModuleDrill);
      const activeAttempts = attempts.filter((a) => a.status === 'in_progress');
      const passedResultsCount = results.filter((r) => Boolean(r.passed)).length;

      const scoreValues = results
        .map((r) => Number(r.percentage))
        .filter((n) => Number.isFinite(n));
      const averageScore =
        scoreValues.length > 0
          ? Math.round(scoreValues.reduce((sum, v) => sum + v, 0) / scoreValues.length)
          : null;
      const bestScore =
        scoreValues.length > 0 ? Math.round(Math.max(...scoreValues)) : null;

      const totalTimeSeconds = results.reduce(
        (sum, r) => sum + Number(r.timeTakenSeconds || 0),
        0
      );

      const progress = data.progress || {};
      const totalRequiredTestsCount =
        Number(progress.totalRequiredTestsCount) ||
        Number(course?.requiredTestsCount) ||
        primaryTests.length ||
        0;
      const completedTestIds = new Set(results.map((r) => r.testId).filter(Boolean));
      const completedRequiredTestsCount =
        progress.completedRequiredTestsCount !== undefined
          ? Number(progress.completedRequiredTestsCount)
          : completedTestIds.size;
      const completionPercentage =
        progress.completionPercentage !== undefined
          ? Number(progress.completionPercentage)
          : totalRequiredTestsCount > 0
          ? Math.min(100, Math.round((completedRequiredTestsCount / totalRequiredTestsCount) * 100))
          : 0;

      const lastActivityAt = getLatestIso([
        attempts[0]?.startedAt,
        results[0]?.submittedAt,
        enrollments[0]?.enrolledAt,
        subscription?.updatedAt,
        subscription?.startedAt,
        data.updatedAt,
      ]);

      return {
        id: certDoc.id,
        certificationId,
        courseId: certificationId,
        slug: course?.slug || data.certificationSlug || certificationId,
        title: course?.title || data.certificationTitle || certificationId,
        shortDescription: course?.shortDescription || '',
        description: course?.description || '',
        difficulty: course?.difficulty || 'intermediate',
        tags: course?.tags || [],
        subscription,
        hasActiveSubscription,
        enrollments,
        attempts,
        activeAttempts,
        results,
        payments,
        enrolledTestsCount: enrollments.length,
        primaryCatalogTestsCount: primaryTests.length,
        attemptsCount: attempts.length,
        completedResultsCount: results.length,
        passedResultsCount,
        averageScore,
        bestScore,
        totalTimeSeconds,
        completionPercentage,
        completedRequiredTestsCount,
        totalRequiredTestsCount,
        lastActivityAt,
      };
    })
  );

  return sortDesc(entries.filter(Boolean), 'lastActivityAt');
}

export async function fetchStudentCertificateDetail(authUidOrUserId, certificationIdOrSlug) {
  if (!db || !authUidOrUserId || !certificationIdOrSlug) return null;
  const [certs, catalog] = await Promise.all([
    fetchStudentEnrolledCertificates(authUidOrUserId),
    loadPublicCatalogFromJson(),
  ]);
  const cert = certs.find(
    (c) => c.certificationId === certificationIdOrSlug || c.slug === certificationIdOrSlug
  );
  if (!cert) return null;

  const course =
    catalog.courses.find((c) => c.id === cert.certificationId || c.slug === cert.slug) || null;
  const modules = catalog.modules.filter((m) => m.courseId === cert.certificationId);
  const allTests = catalog.tests.filter((t) => t.courseId === cert.certificationId);

  return {
    ...cert,
    course,
    modules,
    allTests,
  };
}

export async function fetchEnrollmentByUserAndTest(userIdOrAuthUid, testId, certificationId = null) {
  if (!db || !userIdOrAuthUid || !testId) return null;
  const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
  if (!userId) return null;
  if (certificationId) {
    const snap = await getDoc(certTestEnrollmentRef(db, userId, certificationId, testId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }
  const all = await fetchStudentEnrollments(userId);
  return all.find((e) => e.testId === testId) || null;
}
