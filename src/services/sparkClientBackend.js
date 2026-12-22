import { getDoc, getDocs, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { loadPublicCatalogFromJson } from './catalogService';
import { evaluateSparkQuestion, scoreSparkAttempt } from '@/utils/sparkScoring';
import { isV2TestPayload, normalizeV2TestFileBundle } from '@/utils/quizV2Adapter';
import {
  allocateUserIdAndRegisterTx,
  attemptIndexRef,
  buildPersonalDetails,
  certAttemptRef,
  certAttemptResponseRef,
  certAttemptResponsesColRef,
  certAttemptsColRef,
  certificationRef,
  certificationsColRef,
  certPaymentRef,
  certPaymentsColRef,
  certResultRef,
  certResultsColRef,
  certTestEnrollmentRef,
  certTestEnrollmentsColRef,
  enrolledUserRef,
  ensureSparkEnrolledUserAndCert,
  flattenProfileRecord,
  paymentIndexRef,
  registeredUserRef,
  resolveAttemptLocation,
  resolvePaymentLocation,
  resolveUserIdFromAuthUid,
  userBookmarkRef,
  userBookmarksColRef,
} from '@/utils/firestorePaths';

const SPARK_PLANS = {
  '6_months': { id: '6_months', label: '6 Months', durationDays: 180 },
  '1_year': { id: '1_year', label: '1 Year', durationDays: 365 },
};

function testFilePriority(url = '') {
  const s = String(url).replaceAll('\\', '/');
  if (/\/domain-wise-practis[ec]-tests\//i.test(s)) return 0;
  if (/\/(?:all-domain-practis[ec]-tests|practice-tests)\//i.test(s)) return 1;
  return 2;
}

const fullTestJsonCache = new Map();

function requireUser() {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in first.');
  }
  if (!db) {
    throw new Error('Cloud Firestore is not configured.');
  }
  return user;
}

function handleSparkError(err) {
  const code = err?.code || '';
  if (
    code === 'permission-denied' ||
    String(err?.message || '').includes('Missing or insufficient permissions')
  ) {
    return new Error(
      'Firestore permission denied on Spark plan. Deploy firestore.spark.rules in Firebase Console -> Firestore -> Rules (or run: firebase deploy --config firebase.spark.json --only firestore:rules).'
    );
  }
  return err instanceof Error ? err : new Error(String(err || 'Operation failed.'));
}

function shuffleCopy(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortByDateDesc(items, field) {
  return [...items].sort((a, b) => {
    const ta = new Date(a?.[field] || 0).getTime();
    const tb = new Date(b?.[field] || 0).getTime();
    return tb - ta;
  });
}

async function resolveOrAllocateUserId(firebaseUser, extraInit = {}) {
  const cached = await resolveUserIdFromAuthUid(db, firebaseUser.uid);
  if (cached) return cached;
  const regDoc = await allocateUserIdAndRegisterTx(db, firebaseUser, extraInit);
  return regDoc.userId;
}

async function collectCertSubdocs(userId, colRefBuilder) {
  const certsSnap = await getDocs(certificationsColRef(db, userId));
  if (certsSnap.empty) return [];
  const snapshots = await Promise.all(
    certsSnap.docs.map((c) => getDocs(colRefBuilder(db, userId, c.id)))
  );
  return snapshots.flatMap((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

function formatCertificationSubscription(certData) {
  const sub = certData?.subscription;
  if (!sub) return null;
  const certificationId = certData.certificationId || certData.courseId;
  return {
    id: `${certData.userId}_${certificationId}`,
    userId: certData.userId,
    authUid: certData.authUid,
    courseId: certificationId,
    certificationId,
    courseTitle: certData.certificationTitle || certificationId,
    planId: sub.planId,
    planLabel: sub.planLabel,
    status: sub.status,
    paymentOrderId: sub.paymentOrderId || null,
    startedAt: sub.startedAt,
    expiresAt: sub.expiresAt,
    updatedAt: sub.updatedAt || certData.updatedAt,
  };
}

async function loadFullTestJsonById(testId, { forceRefresh = false } = {}) {
  if (!forceRefresh && fullTestJsonCache.has(testId)) {
    return fullTestJsonCache.get(testId);
  }
  const fetchOpts = forceRefresh ? { cache: 'no-store' } : undefined;
  const res = await fetch('/certifications/index.json', fetchOpts);
  if (!res.ok) throw new Error('Unable to load certification catalog index.');
  const indexJson = await res.json();

  for (const entry of indexJson?.courses || []) {
    let courseMeta = null;
    let modulesList = null;
    const orderedFiles = [...(entry.testFiles || [])].sort(
      (a, b) => testFilePriority(a) - testFilePriority(b) || String(a).localeCompare(String(b))
    );
    for (const fileUrl of orderedFiles) {
      const testRes = await fetch(fileUrl, fetchOpts);
      if (!testRes.ok) continue;
      const testData = await testRes.json();
      if (isV2TestPayload(testData)) {
        if (!courseMeta && entry.courseFile) {
          courseMeta = await fetch(entry.courseFile, fetchOpts)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
        }
        if (!modulesList && entry.modulesFile) {
          const modJson = await fetch(entry.modulesFile, fetchOpts)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          modulesList = modJson?.modules || [];
        }
      }
      const bundle = normalizeV2TestFileBundle(testData, {
        courseId: courseMeta?.id || entry.id,
        modules: modulesList || [],
        existingModuleCount: (modulesList || []).length,
        fileUrl,
      });
      if (bundle.modules.length > 0) {
        if (!modulesList) modulesList = [];
        for (const m of bundle.modules) {
          if (!modulesList.some((existing) => existing.id === m.id || existing.slug === m.slug)) {
            modulesList.push(m);
          }
        }
      }
      for (const normalized of [...bundle.tests, ...bundle.moduleDrills]) {
        if (normalized?.id) {
          fullTestJsonCache.set(normalized.id, normalized);
        }
      }
      if (fullTestJsonCache.has(testId)) {
        return fullTestJsonCache.get(testId);
      }
    }
  }
  throw new Error('Examination definition not found.');
}

async function getCourseFromCatalog(courseId) {
  const catalog = await loadPublicCatalogFromJson();
  return (
    catalog.courses.find((c) => c.id === courseId) || {
      id: courseId,
      slug: courseId,
      title: courseId,
      pricing: { currency: 'INR', sixMonthPrice: 999, oneYearPrice: 1699, requiresSubscription: true },
      requiredTestsCount: 0,
    }
  );
}

export async function sparkInitializeUserProfile(extraInit = {}) {
  try {
    const user = requireUser();
    const regDoc = await allocateUserIdAndRegisterTx(db, user, extraInit);
    return { profile: flattenProfileRecord(regDoc) };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkUpdateStudentProfile(payload) {
  try {
    const user = requireUser();
    const userId = await resolveOrAllocateUserId(user, { fullName: payload?.fullName });
    const regRef = registeredUserRef(db, userId);
    const snap = await getDoc(regRef);
    if (!snap.exists()) {
      await allocateUserIdAndRegisterTx(db, user, { fullName: payload?.fullName });
    }
    const existing = (await getDoc(regRef)).data();
    if (!existing.profileCompleted && !payload?.acceptedTerms) {
      throw new Error('You must accept the Terms & Conditions and Privacy Policy.');
    }

    const nowIso = new Date().toISOString();
    const updatedPd = buildPersonalDetails(
      {
        fullName: payload?.fullName || existing.personalDetails?.fullName || '',
        email: existing.personalDetails?.email || user.email || '',
        photoURL: existing.personalDetails?.photoURL || user.photoURL || '',
        mobile: payload?.mobile ?? '',
        organization: payload?.organization ?? '',
        educationQualification: payload?.educationQualification ?? '',
        experience: payload?.experience ?? '',
      },
      existing.personalDetails
    );

    const updates = {
      personalDetails: updatedPd,
      profileCompleted: Boolean(existing.acceptedTermsAt || payload?.acceptedTerms),
      acceptedTermsAt: existing.acceptedTermsAt || (payload?.acceptedTerms ? nowIso : null),
      updatedAt: nowIso,
    };
    await updateDoc(regRef, updates);

    // Mirror personalDetails to enrolledUsers/{userId} if the student is enrolled
    const enrRef = enrolledUserRef(db, userId);
    const enrSnap = await getDoc(enrRef);
    if (enrSnap.exists()) {
      await updateDoc(enrRef, {
        personalDetails: updatedPd,
        updatedAt: nowIso,
      });
    }

    return { profile: flattenProfileRecord({ ...existing, ...updates }) };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkCreateCoursePaymentOrder({ courseId, planId }) {
  try {
    const user = requireUser();
    const userId = await resolveOrAllocateUserId(user);
    const regSnap = await getDoc(registeredUserRef(db, userId));
    const regProfile = flattenProfileRecord(regSnap.exists() ? regSnap.data() : null);

    const plan = SPARK_PLANS[planId] || SPARK_PLANS['1_year'];
    const course = await getCourseFromCatalog(courseId);
    const amount =
      plan.id === '1_year'
        ? Number(course.pricing?.oneYearPrice ?? 1699)
        : Number(course.pricing?.sixMonthPrice ?? 999);

    const orderId = `sandbox_${userId}_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const paymentRecord = {
      id: orderId,
      orderId,
      userId,
      authUid: user.uid,
      userEmail: regProfile?.email || user.email || '',
      certificationId: courseId,
      courseId,
      certificationTitle: course.title,
      courseTitle: course.title,
      planId: plan.id,
      planLabel: plan.label,
      durationDays: plan.durationDays,
      amount,
      amountSubunits: amount * 100,
      currency: course.pricing?.currency || 'INR',
      status: 'created',
      mode: 'sandbox',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await Promise.all([
      setDoc(certPaymentRef(db, userId, courseId, orderId), paymentRecord),
      setDoc(paymentIndexRef(db, orderId), {
        orderId,
        userId,
        authUid: user.uid,
        certificationId: courseId,
        createdAt: nowIso,
      }),
    ]);

    return {
      order: {
        orderId,
        amount,
        amountSubunits: amount * 100,
        currency: paymentRecord.currency,
        courseId,
        courseTitle: course.title,
        planId: plan.id,
        planLabel: plan.label,
        mode: 'sandbox',
        keyId: null,
        prefill: {
          name: regProfile?.fullName || user.displayName || '',
          email: regProfile?.email || user.email || '',
        },
      },
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkVerifyCoursePayment({ orderId }) {
  try {
    const user = requireUser();
    const loc = await resolvePaymentLocation(db, orderId);
    if (!loc || loc.authUid !== user.uid) {
      throw new Error('Payment order not found or access denied.');
    }

    const { userId, certificationId } = loc;
    const payRef = certPaymentRef(db, userId, certificationId, orderId);
    const paySnap = await getDoc(payRef);
    if (!paySnap.exists()) {
      throw new Error('Payment order not found.');
    }
    const payment = paySnap.data();

    const course = await getCourseFromCatalog(certificationId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    await ensureSparkEnrolledUserAndCert(db, {
      userId,
      authUid: user.uid,
      course,
      accessType: 'paid',
      nowIso,
    });

    const certRef = certificationRef(db, userId, certificationId);
    const certSnap = await getDoc(certRef);
    const existingCert = certSnap.exists() ? certSnap.data() : {};
    const existingSub = existingCert.subscription || null;

    let baseMs = nowMs;
    if (existingSub?.status === 'active' && existingSub?.expiresAt) {
      const existingExpMs = new Date(existingSub.expiresAt).getTime();
      if (existingExpMs > nowMs) baseMs = existingExpMs;
    }

    const expiresAt = new Date(baseMs + Number(payment.durationDays || 180) * 86400000).toISOString();
    const subscriptionObj = {
      planId: payment.planId,
      planLabel: payment.planLabel,
      status: 'active',
      paymentOrderId: orderId,
      startedAt:
        existingSub?.status === 'active' && existingSub?.startedAt ? existingSub.startedAt : nowIso,
      expiresAt,
      updatedAt: nowIso,
    };

    await Promise.all([
      updateDoc(certRef, {
        accessType: 'paid',
        status: 'active',
        subscription: subscriptionObj,
        updatedAt: nowIso,
      }),
      updateDoc(payRef, {
        status: 'paid',
        paidAt: nowIso,
        updatedAt: nowIso,
      }),
    ]);

    return {
      subscription: formatCertificationSubscription({
        ...existingCert,
        userId,
        authUid: user.uid,
        certificationId,
        certificationTitle: payment.certificationTitle || course.title,
        subscription: subscriptionObj,
        updatedAt: nowIso,
      }),
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkPersistVerifiedRazorpayPayment({
  orderId,
  courseId,
  planId,
  planLabel,
  durationDays,
  amount,
  currency = 'INR',
  razorpayPaymentId,
}) {
  try {
    const user = requireUser();
    const userId = await resolveOrAllocateUserId(user);
    const course = await getCourseFromCatalog(courseId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    await ensureSparkEnrolledUserAndCert(db, {
      userId,
      authUid: user.uid,
      course,
      accessType: 'paid',
      nowIso,
    });

    const certRef = certificationRef(db, userId, course.id);
    const payRef = certPaymentRef(db, userId, course.id, orderId);
    const payIdxRef = paymentIndexRef(db, orderId);

    const [certSnap, paySnap] = await Promise.all([getDoc(certRef), getDoc(payRef)]);
    const existingCert = certSnap.exists() ? certSnap.data() : {};
    const existingPay = paySnap.exists() ? paySnap.data() : null;

    if (existingPay?.status === 'paid' && existingCert?.subscription) {
      return {
        verified: true,
        subscription: formatCertificationSubscription({
          ...existingCert,
          userId,
          authUid: user.uid,
          certificationId: course.id,
          certificationTitle: existingPay.certificationTitle || course.title,
          updatedAt: existingCert.updatedAt || nowIso,
        }),
      };
    }

    const existingSub = existingCert.subscription || null;
    let baseMs = nowMs;
    if (existingSub?.status === 'active' && existingSub?.expiresAt) {
      const existingExpMs = new Date(existingSub.expiresAt).getTime();
      if (existingExpMs > nowMs) baseMs = existingExpMs;
    }

    const effectiveDurationDays = Number(durationDays || SPARK_PLANS[planId]?.durationDays || 180);
    const effectivePlanLabel = planLabel || SPARK_PLANS[planId]?.label || '6 Months';
    const expiresAt = new Date(baseMs + effectiveDurationDays * 86400000).toISOString();
    const subscriptionObj = {
      planId,
      planLabel: effectivePlanLabel,
      status: 'active',
      paymentOrderId: orderId,
      razorpayPaymentId,
      startedAt:
        existingSub?.status === 'active' && existingSub?.startedAt ? existingSub.startedAt : nowIso,
      expiresAt,
      updatedAt: nowIso,
    };

    await Promise.all([
      updateDoc(certRef, {
        accessType: 'paid',
        status: 'active',
        subscription: subscriptionObj,
        updatedAt: nowIso,
      }),
      setDoc(
        payRef,
        {
          orderId,
          userId,
          authUid: user.uid,
          certificationId: course.id,
          certificationTitle: course.title,
          planId,
          planLabel: effectivePlanLabel,
          durationDays: effectiveDurationDays,
          amount: Number(amount || 0),
          amountSubunits: Math.round(Number(amount || 0) * 100),
          currency: String(currency || 'INR').toUpperCase(),
          mode: 'razorpay',
          razorpayPaymentId,
          status: 'paid',
          paidAt: nowIso,
          createdAt: existingPay?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      ),
      setDoc(
        payIdxRef,
        {
          orderId,
          userId,
          authUid: user.uid,
          certificationId: course.id,
          createdAt: nowIso,
        },
        { merge: true }
      ),
    ]);

    return {
      verified: true,
      subscription: formatCertificationSubscription({
        ...existingCert,
        userId,
        authUid: user.uid,
        certificationId: course.id,
        certificationTitle: course.title,
        subscription: subscriptionObj,
        updatedAt: nowIso,
      }),
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetUserSubscriptions() {
  try {
    const user = requireUser();
    const userId = await resolveUserIdFromAuthUid(db, user.uid);
    if (!userId) {
      return { subscriptions: [], payments: [] };
    }

    const certsSnap = await getDocs(certificationsColRef(db, userId));
    const subscriptions = certsSnap.docs
      .map((d) => formatCertificationSubscription(d.data()))
      .filter(Boolean);

    const payments = await collectCertSubdocs(userId, certPaymentsColRef);

    return {
      subscriptions: sortByDateDesc(subscriptions, 'updatedAt'),
      payments: sortByDateDesc(payments, 'createdAt'),
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetCourseSubscriptionStatus(courseId) {
  try {
    const user = requireUser();
    const userId = await resolveUserIdFromAuthUid(db, user.uid);
    if (!userId) {
      return { subscription: null, hasActiveSubscription: false };
    }

    const certSnap = await getDoc(certificationRef(db, userId, courseId));
    if (!certSnap.exists()) {
      return { subscription: null, hasActiveSubscription: false };
    }
    const sub = formatCertificationSubscription(certSnap.data());
    if (!sub) {
      return { subscription: null, hasActiveSubscription: false };
    }
    const active = sub.status === 'active' && new Date(sub.expiresAt).getTime() > Date.now();
    return { subscription: sub, hasActiveSubscription: active };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkEnrollInTest({ testId, acceptedInstructions }) {
  try {
    const user = requireUser();
    if (!acceptedInstructions) {
      throw new Error('Please accept the examination instructions before enrolling.');
    }

    const userId = await resolveOrAllocateUserId(user);
    const regSnap = await getDoc(registeredUserRef(db, userId));
    if (!regSnap.exists() || !regSnap.data().profileCompleted) {
      throw new Error('Complete student registration before enrolling in a test.');
    }

    const testJson = await loadFullTestJsonById(testId, { forceRefresh: true });
    if (testJson.isFree !== true) {
      const { hasActiveSubscription } = await sparkGetCourseSubscriptionStatus(testJson.courseId);
      if (!hasActiveSubscription) {
        throw new Error(
          'An active 6-month or 1-year certificate subscription is required to enroll.'
        );
      }
    }

    const course = await getCourseFromCatalog(testJson.courseId);
    const nowIso = new Date().toISOString();

    await ensureSparkEnrolledUserAndCert(db, {
      userId,
      authUid: user.uid,
      course,
      accessType: testJson.isFree === true ? 'free' : 'paid',
      nowIso,
    });

    const enrollRef = certTestEnrollmentRef(db, userId, testJson.courseId, testId);
    const existingSnap = await getDoc(enrollRef);
    if (existingSnap.exists()) {
      return { enrollment: { id: existingSnap.id, ...existingSnap.data() } };
    }

    const enrollment = {
      id: testId,
      enrollmentKey: `${userId}_${testId}`,
      userId,
      authUid: user.uid,
      certificationId: testJson.courseId,
      courseId: testJson.courseId,
      testId,
      testTitle: testJson.title,
      testType: testJson.type,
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
    await setDoc(enrollRef, enrollment);

    // Refresh enrolledTestsCount on certification doc
    const allEnrollSnap = await getDocs(certTestEnrollmentsColRef(db, userId, testJson.courseId));
    const certRef = certificationRef(db, userId, testJson.courseId);
    const certSnap = await getDoc(certRef);
    if (certSnap.exists()) {
      const prevProgress = certSnap.data().progress || {};
      await updateDoc(certRef, {
        progress: {
          ...prevProgress,
          enrolledTestsCount: allEnrollSnap.size,
        },
        updatedAt: nowIso,
      });
    }

    return { enrollment };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetEnrollmentStatus(testId) {
  try {
    const user = requireUser();
    const userId = await resolveUserIdFromAuthUid(db, user.uid);
    const testJson = await loadFullTestJsonById(testId, { forceRefresh: true });
    const { subscription, hasActiveSubscription } = await sparkGetCourseSubscriptionStatus(
      testJson.courseId
    );

    if (!userId) {
      return {
        enrollment: null,
        activeAttempt: null,
        latestResult: null,
        subscription,
        hasActiveSubscription,
      };
    }

    const [enrollSnap, attemptsSnap, resultsSnap] = await Promise.all([
      getDoc(certTestEnrollmentRef(db, userId, testJson.courseId, testId)),
      getDocs(certAttemptsColRef(db, userId, testJson.courseId)),
      getDocs(certResultsColRef(db, userId, testJson.courseId)),
    ]);

    const enrollment = enrollSnap.exists() ? { id: enrollSnap.id, ...enrollSnap.data() } : null;
    const testAttempts = attemptsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((a) => a.testId === testId);
    const activeAttempt =
      testAttempts.find(
        (a) =>
          a.status === 'in_progress' &&
          (!a.isTimed || !a.expiresAt || new Date(a.expiresAt).getTime() > Date.now())
      ) || null;

    const testResults = sortByDateDesc(
      resultsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.testId === testId),
      'submittedAt'
    );

    return {
      enrollment,
      activeAttempt,
      latestResult: testResults[0] || null,
      subscription,
      hasActiveSubscription,
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkStartTestAttempt({ testId, acceptedStartConfirmation }) {
  try {
    const user = requireUser();
    if (!acceptedStartConfirmation) {
      throw new Error('Please confirm before starting the examination.');
    }

    const userId = await resolveOrAllocateUserId(user);
    const testJson = await loadFullTestJsonById(testId, { forceRefresh: true });
    if (testJson.isFree !== true) {
      const { hasActiveSubscription } = await sparkGetCourseSubscriptionStatus(testJson.courseId);
      if (!hasActiveSubscription) {
        throw new Error('An active certificate subscription is required to start this test.');
      }
    }

    const enrollRef = certTestEnrollmentRef(db, userId, testJson.courseId, testId);
    const enrollSnap = await getDoc(enrollRef);
    if (!enrollSnap.exists() || enrollSnap.data().status !== 'enrolled') {
      throw new Error('Active test enrollment is required.');
    }
    const enrollment = enrollSnap.data();

    const { activeAttempt } = await sparkGetEnrollmentStatus(testId);
    if (activeAttempt) {
      return { attempt: activeAttempt };
    }

    const nextAttemptNum = (enrollment.attemptCount || 0) + 1;
    if (
      testJson.maxAttempts !== null &&
      testJson.maxAttempts !== undefined &&
      nextAttemptNum > testJson.maxAttempts
    ) {
      throw new Error('Maximum permitted attempts reached for this test.');
    }

    const rawQuestions = testJson.questions || [];
    const orderedQuestions = testJson.shuffleQuestions ? shuffleCopy(rawQuestions) : rawQuestions;
    const questionOrder = orderedQuestions.map((q) => q.id);
    const optionOrders = {};
    for (const q of orderedQuestions) {
      const baseOpts =
        Array.isArray(q.options) && q.options.length
          ? q.options
          : Array.isArray(q.wordBank)
          ? q.wordBank.map((w) => (typeof w === 'string' ? { id: w, text: w } : w))
          : null;
      if (Array.isArray(baseOpts) && baseOpts.length) {
        optionOrders[q.id] = (testJson.shuffleOptions ? shuffleCopy(baseOpts) : baseOpts).map(
          (o) => o.id
        );
      }
    }

    const nowMs = Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const expiresAt = testJson.isTimed
      ? new Date(nowMs + Number(testJson.durationMinutes || 30) * 60000).toISOString()
      : null;

    const attemptId = `att_${userId}_${nowMs}`;
    const attempt = {
      id: attemptId,
      userId,
      authUid: user.uid,
      certificationId: testJson.courseId,
      courseId: testJson.courseId,
      testId,
      testTitle: testJson.title,
      testType: testJson.type,
      contentVersion: testJson.contentVersion || 1,
      status: 'in_progress',
      attemptNumber: nextAttemptNum,
      isTimed: Boolean(testJson.isTimed),
      durationMinutes: Number(testJson.durationMinutes || 0),
      isInstantFeedback: testJson.feedbackMode === 'instant',
      allowReview: testJson.allowReview !== false,
      questionOrder,
      optionOrders,
      startedAt,
      expiresAt,
      submittedAt: null,
      updatedAt: startedAt,
    };

    await Promise.all([
      setDoc(certAttemptRef(db, userId, testJson.courseId, attemptId), attempt),
      setDoc(attemptIndexRef(db, attemptId), {
        attemptId,
        userId,
        authUid: user.uid,
        certificationId: testJson.courseId,
        testId,
        createdAt: startedAt,
      }),
      updateDoc(enrollRef, {
        attemptCount: nextAttemptNum,
        latestAttemptId: attemptId,
        updatedAt: startedAt,
      }),
    ]);

    return { attempt };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkResumeTestAttempt({ attemptId }) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Attempt not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const snap = await getDoc(certAttemptRef(db, loc.userId, loc.certificationId, attemptId));
    if (!snap.exists()) throw new Error('Attempt not found.');
    return { attempt: { id: snap.id, ...snap.data() } };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetAttemptQuestions({ attemptId }) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Attempt not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const attemptSnap = await getDoc(
      certAttemptRef(db, loc.userId, loc.certificationId, attemptId)
    );
    if (!attemptSnap.exists()) throw new Error('Attempt not found.');
    const attempt = { id: attemptSnap.id, ...attemptSnap.data() };
    if (attempt.status !== 'in_progress') {
      throw new Error('This attempt has already been submitted.');
    }

    const testJson = await loadFullTestJsonById(attempt.testId);
    const qMap = new Map((testJson.questions || []).map((q) => [q.id, q]));
    const order = attempt.questionOrder?.length ? attempt.questionOrder : [...qMap.keys()];

    const questions = order
      .map((qId) => qMap.get(qId))
      .filter(Boolean)
      .map((q) => {
        const optOrder = attempt.optionOrders?.[q.id];
        let options =
          Array.isArray(q.options) && q.options.length
            ? q.options
            : Array.isArray(q.wordBank)
            ? q.wordBank.map((w) => (typeof w === 'string' ? { id: w, text: w } : w))
            : null;
        if (Array.isArray(options) && Array.isArray(optOrder)) {
          const optMap = new Map(options.map((o) => [o.id, o]));
          options = optOrder.map((id) => optMap.get(id)).filter(Boolean);
        }
        const { correctAnswers, explanation: _exp, ...sanitized } = q;
        const isMultiSelect =
          q.type === 'multiple_choice' ||
          (q.type === 'google-doc-mcq' &&
            (Boolean(q.multiSelect) || (correctAnswers?.length || 0) > 1));
        return {
          ...sanitized,
          isMultiSelect,
          expectedAnswerCount: (correctAnswers || []).length,
          ...(options ? { options } : {}),
        };
      });

    const respSnap = await getDocs(
      certAttemptResponsesColRef(db, loc.userId, loc.certificationId, attemptId)
    );
    const responses = {};
    for (const d of respSnap.docs) {
      responses[d.id] = d.data();
    }

    return {
      attempt,
      questions,
      responses,
      serverTime: new Date().toISOString(),
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkSaveAttemptAnswers({
  attemptId,
  responses = [],
  finalizeQuestionId = null,
}) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Attempt not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const attemptSnap = await getDoc(
      certAttemptRef(db, loc.userId, loc.certificationId, attemptId)
    );
    if (!attemptSnap.exists()) throw new Error('Attempt not found.');
    const attempt = attemptSnap.data();
    if (attempt.status !== 'in_progress') throw new Error('Attempt already submitted.');
    if (attempt.isTimed && attempt.expiresAt && new Date(attempt.expiresAt).getTime() < Date.now()) {
      throw new Error('Examination time has expired.');
    }

    const nowIso = new Date().toISOString();
    let instantFeedback = null;
    const testJson = finalizeQuestionId ? await loadFullTestJsonById(attempt.testId) : null;

    for (const item of responses) {
      if (!item?.questionId) continue;
      const respRef = certAttemptResponseRef(
        db,
        loc.userId,
        loc.certificationId,
        attemptId,
        item.questionId
      );
      const isFinalizing = finalizeQuestionId === item.questionId;
      await setDoc(
        respRef,
        {
          questionId: item.questionId,
          answer: item.answer ?? null,
          markedForReview: Boolean(item.markedForReview),
          locked: Boolean(isFinalizing),
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (isFinalizing && testJson) {
        const question = (testJson.questions || []).find((q) => q.id === item.questionId);
        if (question) {
          const outcome = evaluateSparkQuestion({
            question,
            responsePayload: item,
            negativeMarkingEnabled: Boolean(testJson.negativeMarkingEnabled),
          });
          instantFeedback = {
            isCorrect: outcome.isCorrect,
            correctAnswers: outcome.correctAnswers,
            explanation: question.explanation || '',
            locked: true,
            references: question.references || [],
            referenceLink: question.referenceLink || question.refrenceLink || null,
          };
        }
      }
    }

    return {
      savedCount: responses.length,
      instantFeedback,
      serverTime: nowIso,
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkMarkQuestionForReview({ attemptId, questionId, markedForReview }) {
  return sparkSaveAttemptAnswers({
    attemptId,
    responses: [{ questionId, markedForReview }],
  });
}

export async function sparkSubmitTestAttempt({ attemptId }) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Attempt not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const { userId, certificationId } = loc;
    const resultRef = certResultRef(db, userId, certificationId, attemptId);
    const existingResultSnap = await getDoc(resultRef);
    if (existingResultSnap.exists()) {
      return { result: { id: existingResultSnap.id, ...existingResultSnap.data() } };
    }

    const attemptRef = certAttemptRef(db, userId, certificationId, attemptId);
    const attemptSnap = await getDoc(attemptRef);
    if (!attemptSnap.exists()) throw new Error('Attempt not found.');
    const attempt = attemptSnap.data();

    const [testJson, catalog, respSnap] = await Promise.all([
      loadFullTestJsonById(attempt.testId),
      loadPublicCatalogFromJson(),
      getDocs(certAttemptResponsesColRef(db, userId, certificationId, attemptId)),
    ]);

    const responsesByQuestionId = {};
    for (const d of respSnap.docs) {
      responsesByQuestionId[d.id] = d.data();
    }

    const moduleNamesById = Object.fromEntries(catalog.modules.map((m) => [m.id, m.title]));

    const scored = scoreSparkAttempt({
      questions: testJson.questions || [],
      responsesByQuestionId,
      passingPercentage: Number(testJson.passingPercentage ?? 70),
      negativeMarkingEnabled: Boolean(testJson.negativeMarkingEnabled),
      moduleNamesById,
    });

    const nowIso = new Date().toISOString();
    const startMs = new Date(attempt.startedAt).getTime();
    const timeTakenSeconds = Math.max(1, Math.round((Date.now() - startMs) / 1000));

    const resultRecord = {
      id: attemptId,
      attemptId,
      userId,
      authUid: user.uid,
      certificationId,
      courseId: certificationId,
      testId: attempt.testId,
      testTitle: testJson.title,
      testType: testJson.type,
      attemptNumber: attempt.attemptNumber || 1,
      isInstantFeedback: Boolean(attempt.isInstantFeedback),
      allowReview: testJson.allowReview !== false,
      feedbackMode: testJson.feedbackMode || 'afterSubmission',
      submissionReason:
        attempt.isTimed && attempt.expiresAt && new Date(attempt.expiresAt).getTime() <= Date.now()
          ? 'timer_expired'
          : 'manual_submit',
      timeTakenSeconds,
      submittedAt: nowIso,
      ...scored,
    };

    await setDoc(resultRef, resultRecord);
    await updateDoc(attemptRef, {
      status: 'submitted',
      submittedAt: nowIso,
      updatedAt: nowIso,
    });

    const enrollRef = certTestEnrollmentRef(db, userId, certificationId, attempt.testId);
    const enrollSnap = await getDoc(enrollRef);
    if (enrollSnap.exists()) {
      const prev = enrollSnap.data();
      const prevBest = prev.bestScore ?? 0;
      await updateDoc(enrollRef, {
        bestScore:
          prev.bestScore === null || prev.bestScore === undefined
            ? resultRecord.percentage
            : Math.max(prevBest, resultRecord.percentage),
        completed: true,
        isCompleted: true,
        completedAt: prev.completedAt || nowIso,
        latestAttemptId: attemptId,
        updatedAt: nowIso,
      });
    }

    // Recompute certification progress inside enrolledUsers/{userId}/certifications/{certificationId}
    const course = await getCourseFromCatalog(certificationId);
    const [allEnrollSnap, allCertResultsSnap] = await Promise.all([
      getDocs(certTestEnrollmentsColRef(db, userId, certificationId)),
      getDocs(certResultsColRef(db, userId, certificationId)),
    ]);

    const certResultsList = allCertResultsSnap.docs.map((d) => d.data());
    const completedIds = new Set(certResultsList.map((r) => r.testId));
    completedIds.add(attempt.testId);
    const totalReq = Number(course.requiredTestsCount || 1);
    const completedCount = completedIds.size;
    const avgCertScore = certResultsList.length
      ? Math.round(
          certResultsList.reduce((s, r) => s + Number(r.percentage || 0), 0) /
            certResultsList.length
        )
      : resultRecord.percentage;
    const bestCertScore = certResultsList.length
      ? Math.max(...certResultsList.map((r) => Number(r.percentage || 0)))
      : resultRecord.percentage;

    await updateDoc(certificationRef(db, userId, certificationId), {
      progress: {
        enrolledTestsCount: allEnrollSnap.size,
        completedRequiredTestsCount: completedCount,
        totalRequiredTestsCount: totalReq,
        completionPercentage:
          totalReq > 0 ? Math.min(100, Math.round((completedCount / totalReq) * 100)) : 0,
        averageScore: avgCertScore,
        bestScore: bestCertScore,
      },
      updatedAt: nowIso,
    });

    return { result: resultRecord };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetAttemptResult({ attemptId }) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Result not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const resSnap = await getDoc(certResultRef(db, loc.userId, loc.certificationId, attemptId));
    if (!resSnap.exists()) throw new Error('Result not found.');
    const result = { id: resSnap.id, ...resSnap.data() };

    const catalog = await loadPublicCatalogFromJson();
    const recommendedTests = catalog.tests
      .filter((t) => t.courseId === result.courseId && t.id !== result.testId)
      .slice(0, 4);

    return { result, recommendedTests };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetAnswerReview({ attemptId }) {
  try {
    const user = requireUser();
    const loc = await resolveAttemptLocation(db, attemptId);
    if (!loc) throw new Error('Result not found.');
    if (loc.authUid !== user.uid) throw new Error('Access denied.');

    const { result } = await sparkGetAttemptResult({ attemptId });
    if (!result.allowReview || result.feedbackMode === 'scoreOnly') {
      throw new Error('Answer review is disabled for this assessment.');
    }

    const [testJson, attemptSnap, bookmarksSnap] = await Promise.all([
      loadFullTestJsonById(result.testId),
      getDoc(certAttemptRef(db, loc.userId, loc.certificationId, attemptId)),
      getDocs(userBookmarksColRef(db, loc.userId)),
    ]);

    const bookmarkedIds = new Set(bookmarksSnap.docs.map((d) => d.data().questionId));
    const qMap = new Map((testJson.questions || []).map((q) => [q.id, q]));
    const outcomeMap = new Map((result.questionOutcomes || []).map((o) => [o.questionId, o]));
    const order =
      attemptSnap.exists() && attemptSnap.data().questionOrder?.length
        ? attemptSnap.data().questionOrder
        : [...qMap.keys()];

    const items = order
      .map((qId, index) => {
        const q = qMap.get(qId);
        const o = outcomeMap.get(qId);
        if (!q || !o) return null;
        return {
          number: index + 1,
          questionId: qId,
          type: q.type,
          status: o.status,
          marksEarned: o.marksEarned,
          topic: q.topic || 'General',
          bookmarked: bookmarkedIds.has(qId),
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
          references: q.references || [],
          question: q.question,
          options: q.options || null,
          blanks: q.blanks || null,
          wordBank: q.wordBank || null,
          leftItems: q.leftItems || null,
          rightItems: q.rightItems || null,
          studentAnswer: o.studentAnswer,
          correctAnswers: o.correctAnswers,
          explanation: q.explanation || '',
        };
      })
      .filter(Boolean);

    return { result, items };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkToggleBookmark({ attemptId, questionId }) {
  try {
    const user = requireUser();
    const userId = await resolveOrAllocateUserId(user);
    const bmRef = userBookmarkRef(db, userId, questionId);
    const existing = await getDoc(bmRef);
    if (existing.exists()) {
      await deleteDoc(bmRef);
      return { bookmarked: false };
    }

    let questionText = questionId;
    let topic = 'General';
    let testId = '';
    let testTitle = '';
    let certificationId = '';

    if (attemptId) {
      const loc = await resolveAttemptLocation(db, attemptId);
      if (loc && loc.authUid === user.uid) {
        certificationId = loc.certificationId;
        const attemptSnap = await getDoc(
          certAttemptRef(db, loc.userId, loc.certificationId, attemptId)
        );
        if (attemptSnap.exists()) {
          testId = attemptSnap.data().testId;
          testTitle = attemptSnap.data().testTitle || '';
          const testJson = await loadFullTestJsonById(testId, { forceRefresh: true });
          testTitle = testTitle || testJson.title || '';
          const q = (testJson.questions || []).find((item) => item.id === questionId);
          if (q) {
            questionText = q.question;
            topic = q.topic || 'General';
          }
        }
      }
    }

    await setDoc(bmRef, {
      id: questionId,
      userId,
      authUid: user.uid,
      certificationId,
      attemptId: attemptId || null,
      testId,
      testTitle,
      questionId,
      question: questionText,
      questionPreview: String(questionText || '').slice(0, 180),
      topic,
      createdAt: new Date().toISOString(),
    });
    return { bookmarked: true };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkGetStudentAnalytics() {
  try {
    const user = requireUser();
    const userId = await resolveUserIdFromAuthUid(db, user.uid);
    const catalog = await loadPublicCatalogFromJson();

    if (!userId) {
      return {
        summary: {
          enrolledTests: 0,
          completedTests: 0,
          pendingTests: 0,
          activeAttempts: 0,
          practiceCompleted: 0,
          mockCompleted: 0,
          averageScore: 0,
          bestScore: 0,
          totalLearningSeconds: 0,
        },
        activeAttempts: [],
        recentEnrollments: [],
        recentResults: [],
        courseProgress: [],
        performanceTrend: [],
        modulePerformance: [],
        topicPerformance: [],
        weakTopics: [],
        recommendedTests: catalog.tests.slice(0, 4),
      };
    }

    const [certsSnap, rawEnrollments, rawAttempts, rawResults] = await Promise.all([
      getDocs(certificationsColRef(db, userId)),
      collectCertSubdocs(userId, certTestEnrollmentsColRef),
      collectCertSubdocs(userId, certAttemptsColRef),
      collectCertSubdocs(userId, certResultsColRef),
    ]);

    const enrollments = sortByDateDesc(rawEnrollments, 'enrolledAt');
    const attempts = sortByDateDesc(rawAttempts, 'startedAt');
    const results = sortByDateDesc(rawResults, 'submittedAt');
    const courseProgress = certsSnap.docs.map((d) => {
      const c = d.data();
      const p = c.progress || {};
      return {
        courseId: c.certificationId || d.id,
        certificationId: c.certificationId || d.id,
        slug: c.certificationSlug || d.id,
        title: c.certificationTitle || d.id,
        completedRequiredTestsCount: p.completedRequiredTestsCount || 0,
        totalRequiredTestsCount: p.totalRequiredTestsCount || 0,
        completionPercentage: p.completionPercentage || 0,
      };
    });

    const activeAttempts = attempts.filter((a) => a.status === 'in_progress');
    const completedTests = enrollments.filter((e) => e.isCompleted || e.completed).length;
    const avgScore = results.length
      ? Math.round(results.reduce((s, r) => s + Number(r.percentage || 0), 0) / results.length)
      : 0;
    const bestScore = results.length
      ? Math.max(...results.map((r) => Number(r.percentage || 0)))
      : 0;
    const totalLearningSeconds = results.reduce((s, r) => s + Number(r.timeTakenSeconds || 0), 0);

    const enrolledTestIds = new Set(enrollments.map((e) => e.testId));
    const recommendedTests = catalog.tests.filter((t) => !enrolledTestIds.has(t.id)).slice(0, 4);

    const moduleMap = new Map();
    const topicMap = new Map();
    for (const r of results) {
      for (const m of r.moduleBreakdown || []) {
        if (!moduleMap.has(m.name)) moduleMap.set(m.name, { name: m.name, correct: 0, answered: 0 });
        const cur = moduleMap.get(m.name);
        cur.correct += Number(m.correct || 0);
        cur.answered += Number(m.answered || 0);
      }
      for (const t of r.topicBreakdown || []) {
        if (!topicMap.has(t.name)) topicMap.set(t.name, { name: t.name, correct: 0, answered: 0 });
        const cur = topicMap.get(t.name);
        cur.correct += Number(t.correct || 0);
        cur.answered += Number(t.answered || 0);
      }
    }

    const modulePerformance = [...moduleMap.values()].map((m) => ({
      name: m.name,
      accuracy: m.answered > 0 ? Math.round((m.correct / m.answered) * 100) : 0,
    }));
    const topicPerformance = [...topicMap.values()].map((t) => ({
      name: t.name,
      accuracy: t.answered > 0 ? Math.round((t.correct / t.answered) * 100) : 0,
    }));
    const weakTopics = topicPerformance.filter((t) => t.accuracy < 70);

    const performanceTrend = [...results]
      .reverse()
      .slice(-8)
      .map((r, idx) => ({
        date: r.submittedAt
          ? new Date(r.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          : `Run ${idx + 1}`,
        percentage: Number(r.percentage || 0),
        name: r.testTitle || r.testId,
      }));

    return {
      summary: {
        enrolledTests: enrollments.length,
        completedTests,
        pendingTests: Math.max(0, enrollments.length - completedTests),
        activeAttempts: activeAttempts.length,
        practiceCompleted: results.filter((r) => r.testType === 'practice').length,
        mockCompleted: results.filter((r) => r.testType === 'mock').length,
        averageScore: avgScore,
        bestScore,
        totalLearningSeconds,
      },
      activeAttempts,
      recentEnrollments: enrollments.slice(0, 5),
      recentResults: results.slice(0, 5),
      courseProgress,
      performanceTrend,
      modulePerformance,
      topicPerformance,
      weakTopics,
      recommendedTests,
    };
  } catch (err) {
    throw handleSparkError(err);
  }
}

export async function sparkLogExamIntegrityEvent() {
  return { ok: true };
}

export async function sparkGetServerTime() {
  return { serverTime: new Date().toISOString() };
}
