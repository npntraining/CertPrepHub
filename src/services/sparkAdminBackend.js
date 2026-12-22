import { addDoc, collection, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { loadPublicCatalogFromJson } from './catalogService';
import {
  certAttemptsColRef,
  certPaymentsColRef,
  certResultsColRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  certificationRef,
  certificationsColRef,
  enrolledUserRef,
  ensureSparkEnrolledUserAndCert,
  flattenProfileRecord,
  registeredUserRef,
  resolveUserIdFromAuthUid,
  userBookmarksColRef,
} from '@/utils/firestorePaths';

const ADMIN_PLANS = {
  '6_months': { id: '6_months', label: '6 Months', durationDays: 180 },
  '1_year': { id: '1_year', label: '1 Year', durationDays: 365 },
};

function requireAdminUser() {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in first.');
  }
  if (!db) {
    throw new Error('Cloud Firestore is not configured.');
  }
  return user;
}

function handleSparkAdminError(err) {
  const code = err?.code || '';
  if (
    code === 'permission-denied' ||
    String(err?.message || '').includes('Missing or insufficient permissions')
  ) {
    return new Error(
      'Admin permission denied. Ensure your Firebase Auth UID is added under Firestore admins/{uid} and firestore.spark.rules is published.'
    );
  }
  return err instanceof Error ? err : new Error(String(err || 'Admin operation failed.'));
}

function roundToTwo(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAdminResultsCsv(rows = []) {
  const headers = [
    'Result ID',
    'User ID',
    'Student Name',
    'Email',
    'Certificate',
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
        r.id || r.attemptId,
        r.userId,
        r.studentName || '',
        r.studentEmail || '',
        r.courseTitle || r.courseId || r.certificationId || '',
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

  return csvLines.join('\n');
}

function sortMostRecent(items) {
  return [...items].sort((a, b) => {
    const tA =
      a.timestamp || a.submittedAt || a.startedAt || a.enrolledAt || a.updatedAt || a.createdAt || '';
    const tB =
      b.timestamp || b.submittedAt || b.startedAt || b.enrolledAt || b.updatedAt || b.createdAt || '';
    return String(tB).localeCompare(String(tA));
  });
}

async function writeSparkAuditLog(actorUser, action, targetType, targetId, metadata = {}) {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorId: actorUser.uid,
      actorEmail: actorUser.email || '',
      action,
      targetType,
      targetId,
      outcome: 'success',
      metadata,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Audit log failures should not block completed admin actions
  }
}

async function loadAdminDataSnapshot() {
  const [regSnap, enrSnap, auditSnap, catalog] = await Promise.all([
    getDocs(collection(db, 'registeredUsers')),
    getDocs(collection(db, 'enrolledUsers')),
    getDocs(collection(db, 'auditLogs')).catch(() => ({ docs: [] })),
    loadPublicCatalogFromJson(),
  ]);

  const registeredUsers = regSnap.docs.map((d) => flattenProfileRecord({ id: d.id, ...d.data() }));
  const regMap = new Map(registeredUsers.map((u) => [u.userId, u]));
  const courseTitleMap = new Map((catalog.courses || []).map((c) => [c.id, c.title]));

  const enrolledBase = enrSnap.docs.map((d) => flattenProfileRecord({ id: d.id, ...d.data() }));
  const perUserData = await Promise.all(
    enrolledBase.map(async (eu) => {
      const certsSnap = await getDocs(certificationsColRef(db, eu.userId));
      const perCertData = await Promise.all(
        certsSnap.docs.map(async (cDoc) => {
          const cData = { id: cDoc.id, ...cDoc.data() };
          const [enrT, attT, resT, payT] = await Promise.all([
            getDocs(certTestEnrollmentsColRef(db, eu.userId, cDoc.id)),
            getDocs(certAttemptsColRef(db, eu.userId, cDoc.id)),
            getDocs(certResultsColRef(db, eu.userId, cDoc.id)),
            getDocs(certPaymentsColRef(db, eu.userId, cDoc.id)),
          ]);
          return {
            cert: cData,
            testEnrollments: enrT.docs.map((d) => ({ id: d.id, ...d.data() })),
            attempts: attT.docs.map((d) => ({ id: d.id, ...d.data() })),
            results: resT.docs.map((d) => ({ id: d.id, ...d.data() })),
            payments: payT.docs.map((d) => ({ id: d.id, ...d.data() })),
          };
        })
      );
      return { eu, perCertData };
    })
  );

  const certifications = [];
  const subscriptions = [];
  const payments = [];
  const testEnrollments = [];
  const attempts = [];
  const results = [];
  const enrolledUsers = [];

  for (const { eu, perCertData } of perUserData) {
    const reg = regMap.get(eu.userId) || eu;
    const meta = {
      studentName: reg.fullName || eu.fullName || 'Student',
      studentEmail: reg.email || eu.email || '',
      studentMobile: reg.mobile || eu.mobile || '',
    };

    const userCertTitles = [];
    let userEnrolledTestsCount = 0;
    let userTestsTakenCount = 0;
    let userActiveSubs = 0;
    let userScoreSum = 0;

    for (const bundle of perCertData) {
      const c = bundle.cert;
      const certId = c.certificationId || c.courseId || c.id;
      const certTitle = c.certificationTitle || courseTitleMap.get(certId) || certId;
      userCertTitles.push(certTitle);
      certifications.push({ ...c, ...meta, certificationTitle: certTitle });

      if (c.subscription) {
        if (
          c.subscription.status === 'active' &&
          c.subscription.expiresAt &&
          new Date(c.subscription.expiresAt).getTime() > Date.now()
        ) {
          userActiveSubs += 1;
        }
        subscriptions.push({
          id: `${eu.userId}_${certId}`,
          userId: eu.userId,
          authUid: c.authUid || eu.authUid,
          courseId: certId,
          certificationId: certId,
          courseTitle: certTitle,
          planId: c.subscription.planId,
          planLabel: c.subscription.planLabel,
          status: c.subscription.status,
          expiresAt: c.subscription.expiresAt,
          updatedAt: c.subscription.updatedAt || c.updatedAt,
          ...meta,
        });
      }

      for (const p of bundle.payments) {
        payments.push({ ...p, courseTitle: p.courseTitle || certTitle, ...meta });
      }
      for (const te of bundle.testEnrollments) {
        userEnrolledTestsCount += 1;
        testEnrollments.push({ ...te, courseTitle: certTitle, ...meta });
      }
      for (const att of bundle.attempts) {
        attempts.push({ ...att, courseTitle: certTitle, ...meta });
      }
      for (const res of bundle.results) {
        userTestsTakenCount += 1;
        userScoreSum += Number(res.percentage || 0);
        results.push({ ...res, courseTitle: certTitle, ...meta });
      }
    }

    enrolledUsers.push({
      ...eu,
      fullName: meta.studentName,
      email: meta.studentEmail,
      mobile: meta.studentMobile,
      certificationsCount: perCertData.length,
      certificationTitles: userCertTitles,
      activeSubscriptionsCount: userActiveSubs,
      enrolledTestsCount: userEnrolledTestsCount,
      testsTakenCount: userTestsTakenCount,
      averageScore: userTestsTakenCount > 0 ? roundToTwo(userScoreSum / userTestsTakenCount) : 0,
    });
  }

  const auditLogs = sortMostRecent(auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })));

  return {
    catalog,
    registeredUsers: sortMostRecent(registeredUsers),
    enrolledUsers: sortMostRecent(enrolledUsers),
    certifications: sortMostRecent(certifications),
    subscriptions: sortMostRecent(subscriptions),
    payments: sortMostRecent(payments),
    testEnrollments: sortMostRecent(testEnrollments),
    attempts: sortMostRecent(attempts),
    results: sortMostRecent(results),
    auditLogs,
  };
}

export async function sparkGetAdminAnalytics() {
  try {
    requireAdminUser();
    const snap = await loadAdminDataSnapshot();
    const {
      catalog,
      registeredUsers,
      enrolledUsers,
      testEnrollments,
      attempts,
      results,
      auditLogs,
    } = snap;

    const publishedTests = (catalog.tests || []).filter((t) => t.status === 'published');
    const totalQuestions = publishedTests.reduce((s, t) => s + Number(t.questionCount || 0), 0);
    const completedAttempts = attempts.filter(
      (a) => a.status === 'submitted' || a.status === 'expired'
    ).length;
    const inProgressAttempts = attempts.filter((a) => a.status === 'in_progress').length;

    const avgScore =
      results.length > 0
        ? roundToTwo(results.reduce((s, r) => s + Number(r.percentage || 0), 0) / results.length)
        : 0;
    const passRate =
      results.length > 0
        ? roundToTwo((results.filter((r) => r.passed).length / results.length) * 100)
        : 0;

    const courseEnrollMap = new Map();
    for (const e of testEnrollments) {
      const cid = e.certificationId || e.courseId;
      courseEnrollMap.set(cid, (courseEnrollMap.get(cid) || 0) + 1);
    }
    const coursePopularity = (catalog.courses || []).map((c) => ({
      courseId: c.id,
      title: c.title,
      enrollments: courseEnrollMap.get(c.id) || 0,
    }));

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

    const dayBuckets = new Map();
    const bump = (iso, field) => {
      const day = String(iso || '').slice(0, 10);
      if (!day) return;
      const entry = dayBuckets.get(day) || {
        date: day,
        registrations: 0,
        enrollments: 0,
        completions: 0,
      };
      entry[field] += 1;
      dayBuckets.set(day, entry);
    };
    registeredUsers.forEach((u) => bump(u.createdAt, 'registrations'));
    testEnrollments.forEach((e) => bump(e.enrolledAt, 'enrollments'));
    results.forEach((r) => bump(r.submittedAt, 'completions'));

    const trends = [...dayBuckets.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
    const nonAdminStudents = registeredUsers.filter((u) => u.role !== 'admin');

    return {
      metrics: {
        totalStudents: nonAdminStudents.length,
        enrolledStudents: enrolledUsers.length,
        activeStudents: nonAdminStudents.filter((u) => u.accountStatus === 'active').length,
        totalCourses: (catalog.courses || []).length,
        totalModules: (catalog.modules || []).length,
        publishedTests: publishedTests.length,
        totalQuestions,
        totalEnrollments: testEnrollments.length,
        completedAttempts,
        inProgressAttempts,
        averageScore: avgScore,
        passPercentage: passRate,
      },
      coursePopularity,
      testPerformance,
      trends,
      recentResults: results.slice(0, 10),
      recentAuditLogs: auditLogs.slice(0, 10),
    };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkListAdminCollection(collectionName) {
  try {
    requireAdminUser();
    const snap = await loadAdminDataSnapshot();
    switch (collectionName) {
      case 'registeredUsers':
      case 'users':
        return { items: snap.registeredUsers };
      case 'enrolledUsers':
        return { items: snap.enrolledUsers };
      case 'testEnrollments':
      case 'enrollments':
        return { items: snap.testEnrollments };
      case 'subscriptions':
        return { items: snap.subscriptions };
      case 'payments':
        return { items: snap.payments };
      case 'attempts':
        return { items: snap.attempts };
      case 'results':
        return { items: snap.results };
      case 'auditLogs':
        return { items: snap.auditLogs };
      case 'categories':
        return { items: snap.catalog.categories || [] };
      case 'courses':
        return { items: snap.catalog.courses || [] };
      case 'modules':
        return { items: snap.catalog.modules || [] };
      case 'tests':
        return { items: snap.catalog.tests || [] };
      case 'testVersions':
      case 'contentImports':
        return { items: [] };
      default:
        throw new Error(`Unsupported collection "${collectionName}".`);
    }
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkGetAdminStudentDetails(userIdOrAuthUid) {
  try {
    requireAdminUser();
    const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
    if (!userId) {
      throw new Error(`Student "${userIdOrAuthUid}" not found.`);
    }

    const [regSnap, enrSnap, certsSnap, bookmarksSnap, catalog] = await Promise.all([
      getDoc(registeredUserRef(db, userId)),
      getDoc(enrolledUserRef(db, userId)),
      getDocs(certificationsColRef(db, userId)),
      getDocs(userBookmarksColRef(db, userId)),
      loadPublicCatalogFromJson(),
    ]);

    if (!regSnap.exists()) {
      throw new Error(`Student "${userId}" not found.`);
    }

    const courseTitleMap = new Map((catalog.courses || []).map((c) => [c.id, c.title]));
    const student = flattenProfileRecord({ id: regSnap.id, ...regSnap.data() });
    const enrolledSummary = enrSnap.exists()
      ? flattenProfileRecord({ id: enrSnap.id, ...enrSnap.data() })
      : null;

    const perCert = await Promise.all(
      certsSnap.docs.map(async (cDoc) => {
        const c = cDoc.data();
        const certId = c.certificationId || c.courseId || cDoc.id;
        const certTitle = c.certificationTitle || courseTitleMap.get(certId) || certId;
        const [paySnap, teSnap, attSnap, resSnap] = await Promise.all([
          getDocs(certPaymentsColRef(db, userId, cDoc.id)),
          getDocs(certTestEnrollmentsColRef(db, userId, cDoc.id)),
          getDocs(certAttemptsColRef(db, userId, cDoc.id)),
          getDocs(certResultsColRef(db, userId, cDoc.id)),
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
      student,
      enrolledSummary,
      certifications: perCert.map((x) => x.cert),
      payments: sortMostRecent(perCert.flatMap((x) => x.payments)),
      enrollments: sortMostRecent(perCert.flatMap((x) => x.enrollments)),
      attempts: sortMostRecent(perCert.flatMap((x) => x.attempts)),
      results: sortMostRecent(perCert.flatMap((x) => x.results)),
      bookmarks: sortMostRecent(bookmarksSnap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkUpdateStudentAccountStatus({ userId: rawUserId, accountStatus }) {
  try {
    const adminUser = requireAdminUser();
    if (!rawUserId || !['active', 'suspended'].includes(accountStatus)) {
      throw new Error('Valid userId and accountStatus are required.');
    }

    const userId = await resolveUserIdFromAuthUid(db, rawUserId);
    if (!userId) throw new Error('Student not found.');

    const adminUserId = await resolveUserIdFromAuthUid(db, adminUser.uid);
    if ((rawUserId === adminUser.uid || userId === adminUserId) && accountStatus === 'suspended') {
      throw new Error('You cannot suspend your own administrator account.');
    }

    const regRef = registeredUserRef(db, userId);
    const snap = await getDoc(regRef);
    if (!snap.exists()) throw new Error('Student not found.');

    const nowIso = new Date().toISOString();
    await updateDoc(regRef, { accountStatus, updatedAt: nowIso });

    const enrRef = enrolledUserRef(db, userId);
    const enrSnap = await getDoc(enrRef);
    if (enrSnap.exists()) {
      await updateDoc(enrRef, { accountStatus, updatedAt: nowIso });
    }

    await writeSparkAuditLog(adminUser, 'UPDATE_ACCOUNT_STATUS', 'registeredUsers', userId, {
      accountStatus,
    });

    return { ok: true, userId, accountStatus };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkUpdateEnrollmentStatus({
  userId,
  certificationId,
  testId,
  status,
}) {
  try {
    const adminUser = requireAdminUser();
    if (
      !userId ||
      !certificationId ||
      !testId ||
      !['enrolled', 'suspended', 'revoked', 'expired'].includes(status)
    ) {
      throw new Error('Valid userId, certificationId, testId, and status are required.');
    }

    const resolvedId = await resolveUserIdFromAuthUid(db, userId);
    if (!resolvedId) throw new Error('Student not found.');

    const ref = certTestEnrollmentRef(db, resolvedId, certificationId, testId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Enrollment record not found.');

    await updateDoc(ref, { status, updatedAt: new Date().toISOString() });

    await writeSparkAuditLog(
      adminUser,
      'UPDATE_ENROLLMENT_STATUS',
      'testEnrollments',
      `${resolvedId}_${testId}`,
      { status, certificationId }
    );

    return { ok: true, enrollmentId: `${resolvedId}_${testId}`, status };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkAdminManageSubscription({
  userId: rawUserId,
  courseId,
  planId = '6_months',
  action,
  reason = '',
}) {
  try {
    const adminUser = requireAdminUser();
    if (!rawUserId || !courseId || !['grant', 'revoke'].includes(action)) {
      throw new Error('Valid userId, courseId, and action are required.');
    }

    const userId = await resolveUserIdFromAuthUid(db, rawUserId);
    if (!userId) throw new Error(`Student "${rawUserId}" not found.`);

    const regSnap = await getDoc(registeredUserRef(db, userId));
    if (!regSnap.exists()) throw new Error(`Student "${userId}" not found.`);
    const regData = regSnap.data();

    const certRef = certificationRef(db, userId, courseId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (action === 'revoke') {
      const snap = await getDoc(certRef);
      if (!snap.exists() || !snap.data().subscription) {
        throw new Error('Subscription not found.');
      }
      const revokedSub = {
        ...snap.data().subscription,
        status: 'revoked',
        revokedAt: nowIso,
        revokedBy: adminUser.uid,
        reason: reason || 'Revoked by administrator',
        updatedAt: nowIso,
      };
      await updateDoc(certRef, { subscription: revokedSub, updatedAt: nowIso });
      await writeSparkAuditLog(
        adminUser,
        'ADMIN_REVOKE_SUBSCRIPTION',
        'certifications',
        `${userId}_${courseId}`,
        { userId, courseId, reason }
      );
      return { ok: true };
    }

    const catalog = await loadPublicCatalogFromJson();
    const course = (catalog.courses || []).find((c) => c.id === courseId) || {
      id: courseId,
      slug: courseId,
      title: courseId,
      requiredTestsCount: 0,
    };

    await ensureSparkEnrolledUserAndCert(db, {
      userId,
      authUid: regData.authUid,
      course,
      accessType: 'paid',
      nowIso,
    });

    const plan = ADMIN_PLANS[planId] || ADMIN_PLANS['6_months'];
    const certSnap = await getDoc(certRef);
    const existingSub = certSnap.exists() ? certSnap.data().subscription : null;

    let baseMs = nowMs;
    if (existingSub?.status === 'active' && existingSub?.expiresAt) {
      const expMs = new Date(existingSub.expiresAt).getTime();
      if (Number.isFinite(expMs) && expMs > nowMs) baseMs = expMs;
    }
    const expiresAt = new Date(baseMs + plan.durationDays * 86400000).toISOString();

    const updatedSub = {
      planId: plan.id,
      planLabel: plan.label,
      durationDays: plan.durationDays,
      status: 'active',
      currency: course.pricing?.currency || 'INR',
      amountPaid: 0,
      grantedByAdmin: adminUser.uid,
      reason: reason || 'Manual admin grant',
      activatedAt: existingSub?.activatedAt || nowIso,
      startedAt:
        existingSub?.status === 'active' && existingSub?.startedAt
          ? existingSub.startedAt
          : nowIso,
      expiresAt,
      updatedAt: nowIso,
    };

    await updateDoc(certRef, {
      accessType: 'paid',
      status: 'active',
      subscription: updatedSub,
      updatedAt: nowIso,
    });

    await writeSparkAuditLog(
      adminUser,
      'ADMIN_GRANT_SUBSCRIPTION',
      'certifications',
      `${userId}_${courseId}`,
      { userId, courseId, planId: plan.id, expiresAt, reason }
    );

    return { ok: true, subscription: updatedSub };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}

export async function sparkExportTestReport({ reportType = 'results', testId = null } = {}) {
  try {
    const adminUser = requireAdminUser();
    if (reportType === 'normalized_test_json') {
      throw new Error('Normalized JSON export requires Cloud Functions.');
    }

    const snap = await loadAdminDataSnapshot();
    const filteredResults = testId
      ? snap.results.filter((r) => r.testId === testId)
      : snap.results;

    const content = buildAdminResultsCsv(filteredResults);
    await writeSparkAuditLog(adminUser, 'EXPORT_CSV_REPORT', 'results', testId || 'all', {
      rowCount: filteredResults.length,
    });

    return {
      format: 'csv',
      filename: `exam-results-${testId || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`,
      content,
      rowCount: filteredResults.length,
    };
  } catch (err) {
    throw handleSparkAdminError(err);
  }
}
