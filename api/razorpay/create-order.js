import {
  readJsonBody,
  savePendingOrderAdmin,
  verifyRequestUser,
} from '../_lib/firebaseAdmin.js';
import {
  createRazorpayOrderOnApi,
  resolveCoursePricing,
  resolvePlanDetails,
} from '../_lib/razorpay.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      res.status(503).json({
        error:
          'Razorpay keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured in environment variables.',
      });
      return;
    }

    const user = await verifyRequestUser(req);
    const body = await readJsonBody(req);
    const course = resolveCoursePricing(body?.courseId);
    const plan = resolvePlanDetails(course, body?.planId);

    const receipt = `cph_${Date.now().toString(36)}_${user.uid.slice(0, 8)}`;
    const rzpOrder = await createRazorpayOrderOnApi({
      keyId,
      keySecret,
      amountSubunits: plan.amountSubunits,
      currency: plan.currency,
      receipt,
      notes: {
        courseId: course.courseId,
        planId: plan.planId,
        authUid: user.uid,
      },
    });

    if (user.adminDb) {
      await savePendingOrderAdmin(user.adminDb, {
        authUid: user.uid,
        course,
        plan,
        orderId: rzpOrder.id,
      });
    }

    res.status(200).json({
      order: {
        orderId: rzpOrder.id,
        amount: plan.amount,
        amountSubunits: plan.amountSubunits,
        currency: plan.currency,
        courseId: course.courseId,
        courseTitle: course.title,
        planId: plan.planId,
        planLabel: plan.planLabel,
        durationDays: plan.durationDays,
        mode: 'razorpay',
        keyId,
        prefill: {
          name: user.name || '',
          email: user.email || '',
        },
      },
    });
  } catch (err) {
    const code = Number(err?.statusCode) || 500;
    res.status(code).json({
      error: err?.message || 'Unable to create Razorpay order.',
    });
  }
}
