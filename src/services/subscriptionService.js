import { httpsCallable } from 'firebase/functions';
import { getDocs } from 'firebase/firestore';
import { auth, db, functions, isFirebaseConfigured, isSparkMode } from '@/config/firebase';
import {
  certPaymentsColRef,
  certificationsColRef,
  resolveUserIdFromAuthUid,
} from '@/utils/firestorePaths';
import {
  sparkCreateCoursePaymentOrder,
  sparkGetCourseSubscriptionStatus,
  sparkGetUserSubscriptions,
  sparkPersistVerifiedRazorpayPayment,
  sparkVerifyCoursePayment,
} from './sparkClientBackend';
import { sparkAdminManageSubscription } from './sparkAdminBackend';

const paymentApiBase = String(import.meta.env.VITE_PAYMENT_API_BASE || '')
  .trim()
  .replace(/\/+$/, '');

async function callPaymentApi(endpoint, payload = {}) {
  if (!auth?.currentUser) {
    throw new Error('Please sign in to continue with payment.');
  }
  const idToken = await auth.currentUser.getIdToken();
  const resp = await fetch(`${paymentApiBase}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  let data = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    throw new Error(data?.error || `Payment API request failed (${resp.status}).`);
  }
  return data;
}

function callFn(name, payload = {}) {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Firebase Functions are not configured.');
  }
  return httpsCallable(functions, name)(payload).then((res) => res.data);
}

function sortDesc(items, field) {
  return [...items].sort((a, b) => new Date(b?.[field] || 0).getTime() - new Date(a?.[field] || 0).getTime());
}

export function createCoursePaymentOrder({ courseId, planId }) {
  if (paymentApiBase) {
    return callPaymentApi('/razorpay/create-order', { courseId, planId });
  }
  if (isSparkMode) return sparkCreateCoursePaymentOrder({ courseId, planId });
  return callFn('createCoursePaymentOrder', { courseId, planId });
}

export async function verifyCoursePayment(payload) {
  if (paymentApiBase && !payload?.sandboxConfirm) {
    const res = await callPaymentApi('/razorpay/verify-payment', payload);
    if (res?.verified && !res?.serverActivated && isSparkMode) {
      return sparkPersistVerifiedRazorpayPayment(res);
    }
    return res;
  }
  if (isSparkMode) return sparkVerifyCoursePayment(payload);
  return callFn('verifyCoursePayment', payload);
}

export function getUserSubscriptions() {
  if (isSparkMode) return sparkGetUserSubscriptions();
  return callFn('getUserSubscriptions', {});
}

export function getCourseSubscriptionStatus(courseId) {
  if (isSparkMode) return sparkGetCourseSubscriptionStatus(courseId);
  return callFn('getCourseSubscriptionStatus', { courseId });
}

export function adminManageSubscription(payload) {
  if (isSparkMode) return sparkAdminManageSubscription(payload);
  return callFn('adminManageSubscription', payload);
}

export async function fetchUserSubscriptions(userIdOrAuthUid) {
  if (!db || !userIdOrAuthUid) return [];
  const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
  if (!userId) return [];
  const snap = await getDocs(certificationsColRef(db, userId));
  const items = snap.docs
    .map((d) => {
      const c = d.data();
      if (!c.subscription) return null;
      const certificationId = c.certificationId || c.courseId || d.id;
      return {
        id: `${userId}_${certificationId}`,
        userId,
        authUid: c.authUid,
        courseId: certificationId,
        certificationId,
        courseTitle: c.certificationTitle || certificationId,
        planId: c.subscription.planId,
        planLabel: c.subscription.planLabel,
        status: c.subscription.status,
        paymentOrderId: c.subscription.paymentOrderId || null,
        startedAt: c.subscription.startedAt,
        expiresAt: c.subscription.expiresAt,
        updatedAt: c.subscription.updatedAt || c.updatedAt,
      };
    })
    .filter(Boolean);
  return sortDesc(items, 'updatedAt');
}

export async function fetchUserPayments(userIdOrAuthUid) {
  if (!db || !userIdOrAuthUid) return [];
  const userId = await resolveUserIdFromAuthUid(db, userIdOrAuthUid);
  if (!userId) return [];
  const certsSnap = await getDocs(certificationsColRef(db, userId));
  if (certsSnap.empty) return [];
  const snaps = await Promise.all(
    certsSnap.docs.map((c) => getDocs(certPaymentsColRef(db, userId, c.id)))
  );
  const items = snaps.flatMap((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
  return sortDesc(items, 'createdAt');
}

export function getCoursePricing(course) {
  const pricing = course?.pricing || {};
  const sixMonthPrice = Number(pricing.sixMonthPrice ?? 999);
  const oneYearPrice = Number(pricing.oneYearPrice ?? 1699);
  const currency = pricing.currency || 'INR';
  const requiresSubscription = pricing.requiresSubscription !== false;
  const savingsPct = Math.max(
    0,
    Math.round((1 - oneYearPrice / (sixMonthPrice * 2)) * 100)
  );
  return {
    currency,
    sixMonthPrice,
    oneYearPrice,
    requiresSubscription,
    savingsPct,
  };
}

export function formatInr(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function isSubscriptionCurrentlyActive(sub) {
  if (!sub || sub.status !== 'active' || !sub.expiresAt) return false;
  return new Date(sub.expiresAt).getTime() > Date.now();
}

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
