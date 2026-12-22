import crypto from 'node:crypto';
import { z } from 'zod';
import {
  AppError,
  enforceRateLimit,
  requireActiveAccount,
  requireAdmin,
  requireAuth,
} from '../middleware/authGuard.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import {
  certPaymentRef,
  certPaymentsColRef,
  certificationRef,
  certificationsColRef,
  ensureEnrolledUserAndCert,
  paymentIndexRef,
  resolvePaymentLocation,
  resolveUserIdForAuthUid,
} from '../utils/firestorePaths.js';

export const SUBSCRIPTION_PLANS = {
  '6_months': {
    id: '6_months',
    label: '6 Months',
    durationDays: 180,
    priceField: 'sixMonthPrice',
    defaultPrice: 999,
  },
  '1_year': {
    id: '1_year',
    label: '1 Year',
    durationDays: 365,
    priceField: 'oneYearPrice',
    defaultPrice: 1699,
  },
};

const createOrderSchema = z.object({
  courseId: z.string().min(2),
  planId: z.enum(['6_months', '1_year']),
});

const verifyPaymentSchema = z.object({
  orderId: z.string().min(4),
  razorpayPaymentId: z.string().min(2).optional(),
  razorpaySignature: z.string().min(2).optional(),
  sandboxConfirm: z.boolean().optional(),
});

const adminSubscriptionSchema = z.object({
  userId: z.string().min(2),
  courseId: z.string().min(2),
  planId: z.enum(['6_months', '1_year']).default('6_months'),
  action: z.enum(['grant', 'revoke']),
  reason: z.string().max(300).optional(),
});

export function isSubscriptionActive(sub, nowMs = Date.now()) {
  if (!sub || sub.status !== 'active' || !sub.expiresAt) return false;
  const expiryMs = new Date(sub.expiresAt).getTime();
  return Number.isFinite(expiryMs) && expiryMs > nowMs;
}

function formatSubscriptionRecord(certData) {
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
    durationDays: sub.durationDays,
    status: sub.status,
    currency: sub.currency || 'INR',
    amountPaid: sub.amountPaid,
    latestPaymentOrderId: sub.paymentOrderId || sub.latestPaymentOrderId || null,
    paymentOrderId: sub.paymentOrderId || sub.latestPaymentOrderId || null,
    latestPaymentId: sub.latestPaymentId || null,
    grantedByAdmin: sub.grantedByAdmin || null,
    reason: sub.reason || null,
    activatedAt: sub.activatedAt || sub.startedAt,
    startedAt: sub.startedAt,
    expiresAt: sub.expiresAt,
    updatedAt: sub.updatedAt || certData.updatedAt,
  };
}

export async function hasActiveCourseSubscription(db, idOrAuthUid, courseId, nowMs = Date.now()) {
  if (!idOrAuthUid || !courseId) return { active: false, subscription: null };
  const userId = await resolveUserIdForAuthUid(db, idOrAuthUid);
  if (!userId) return { active: false, subscription: null };
  const certSnap = await certificationRef(db, userId, courseId).get();
  if (!certSnap.exists) return { active: false, subscription: null };
  const sub = formatSubscriptionRecord(certSnap.data());
  if (!sub) return { active: false, subscription: null };
  return {
    active: isSubscriptionActive(sub, nowMs),
    subscription: sub,
  };
}

export function verifyRazorpaySignature({ orderId, paymentId, signature, secret }) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(rawBody, signatureHeader, webhookSecret) {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signatureHeader), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  return {
    keyId,
    keySecret,
    isLiveConfigured: Boolean(keyId && keySecret),
  };
}

export function resolvePlanAmount(course, planId) {
  const plan = SUBSCRIPTION_PLANS[planId];
  if (!plan) throw new AppError('invalid-argument', 'Invalid subscription plan.');
  const pricing = course?.pricing || {};
  const amount = Number(pricing[plan.priceField] ?? plan.defaultPrice);
  const currency = String(pricing.currency || 'INR').toUpperCase();
  return {
    plan,
    amount,
    amountSubunits: Math.round(amount * 100),
    currency,
  };
}

async function activateSubscriptionTx(
  db,
  {
    userId,
    authUid,
    userEmail = '',
    course,
    planId,
    orderId,
    paymentId,
    amount,
    currency,
    mode,
  }
) {
  const plan = SUBSCRIPTION_PLANS[planId];
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const courseId = course.id;
  const courseTitle = course.title;

  await ensureEnrolledUserAndCert(db, {
    userId,
    authUid,
    course,
    accessType: 'paid',
    nowIso,
  });

  const certRef = certificationRef(db, userId, courseId);
  const paymentRef = certPaymentRef(db, userId, courseId, orderId);

  const result = await db.runTransaction(async (tx) => {
    const [paySnap, certSnap] = await Promise.all([tx.get(paymentRef), tx.get(certRef)]);
    const paymentDoc = paySnap.exists ? paySnap.data() : null;
    const certData = certSnap.exists ? certSnap.data() : {};
    const existingSub = certData.subscription || null;

    if (paymentDoc && paymentDoc.status === 'paid' && existingSub) {
      return {
        alreadyProcessed: true,
        payment: paymentDoc,
        subscription: formatSubscriptionRecord(certData),
      };
    }

    const baseMs =
      existingSub && isSubscriptionActive(existingSub, nowMs)
        ? new Date(existingSub.expiresAt).getTime()
        : nowMs;
    const expiresAt = new Date(baseMs + plan.durationDays * 24 * 60 * 60 * 1000).toISOString();

    const updatedSubObj = {
      planId,
      planLabel: plan.label,
      durationDays: plan.durationDays,
      status: 'active',
      currency,
      amountPaid: amount,
      paymentOrderId: orderId,
      latestPaymentOrderId: orderId,
      latestPaymentId: paymentId,
      activatedAt: existingSub?.activatedAt || nowIso,
      startedAt:
        existingSub && isSubscriptionActive(existingSub, nowMs) ? existingSub.startedAt : nowIso,
      expiresAt,
      updatedAt: nowIso,
    };

    const updatedPayment = {
      ...(paymentDoc || {}),
      id: orderId,
      orderId,
      userId,
      authUid,
      userEmail,
      certificationId: courseId,
      courseId,
      certificationTitle: courseTitle,
      courseTitle,
      planId,
      planLabel: plan.label,
      amount,
      currency,
      mode,
      razorpayPaymentId: paymentId,
      status: 'paid',
      paidAt: nowIso,
      updatedAt: nowIso,
    };

    tx.update(certRef, {
      accessType: 'paid',
      status: 'active',
      subscription: updatedSubObj,
      updatedAt: nowIso,
    });
    tx.set(paymentRef, updatedPayment, { merge: true });

    return {
      alreadyProcessed: false,
      payment: updatedPayment,
      subscription: formatSubscriptionRecord({
        ...certData,
        userId,
        authUid,
        certificationId: courseId,
        certificationTitle: courseTitle,
        subscription: updatedSubObj,
        updatedAt: nowIso,
      }),
    };
  });

  if (!result.alreadyProcessed) {
    await recordAuditLog(db, {
      actorId: userId,
      actorEmail: userEmail,
      action: 'SUBSCRIPTION_ACTIVATED',
      targetType: 'certifications',
      targetId: `${userId}_${courseId}`,
      metadata: { courseId, planId, amount, currency, mode, orderId },
    });
  }

  return result;
}

export async function createCoursePaymentOrderHandler(
  db,
  authContext,
  rawData,
  { fetchImpl = globalThis.fetch } = {}
) {
  const user = requireAuth(authContext);
  await enforceRateLimit(db, `pay_order_${user.uid}`, { limit: 25, windowMs: 60000 });

  const parsed = createOrderSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid order request.');
  }

  const account = await requireActiveAccount(db, user.uid);
  if (!account.profileCompleted) {
    throw new AppError(
      'failed-precondition',
      'Please complete your student registration before purchasing a subscription.'
    );
  }
  const userId = account.userId;

  const { courseId, planId } = parsed.data;
  const courseSnap = await db.collection('courses').doc(courseId).get();
  if (!courseSnap.exists) {
    throw new AppError('not-found', 'Course not found.');
  }
  const course = courseSnap.data();
  if (course.isPublished === false) {
    throw new AppError('failed-precondition', 'This course is not currently published.');
  }

  const { plan, amount, amountSubunits, currency } = resolvePlanAmount(course, planId);
  const { keyId, keySecret, isLiveConfigured } = getRazorpayConfig();
  const nowIso = new Date().toISOString();

  let orderId;
  let mode;

  if (isLiveConfigured) {
    if (!fetchImpl) {
      throw new AppError('internal', 'HTTP client unavailable for Razorpay order creation.');
    }
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetchImpl('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountSubunits,
        currency,
        receipt: `sub_${userId}_${courseId.slice(0, 12)}_${Date.now()}`.slice(0, 40),
        notes: {
          userId,
          authUid: user.uid,
          courseId,
          planId,
        },
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Razorpay order API error:', resp.status, errText);
      throw new AppError('unavailable', 'Unable to initialize Razorpay payment order.');
    }
    const rzpOrder = await resp.json();
    orderId = rzpOrder.id;
    mode = 'razorpay';
  } else {
    orderId = `order_sandbox_${crypto.randomBytes(8).toString('hex')}`;
    mode = 'sandbox';
  }

  const paymentDoc = {
    id: orderId,
    orderId,
    userId,
    authUid: user.uid,
    userEmail: account.email || user.email,
    certificationId: courseId,
    courseId,
    certificationTitle: course.title,
    courseTitle: course.title,
    planId,
    planLabel: plan.label,
    durationDays: plan.durationDays,
    amount,
    amountSubunits,
    currency,
    mode,
    status: 'created',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await Promise.all([
    certPaymentRef(db, userId, courseId, orderId).set(paymentDoc),
    paymentIndexRef(db, orderId).set({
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
      amountSubunits,
      currency,
      planId,
      planLabel: plan.label,
      courseId,
      courseTitle: course.title,
      mode,
      keyId: isLiveConfigured ? keyId : null,
      prefill: {
        name: account.fullName || user.displayName || '',
        email: account.email || user.email || '',
        contact: account.mobile || '',
      },
    },
  };
}

export async function verifyCoursePaymentHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const account = await requireActiveAccount(db, user.uid);

  const parsed = verifyPaymentSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid payment payload.');
  }

  const { orderId, razorpayPaymentId, razorpaySignature, sandboxConfirm } = parsed.data;
  const loc = await resolvePaymentLocation(db, orderId);
  if (!loc) {
    throw new AppError('not-found', 'Payment order not found.');
  }
  if (loc.authUid !== user.uid && loc.userId !== account.userId) {
    throw new AppError('permission-denied', 'You do not own this payment order.');
  }

  const paymentSnap = await certPaymentRef(db, loc.userId, loc.certificationId, orderId).get();
  if (!paymentSnap.exists) {
    throw new AppError('not-found', 'Payment order not found.');
  }
  const payment = paymentSnap.data();

  const { keySecret, isLiveConfigured } = getRazorpayConfig();

  let verifiedPaymentId;
  if (payment.mode === 'razorpay' || isLiveConfigured) {
    if (!razorpayPaymentId || !razorpaySignature) {
      throw new AppError('invalid-argument', 'Missing Razorpay payment ID or signature.');
    }
    const validSig = verifyRazorpaySignature({
      orderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
      secret: keySecret,
    });
    if (!validSig) {
      throw new AppError('permission-denied', 'Invalid Razorpay payment signature.');
    }
    verifiedPaymentId = razorpayPaymentId;
  } else {
    if (!sandboxConfirm) {
      throw new AppError('invalid-argument', 'Sandbox confirmation flag is required.');
    }
    verifiedPaymentId = `pay_sandbox_${crypto.randomBytes(6).toString('hex')}`;
  }

  const courseSnap = await db.collection('courses').doc(payment.courseId).get();
  const course = courseSnap.exists
    ? courseSnap.data()
    : { id: payment.courseId, slug: payment.courseId, title: payment.courseTitle };

  const activated = await activateSubscriptionTx(db, {
    userId: loc.userId,
    authUid: user.uid,
    userEmail: account.email || user.email,
    course,
    planId: payment.planId,
    orderId,
    paymentId: verifiedPaymentId,
    amount: payment.amount,
    currency: payment.currency,
    mode: payment.mode,
  });

  return {
    subscription: activated.subscription,
    payment: activated.payment,
    alreadyProcessed: activated.alreadyProcessed,
  };
}

export async function handleRazorpayWebhookEvent(db, rawBody, signatureHeader, webhookSecret) {
  if (!verifyRazorpayWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    throw new AppError('permission-denied', 'Invalid Razorpay webhook signature.');
  }

  const event = typeof rawBody === 'string' ? JSON.parse(rawBody) : JSON.parse(rawBody.toString('utf8'));
  const eventName = event?.event || '';
  if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
    return { ignored: true, event: eventName };
  }

  const paymentEntity = event?.payload?.payment?.entity;
  const orderId = paymentEntity?.order_id || event?.payload?.order?.entity?.id;
  const paymentId = paymentEntity?.id || `webhook_${orderId}`;
  if (!orderId) {
    return { ignored: true, reason: 'missing_order_id' };
  }

  const loc = await resolvePaymentLocation(db, orderId);
  if (!loc) {
    return { ignored: true, reason: 'order_not_found' };
  }

  const paymentSnap = await certPaymentRef(db, loc.userId, loc.certificationId, orderId).get();
  if (!paymentSnap.exists) {
    return { ignored: true, reason: 'order_not_found' };
  }
  const payment = paymentSnap.data();

  const courseSnap = await db.collection('courses').doc(payment.courseId).get();
  const course = courseSnap.exists
    ? courseSnap.data()
    : { id: payment.courseId, slug: payment.courseId, title: payment.courseTitle };

  const activated = await activateSubscriptionTx(db, {
    userId: payment.userId,
    authUid: payment.authUid || loc.authUid,
    userEmail: payment.userEmail,
    course,
    planId: payment.planId,
    orderId,
    paymentId,
    amount: payment.amount,
    currency: payment.currency,
    mode: 'razorpay',
  });

  return { ok: true, subscriptionId: activated.subscription.id };
}

export async function getUserSubscriptionsHandler(db, authContext) {
  const user = requireAuth(authContext);
  const userId = await resolveUserIdForAuthUid(db, user.uid);
  if (!userId) {
    return { subscriptions: [], payments: [] };
  }

  const certsSnap = await certificationsColRef(db, userId).get();
  const nowMs = Date.now();

  const subscriptions = certsSnap.docs
    .map((d) => formatSubscriptionRecord(d.data()))
    .filter(Boolean)
    .map((s) => ({
      ...s,
      isActive: isSubscriptionActive(s, nowMs),
    }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const paymentSnaps = await Promise.all(
    certsSnap.docs.map((c) => certPaymentsColRef(db, userId, c.id).get())
  );
  const payments = paymentSnaps
    .flatMap((snap) => snap.docs.map((d) => d.data()))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return { subscriptions, payments };
}

export async function getCourseSubscriptionStatusHandler(db, authContext, rawData) {
  const user = requireAuth(authContext);
  const courseId = rawData?.courseId;
  if (!courseId || typeof courseId !== 'string') {
    throw new AppError('invalid-argument', 'courseId is required.');
  }
  const { active, subscription } = await hasActiveCourseSubscription(db, user.uid, courseId);
  return { hasActiveSubscription: active, subscription };
}

export async function adminManageSubscriptionHandler(db, authContext, rawData) {
  const admin = requireAdmin(authContext);
  const parsed = adminSubscriptionSchema.safeParse(rawData || {});
  if (!parsed.success) {
    throw new AppError('invalid-argument', parsed.error.issues[0]?.message || 'Invalid request.');
  }

  const { userId: rawUserId, courseId, planId, action, reason = '' } = parsed.data;
  const userId = await resolveUserIdForAuthUid(db, rawUserId);
  if (!userId) {
    throw new AppError('not-found', `Student "${rawUserId}" not found.`);
  }

  const certRef = certificationRef(db, userId, courseId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const subId = `${userId}_${courseId}`;

  if (action === 'revoke') {
    const snap = await certRef.get();
    if (!snap.exists || !snap.data().subscription) {
      throw new AppError('not-found', 'Subscription not found.');
    }
    const existingCert = snap.data();
    const revokedSub = {
      ...existingCert.subscription,
      status: 'revoked',
      revokedAt: nowIso,
      revokedBy: admin.uid,
      reason,
      updatedAt: nowIso,
    };
    await certRef.update({
      subscription: revokedSub,
      updatedAt: nowIso,
    });
    await recordAuditLog(db, {
      actorId: admin.uid,
      actorEmail: admin.email,
      action: 'ADMIN_REVOKE_SUBSCRIPTION',
      targetType: 'certifications',
      targetId: subId,
      metadata: { userId, courseId, reason },
    });
    return {
      ok: true,
      subscription: formatSubscriptionRecord({ ...existingCert, subscription: revokedSub, updatedAt: nowIso }),
    };
  }

  const courseSnap = await db.collection('courses').doc(courseId).get();
  if (!courseSnap.exists) {
    throw new AppError('not-found', 'Course not found.');
  }
  const course = courseSnap.data();

  await ensureEnrolledUserAndCert(db, {
    userId,
    course,
    accessType: 'paid',
    nowIso,
  });

  const plan = SUBSCRIPTION_PLANS[planId];
  const existingSnap = await certRef.get();
  const existingCert = existingSnap.exists ? existingSnap.data() : {};
  const existing = existingCert.subscription || null;
  const baseMs =
    existing && isSubscriptionActive(existing, nowMs)
      ? new Date(existing.expiresAt).getTime()
      : nowMs;
  const expiresAt = new Date(baseMs + plan.durationDays * 24 * 60 * 60 * 1000).toISOString();

  const updatedSubObj = {
    planId,
    planLabel: plan.label,
    durationDays: plan.durationDays,
    status: 'active',
    currency: course.pricing?.currency || 'INR',
    amountPaid: 0,
    grantedByAdmin: admin.uid,
    reason: reason || 'Admin granted',
    activatedAt: existing?.activatedAt || nowIso,
    startedAt: existing && isSubscriptionActive(existing, nowMs) ? existing.startedAt : nowIso,
    expiresAt,
    updatedAt: nowIso,
  };

  await certRef.update({
    accessType: 'paid',
    status: 'active',
    subscription: updatedSubObj,
    updatedAt: nowIso,
  });

  await recordAuditLog(db, {
    actorId: admin.uid,
    actorEmail: admin.email,
    action: 'ADMIN_GRANT_SUBSCRIPTION',
    targetType: 'certifications',
    targetId: subId,
    metadata: { userId, courseId, planId, expiresAt, reason },
  });

  return {
    ok: true,
    subscription: formatSubscriptionRecord({
      ...existingCert,
      userId,
      certificationId: courseId,
      certificationTitle: course.title,
      subscription: updatedSubObj,
      updatedAt: nowIso,
    }),
  };
}
