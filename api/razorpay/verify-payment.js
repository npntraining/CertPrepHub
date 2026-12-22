import {
  activateSubscriptionAdmin,
  readJsonBody,
  verifyRequestUser,
} from '../_lib/firebaseAdmin.js';
import {
  resolveCoursePricing,
  resolvePlanDetails,
  verifyRazorpayPaymentSignature,
} from '../_lib/razorpay.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keySecret) {
      res.status(503).json({
        error: 'RAZORPAY_KEY_SECRET is not configured in environment variables.',
      });
      return;
    }

    const user = await verifyRequestUser(req);
    const body = await readJsonBody(req);

    const orderId = String(body?.orderId || '').trim();
    const razorpayPaymentId = String(body?.razorpayPaymentId || '').trim();
    const razorpaySignature = String(body?.razorpaySignature || '').trim();

    if (!orderId || !razorpayPaymentId || !razorpaySignature) {
      res.status(400).json({
        error: 'Missing required payment verification fields (orderId, razorpayPaymentId, razorpaySignature).',
      });
      return;
    }

    const isValid = verifyRazorpayPaymentSignature({
      orderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
      keySecret,
    });

    if (!isValid) {
      res.status(403).json({
        error: 'Invalid Razorpay payment signature. Payment could not be verified.',
      });
      return;
    }

    const course = resolveCoursePricing(body?.courseId);
    const plan = resolvePlanDetails(course, body?.planId);

    if (user.adminDb) {
      const subscription = await activateSubscriptionAdmin(user.adminDb, {
        authUid: user.uid,
        orderId,
        course,
        plan,
        razorpayPaymentId,
      });

      res.status(200).json({
        verified: true,
        serverActivated: true,
        subscription,
      });
      return;
    }

    res.status(200).json({
      verified: true,
      serverActivated: false,
      orderId,
      courseId: course.courseId,
      courseTitle: course.title,
      planId: plan.planId,
      planLabel: plan.planLabel,
      durationDays: plan.durationDays,
      amount: plan.amount,
      currency: plan.currency,
      razorpayPaymentId,
    });
  } catch (err) {
    const code = Number(err?.statusCode) || 500;
    res.status(code).json({
      error: err?.message || 'Unable to verify Razorpay payment.',
    });
  }
}
