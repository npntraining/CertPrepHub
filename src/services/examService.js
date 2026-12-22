import { httpsCallable } from 'firebase/functions';
import { functions, isFirebaseConfigured, isSparkMode } from '@/config/firebase';
import {
  sparkGetAnswerReview,
  sparkGetAttemptQuestions,
  sparkGetAttemptResult,
  sparkGetServerTime,
  sparkLogExamIntegrityEvent,
  sparkMarkQuestionForReview,
  sparkResumeTestAttempt,
  sparkSaveAttemptAnswers,
  sparkStartTestAttempt,
  sparkSubmitTestAttempt,
} from './sparkClientBackend';

function callFn(name, payload = {}) {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Firebase Functions are not configured.');
  }
  return httpsCallable(functions, name)(payload).then((res) => res.data);
}

export function startTestAttempt({ testId, acceptedStartConfirmation }) {
  if (isSparkMode) return sparkStartTestAttempt({ testId, acceptedStartConfirmation });
  return callFn('startTestAttempt', { testId, acceptedStartConfirmation });
}

export function resumeTestAttempt({ attemptId }) {
  if (isSparkMode) return sparkResumeTestAttempt({ attemptId });
  return callFn('resumeTestAttempt', { attemptId });
}

export function getAttemptQuestions({ attemptId }) {
  if (isSparkMode) return sparkGetAttemptQuestions({ attemptId });
  return callFn('getAttemptQuestions', { attemptId });
}

export function saveAttemptAnswers({ attemptId, responses, finalizeQuestionId = null }) {
  if (isSparkMode) return sparkSaveAttemptAnswers({ attemptId, responses, finalizeQuestionId });
  return callFn('saveAttemptAnswers', { attemptId, responses, finalizeQuestionId });
}

export function markQuestionForReview({ attemptId, questionId, markedForReview }) {
  if (isSparkMode) return sparkMarkQuestionForReview({ attemptId, questionId, markedForReview });
  return callFn('markQuestionForReview', { attemptId, questionId, markedForReview });
}

export function submitTestAttempt({ attemptId }) {
  if (isSparkMode) return sparkSubmitTestAttempt({ attemptId });
  return callFn('submitTestAttempt', { attemptId });
}

export function getAttemptResult({ attemptId }) {
  if (isSparkMode) return sparkGetAttemptResult({ attemptId });
  return callFn('getAttemptResult', { attemptId });
}

export function getAnswerReview({ attemptId }) {
  if (isSparkMode) return sparkGetAnswerReview({ attemptId });
  return callFn('getAnswerReview', { attemptId });
}

export function logExamIntegrityEvent({ attemptId, eventType, detail }) {
  if (isSparkMode) return sparkLogExamIntegrityEvent({ attemptId, eventType, detail });
  return callFn('logExamIntegrityEvent', { attemptId, eventType, detail });
}

export function getServerTime() {
  if (isSparkMode) return sparkGetServerTime();
  return callFn('getServerTime', {});
}
