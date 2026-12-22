import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function resolveCoursePricing(courseId, rootDir = process.cwd()) {
  const target = String(courseId || '').trim();
  if (!target) {
    throw httpError(400, 'Missing courseId.');
  }

  const indexPath = path.join(rootDir, 'public', 'certifications', 'index.json');
  if (!fs.existsSync(indexPath)) {
    throw httpError(500, 'Certification catalog index is missing.');
  }

  const indexJson = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const courses = Array.isArray(indexJson?.courses) ? indexJson.courses : [];

  for (const entry of courses) {
    if (!entry?.courseFile) continue;
    const rel = String(entry.courseFile).replace(/^\/+/, '');
    const coursePath = path.join(rootDir, 'public', rel);
    if (!fs.existsSync(coursePath)) continue;

    const courseData = JSON.parse(fs.readFileSync(coursePath, 'utf8'));
    if (
      courseData?.id === target ||
      courseData?.slug === target ||
      entry.id === target
    ) {
      const pricing = courseData.pricing || {};
      return {
        courseId: courseData.id || entry.id,
        slug: courseData.slug || courseData.id || entry.id,
        title: courseData.title || courseData.id || entry.id,
        currency: String(pricing.currency || 'INR').toUpperCase(),
        sixMonthPrice: Number(pricing.sixMonthPrice ?? 999),
        oneYearPrice: Number(pricing.oneYearPrice ?? 1699),
        requiresSubscription: pricing.requiresSubscription !== false,
      };
    }
  }

  throw httpError(404, `Certificate "${target}" was not found.`);
}

export function resolvePlanDetails(course, planId) {
  const plan = SUBSCRIPTION_PLANS[planId];
  if (!plan) {
    throw httpError(400, 'Invalid subscription plan. Choose "6_months" or "1_year".');
  }
  const amount = Number(course?.[plan.priceField] ?? plan.defaultPrice);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw httpError(400, 'Invalid certificate price configuration.');
  }
  const currency = String(course?.currency || 'INR').toUpperCase();
  return {
    planId: plan.id,
    planLabel: plan.label,
    durationDays: plan.durationDays,
    amount,
    amountSubunits: Math.round(amount * 100),
    currency,
  };
}

export async function createRazorpayOrderOnApi({
  keyId,
  keySecret,
  amountSubunits,
  currency = 'INR',
  receipt,
  notes = {},
  fetchImpl = globalThis.fetch,
}) {
  const trimmedKeyId = String(keyId || '').trim();
  const trimmedKeySecret = String(keySecret || '').trim();
  if (!trimmedKeyId || !trimmedKeySecret) {
    throw httpError(503, 'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.');
  }
  if (typeof fetchImpl !== 'function') {
    throw httpError(500, 'HTTP fetch client is unavailable.');
  }

  const authHeader = `Basic ${Buffer.from(`${trimmedKeyId}:${trimmedKeySecret}`).toString('base64')}`;
  const resp = await fetchImpl('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountSubunits,
      currency,
      receipt: String(receipt || '').slice(0, 40),
      notes,
    }),
  });

  if (!resp.ok) {
    let detail = '';
    try {
      const errJson = await resp.json();
      detail = errJson?.error?.description || errJson?.error?.reason || '';
    } catch {
      detail = '';
    }
    const baseMessage = detail ? `Razorpay error: ${detail}` : 'Unable to create Razorpay order.';
    const message =
      resp.status === 401
        ? `${baseMessage} Check that RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env match an active key pair in Razorpay Dashboard (Test Mode).`
        : baseMessage;
    throw httpError(502, message);
  }

  return resp.json();
}

export function verifyRazorpayPaymentSignature({
  orderId,
  paymentId,
  signature,
  keySecret,
}) {
  if (!orderId || !paymentId || !signature || !keySecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', String(keySecret))
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function calculateSubscriptionWindow(existingSubscription, durationDays, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  let baseMs = nowMs;
  let startedAt = nowIso;

  if (existingSubscription?.status === 'active' && existingSubscription?.expiresAt) {
    const existingExpMs = new Date(existingSubscription.expiresAt).getTime();
    if (Number.isFinite(existingExpMs) && existingExpMs > nowMs) {
      baseMs = existingExpMs;
      startedAt = existingSubscription.startedAt || nowIso;
    }
  }

  const expiresAt = new Date(baseMs + Number(durationDays || 180) * 86400000).toISOString();
  return { startedAt, expiresAt, updatedAt: nowIso };
}
