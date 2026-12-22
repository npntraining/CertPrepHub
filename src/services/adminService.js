import { httpsCallable } from 'firebase/functions';
import { functions, isFirebaseConfigured, isSparkMode } from '@/config/firebase';
import {
  sparkExportTestReport,
  sparkGetAdminAnalytics,
  sparkGetAdminStudentDetails,
  sparkListAdminCollection,
  sparkUpdateEnrollmentStatus,
  sparkUpdateStudentAccountStatus,
} from './sparkAdminBackend';

function callAdmin(name, payload = {}) {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Firebase Functions are not configured.');
  }
  return httpsCallable(functions, name)(payload).then((res) => res.data);
}

export function getAdminAnalytics() {
  if (isSparkMode) return sparkGetAdminAnalytics();
  return callAdmin('getAdminAnalytics', {});
}

export function listAdminCollection(collectionName) {
  if (isSparkMode) return sparkListAdminCollection(collectionName);
  return callAdmin('listAdminCollection', { collectionName });
}

export function getAdminStudentDetails(userId) {
  if (isSparkMode) return sparkGetAdminStudentDetails(userId);
  return callAdmin('getAdminStudentDetails', { userId });
}

export function validateContentJson(payload) {
  return callAdmin('validateContentJson', payload);
}

export function importContentJson(payload) {
  return callAdmin('importContentJson', payload);
}

export function createContentDraft(test) {
  return callAdmin('createContentDraft', { test });
}

export function publishTestVersion({ testId, versionId }) {
  return callAdmin('publishTestVersion', { testId, versionId });
}

export function archiveTest({ testId, status }) {
  return callAdmin('archiveTest', { testId, status });
}

export function restoreTestVersion({ testId, versionId }) {
  return callAdmin('restoreTestVersion', { testId, versionId });
}

export function updateEnrollmentStatus(payload) {
  if (isSparkMode) return sparkUpdateEnrollmentStatus(payload);
  return callAdmin('updateEnrollmentStatus', payload);
}

export function updateStudentAccountStatus({ userId, accountStatus }) {
  if (isSparkMode) return sparkUpdateStudentAccountStatus({ userId, accountStatus });
  return callAdmin('updateStudentAccountStatus', { userId, accountStatus });
}

export function exportTestReport({ reportType = 'results', testId = null } = {}) {
  if (isSparkMode) return sparkExportTestReport({ reportType, testId });
  return callAdmin('exportTestReport', { reportType, testId });
}

export function manageCatalogEntity({ entityType, payload }) {
  return callAdmin('manageCatalogEntity', { entityType, payload });
}

export function getAdminVersionQuestions(versionId) {
  return callAdmin('getAdminVersionQuestions', { versionId });
}
