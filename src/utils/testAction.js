/**
 * Computes the canonical action button state for a test card / test details page
 * including per-course subscription gating.
 */
export function resolveTestActionState({
  user,
  test,
  enrollment,
  activeAttempt,
  latestResult,
  hasActiveSubscription = true,
}) {
  if (!user) {
    return {
      code: 'GUEST',
      label: 'Sign In to Enroll',
      variant: 'primary',
      disabled: false,
      actionType: 'login',
    };
  }

  const requiresSub = test?.isFree !== true;
  if (requiresSub && !hasActiveSubscription && !enrollment) {
    return {
      code: 'SUBSCRIPTION_REQUIRED',
      label: 'Subscribe to Unlock',
      variant: 'primary',
      disabled: false,
      actionType: 'subscribe',
    };
  }

  if (!enrollment) {
    return {
      code: 'NOT_ENROLLED',
      label: 'Enroll Now',
      variant: 'primary',
      disabled: false,
      actionType: 'enroll',
    };
  }

  if (enrollment.status === 'suspended' || enrollment.status === 'revoked' || enrollment.status === 'expired') {
    return {
      code: 'RESTRICTED',
      label: 'Access Restricted',
      variant: 'danger',
      disabled: true,
      actionType: 'restricted',
    };
  }

  if (requiresSub && !hasActiveSubscription) {
    return {
      code: 'SUBSCRIPTION_EXPIRED',
      label: 'Renew Subscription',
      variant: 'primary',
      disabled: false,
      actionType: 'subscribe',
    };
  }

  if (activeAttempt && activeAttempt.status === 'in_progress') {
    return {
      code: 'ACTIVE_ATTEMPT',
      label: 'Resume Test',
      variant: 'primary',
      disabled: false,
      actionType: 'resume',
      attemptId: activeAttempt.id,
    };
  }

  const maxAttempts = test?.maxAttempts;
  const attemptCount = enrollment.attemptCount || 0;
  const attemptsExhausted =
    maxAttempts !== null && maxAttempts !== undefined && attemptCount >= maxAttempts;

  if (attemptsExhausted) {
    if (latestResult || enrollment.latestAttemptId) {
      return {
        code: 'EXHAUSTED_WITH_RESULT',
        label: 'No Attempts Remaining',
        secondaryLabel: 'View Result',
        variant: 'secondary',
        disabled: true,
        actionType: 'exhausted',
        attemptId: latestResult?.id || enrollment.latestAttemptId,
      };
    }
    return {
      code: 'EXHAUSTED',
      label: 'No Attempts Remaining',
      variant: 'secondary',
      disabled: true,
      actionType: 'exhausted',
    };
  }

  if (latestResult || enrollment.latestAttemptId) {
    return {
      code: 'RETAKE_OR_VIEW',
      label: 'Retake Test',
      secondaryLabel: 'View Result',
      variant: 'primary',
      disabled: false,
      actionType: 'start',
      attemptId: latestResult?.id || enrollment.latestAttemptId,
    };
  }

  return {
    code: 'READY_TO_START',
    label: 'Start Test',
    variant: 'primary',
    disabled: false,
    actionType: 'start',
  };
}
