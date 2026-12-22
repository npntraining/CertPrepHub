import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { toHttpsError } from './middleware/authGuard.js';
import { initializeUserProfileHandler, updateStudentProfileHandler } from './auth/userService.js';
import { enrollInTestHandler, getEnrollmentStatusHandler } from './enrollments/enrollmentService.js';
import {
  getAttemptQuestionsHandler,
  logExamIntegrityEventHandler,
  markQuestionForReviewHandler,
  resumeTestAttemptHandler,
  saveAttemptAnswersHandler,
  startTestAttemptHandler,
} from './examinations/examService.js';
import {
  finalizeAttemptCore,
  getAnswerReviewHandler,
  getAttemptResultHandler,
  submitTestAttemptHandler,
  toggleBookmarkHandler,
} from './results/resultService.js';
import { getStudentAnalyticsHandler } from './analytics/analyticsService.js';
import {
  archiveTestHandler,
  createContentDraftHandler,
  exportTestReportHandler,
  getAdminAnalyticsHandler,
  getAdminStudentDetailsHandler,
  getAdminVersionQuestionsHandler,
  importContentJsonHandler,
  listAdminCollectionHandler,
  manageCatalogEntityHandler,
  publishTestVersionHandler,
  restoreTestVersionHandler,
  updateEnrollmentStatusHandler,
  updateStudentAccountStatusHandler,
  validateContentJsonHandler,
} from './admin/adminService.js';
import { finalizeExpiredAttemptsJob } from './system/expiryService.js';
import {
  adminManageSubscriptionHandler,
  createCoursePaymentOrderHandler,
  getCourseSubscriptionStatusHandler,
  getUserSubscriptionsHandler,
  handleRazorpayWebhookEvent,
  verifyCoursePaymentHandler,
} from './subscriptions/subscriptionService.js';

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();
const enforceAppCheck = process.env.ENFORCE_APP_CHECK === 'true';

function makeCallable(handler) {
  return onCall(
    {
      region: process.env.FUNCTIONS_REGION || 'us-central1',
      maxInstances: 20,
      enforceAppCheck,
    },
    async (request) => {
      try {
        return await handler(db, request.auth, request.data || {});
      } catch (err) {
        throw toHttpsError(err);
      }
    }
  );
}

// Student & Auth Callables
export const initializeUserProfile = makeCallable((d, auth, data) =>
  initializeUserProfileHandler(d, auth, data)
);
export const updateStudentProfile = makeCallable(updateStudentProfileHandler);
export const enrollInTest = makeCallable(enrollInTestHandler);
export const getEnrollmentStatus = makeCallable(getEnrollmentStatusHandler);

export const startTestAttempt = makeCallable((d, auth, data) =>
  startTestAttemptHandler(d, auth, data, { finalizeAttemptFn: finalizeAttemptCore })
);
export const resumeTestAttempt = makeCallable((d, auth, data) =>
  resumeTestAttemptHandler(d, auth, data, { finalizeAttemptFn: finalizeAttemptCore })
);
export const getAttemptQuestions = makeCallable((d, auth, data) =>
  getAttemptQuestionsHandler(d, auth, data, { finalizeAttemptFn: finalizeAttemptCore })
);
export const saveAttemptAnswers = makeCallable(saveAttemptAnswersHandler);
export const markQuestionForReview = makeCallable(markQuestionForReviewHandler);
export const logExamIntegrityEvent = makeCallable(logExamIntegrityEventHandler);
export const getServerTime = makeCallable(async () => ({ serverTime: new Date().toISOString() }));

export const submitTestAttempt = makeCallable(submitTestAttemptHandler);
export const getAttemptResult = makeCallable(getAttemptResultHandler);
export const getAnswerReview = makeCallable(getAnswerReviewHandler);
export const toggleBookmark = makeCallable(toggleBookmarkHandler);
export const getStudentAnalytics = makeCallable(getStudentAnalyticsHandler);

// Subscriptions & Razorpay Callables
export const createCoursePaymentOrder = makeCallable(createCoursePaymentOrderHandler);
export const verifyCoursePayment = makeCallable(verifyCoursePaymentHandler);
export const getUserSubscriptions = makeCallable(getUserSubscriptionsHandler);
export const getCourseSubscriptionStatus = makeCallable(getCourseSubscriptionStatusHandler);
export const adminManageSubscription = makeCallable(adminManageSubscriptionHandler);

// Razorpay HTTP Webhook
export const razorpayWebhook = onRequest(
  {
    region: process.env.FUNCTIONS_REGION || 'us-central1',
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }
    try {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
      const signature = req.get('x-razorpay-signature') || '';
      const result = await handleRazorpayWebhookEvent(db, req.rawBody, signature, secret);
      res.status(200).json(result);
    } catch (err) {
      const code = err?.code === 'permission-denied' ? 401 : 400;
      res.status(code).json({ error: err?.message || 'Webhook processing failed.' });
    }
  }
);

// Admin Callables
export const validateContentJson = makeCallable(validateContentJsonHandler);
export const importContentJson = makeCallable(importContentJsonHandler);
export const createContentDraft = makeCallable(createContentDraftHandler);
export const publishTestVersion = makeCallable(publishTestVersionHandler);
export const archiveTest = makeCallable(archiveTestHandler);
export const restoreTestVersion = makeCallable(restoreTestVersionHandler);
export const updateEnrollmentStatus = makeCallable(updateEnrollmentStatusHandler);
export const updateStudentAccountStatus = makeCallable(updateStudentAccountStatusHandler);
export const exportTestReport = makeCallable(exportTestReportHandler);
export const getAdminAnalytics = makeCallable(getAdminAnalyticsHandler);
export const getAdminStudentDetails = makeCallable(getAdminStudentDetailsHandler);
export const manageCatalogEntity = makeCallable(manageCatalogEntityHandler);
export const listAdminCollection = makeCallable(listAdminCollectionHandler);
export const getAdminVersionQuestions = makeCallable(getAdminVersionQuestionsHandler);

// Scheduled background expiry finalizer (runs every 5 minutes)
export const finalizeExpiredAttempts = onSchedule(
  {
    schedule: 'every 5 minutes',
    region: process.env.FUNCTIONS_REGION || 'us-central1',
    maxInstances: 2,
  },
  async () => {
    await finalizeExpiredAttemptsJob(db);
  }
);
