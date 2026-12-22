import { calculateSubscriptionWindow } from './razorpay.js';

let cachedAdmin = null;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parseServiceAccountFromEnv() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson && rawJson.trim()) {
    try {
      return JSON.parse(rawJson);
    } catch {
      throw httpError(500, 'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export async function getAdminServices() {
  if (cachedAdmin) return cachedAdmin;

  const serviceAccount = parseServiceAccountFromEnv();
  if (!serviceAccount) {
    return null;
  }

  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  const { getFirestore } = await import('firebase-admin/firestore');

  const app = getApps().length
    ? getApps()[0]
    : initializeApp({ credential: cert(serviceAccount) });

  cachedAdmin = {
    adminAuth: getAuth(app),
    adminDb: getFirestore(app),
  };
  return cachedAdmin;
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(httpError(400, 'Invalid JSON request body.'));
      }
    });
    req.on('error', () => reject(httpError(400, 'Unable to read request body.')));
  });
}

export async function verifyRequestUser(req) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    throw httpError(401, 'Missing Authorization Bearer token. Please sign in.');
  }
  const idToken = match[1].trim();

  const admin = await getAdminServices();
  if (admin) {
    try {
      const decoded = await admin.adminAuth.verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: decoded.email || '',
        name: decoded.name || '',
        adminDb: admin.adminDb,
      };
    } catch {
      throw httpError(401, 'Invalid or expired Firebase session token.');
    }
  }

  // Lightweight Firebase ID token verification for local testing without service account JSON
  const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_WEB_API_KEY || '';
  if (!apiKey) {
    throw httpError(
      503,
      'Configure FIREBASE_SERVICE_ACCOUNT_JSON or VITE_FIREBASE_API_KEY to verify authenticated users.'
    );
  }

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!resp.ok) {
    throw httpError(401, 'Invalid or expired Firebase session token.');
  }

  const data = await resp.json();
  const user = data?.users?.[0];
  if (!user?.localId) {
    throw httpError(401, 'Unable to resolve authenticated Firebase user.');
  }

  return {
    uid: user.localId,
    email: user.email || '',
    name: user.displayName || '',
    adminDb: null,
  };
}

export async function savePendingOrderAdmin(adminDb, { authUid, course, plan, orderId }) {
  const indexSnap = await adminDb.collection('authUidIndex').doc(authUid).get();
  if (!indexSnap.exists) {
    throw httpError(400, 'Please complete student registration before subscribing.');
  }
  const userId = indexSnap.data().userId;
  const nowIso = new Date().toISOString();

  const payRef = adminDb
    .collection('enrolledUsers')
    .doc(userId)
    .collection('certifications')
    .doc(course.courseId)
    .collection('payments')
    .doc(orderId);

  await Promise.all([
    payRef.set(
      {
        orderId,
        userId,
        authUid,
        certificationId: course.courseId,
        certificationTitle: course.title,
        planId: plan.planId,
        planLabel: plan.planLabel,
        durationDays: plan.durationDays,
        amount: plan.amount,
        amountSubunits: plan.amountSubunits,
        currency: plan.currency,
        mode: 'razorpay',
        status: 'created',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    adminDb
      .collection('paymentIndex')
      .doc(orderId)
      .set(
        {
          orderId,
          userId,
          authUid,
          certificationId: course.courseId,
          createdAt: nowIso,
        },
        { merge: true }
      ),
  ]);
}

export async function activateSubscriptionAdmin(
  adminDb,
  { authUid, orderId, course, plan, razorpayPaymentId }
) {
  const indexSnap = await adminDb.collection('authUidIndex').doc(authUid).get();
  if (!indexSnap.exists) {
    throw httpError(400, 'Student profile record not found.');
  }
  const userId = indexSnap.data().userId;

  const regRef = adminDb.collection('registeredUsers').doc(userId);
  const enrRef = adminDb.collection('enrolledUsers').doc(userId);
  const certRef = enrRef.collection('certifications').doc(course.courseId);
  const payRef = certRef.collection('payments').doc(orderId);
  const payIdxRef = adminDb.collection('paymentIndex').doc(orderId);

  return adminDb.runTransaction(async (tx) => {
    const [regSnap, enrSnap, certSnap, paySnap] = await Promise.all([
      tx.get(regRef),
      tx.get(enrRef),
      tx.get(certRef),
      tx.get(payRef),
    ]);

    const existingPay = paySnap.exists ? paySnap.data() : null;
    if (existingPay?.status === 'paid' && certSnap.exists && certSnap.data()?.subscription) {
      return {
        userId,
        authUid,
        certificationId: course.courseId,
        courseId: course.courseId,
        courseTitle: course.title,
        ...certSnap.data().subscription,
      };
    }

    const existingCert = certSnap.exists ? certSnap.data() : {};
    const { startedAt, expiresAt, updatedAt } = calculateSubscriptionWindow(
      existingCert.subscription,
      plan.durationDays
    );

    const subscriptionObj = {
      planId: plan.planId,
      planLabel: plan.planLabel,
      status: 'active',
      paymentOrderId: orderId,
      razorpayPaymentId,
      startedAt,
      expiresAt,
      updatedAt,
    };

    if (!enrSnap.exists) {
      const regData = regSnap.exists ? regSnap.data() : {};
      tx.set(
        enrRef,
        {
          userId,
          authUid,
          personalDetails: regData.personalDetails || {},
          isEnrolled: true,
          enrolledAt: updatedAt,
          updatedAt,
        },
        { merge: true }
      );
    } else {
      tx.set(enrRef, { isEnrolled: true, updatedAt }, { merge: true });
    }

    if (regSnap.exists) {
      tx.set(regRef, { isEnrolled: true, updatedAt }, { merge: true });
    }

    tx.set(
      certRef,
      {
        userId,
        authUid,
        certificationId: course.courseId,
        courseId: course.courseId,
        certificationSlug: course.slug,
        certificationTitle: course.title,
        accessType: 'paid',
        status: 'active',
        subscription: subscriptionObj,
        updatedAt,
      },
      { merge: true }
    );

    tx.set(
      payRef,
      {
        orderId,
        userId,
        authUid,
        certificationId: course.courseId,
        certificationTitle: course.title,
        planId: plan.planId,
        planLabel: plan.planLabel,
        durationDays: plan.durationDays,
        amount: plan.amount,
        amountSubunits: plan.amountSubunits,
        currency: plan.currency,
        mode: 'razorpay',
        razorpayPaymentId,
        status: 'paid',
        paidAt: updatedAt,
        updatedAt,
      },
      { merge: true }
    );

    tx.set(
      payIdxRef,
      {
        orderId,
        userId,
        authUid,
        certificationId: course.courseId,
        updatedAt,
      },
      { merge: true }
    );

    return {
      userId,
      authUid,
      certificationId: course.courseId,
      courseId: course.courseId,
      courseTitle: course.title,
      ...subscriptionObj,
    };
  });
}
