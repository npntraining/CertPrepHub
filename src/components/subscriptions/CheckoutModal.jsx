import { useState } from 'react';
import { CreditCard, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import {
  createCoursePaymentOrder,
  formatInr,
  getCoursePricing,
  loadRazorpayCheckoutScript,
  verifyCoursePayment,
} from '@/services/subscriptionService';
import { notifyError, notifySuccess } from '@/store/toastStore';

export function CheckoutModal({
  open,
  onClose,
  course,
  planId = '1_year',
  onSuccess,
}) {
  const [processing, setProcessing] = useState(false);
  const [sandboxOrder, setSandboxOrder] = useState(null);

  if (!course) return null;

  const { sixMonthPrice, oneYearPrice } = getCoursePricing(course);
  const isOneYear = planId === '1_year';
  const amount = isOneYear ? oneYearPrice : sixMonthPrice;
  const planLabel = isOneYear ? '1 Year (365 Days)' : '6 Months (180 Days)';

  const handleClose = () => {
    if (processing) return;
    setSandboxOrder(null);
    onClose?.();
  };

  const handleProceedPayment = async () => {
    try {
      setProcessing(true);
      const { order } = await createCoursePaymentOrder({
        courseId: course.id,
        planId,
      });

      if (order.mode === 'razorpay' && order.keyId) {
        const scriptLoaded = await loadRazorpayCheckoutScript();
        if (!scriptLoaded || !window.Razorpay) {
          throw new Error('Unable to load Razorpay Checkout SDK. Check your connection.');
        }

        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key: order.keyId,
            amount: order.amountSubunits,
            currency: order.currency,
            name: 'CertPrepHub',
            description: `${course.title} — ${order.planLabel}`,
            order_id: order.orderId,
            prefill: order.prefill || {},
            theme: { color: '#4F46E5' },
            modal: {
              ondismiss: () => reject(new Error('Payment window closed before completion.')),
            },
            handler: async (response) => {
              try {
                const verified = await verifyCoursePayment({
                  orderId: response.razorpay_order_id || order.orderId,
                  courseId: course.id,
                  planId,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                });
                resolve(verified);
              } catch (err) {
                reject(err);
              }
            },
          });
          rzp.open();
        });

        notifySuccess('Subscription Activated', `${course.title} is now unlocked.`);
        setSandboxOrder(null);
        await onSuccess?.();
        onClose?.();
        return;
      }

      // Sandbox order mode (when Razorpay live secrets are not configured on backend)
      setSandboxOrder(order);
    } catch (err) {
      notifyError('Payment Failed', err?.message || 'Unable to process payment.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSandbox = async () => {
    if (!sandboxOrder) return;
    try {
      setProcessing(true);
      await verifyCoursePayment({
        orderId: sandboxOrder.orderId,
        sandboxConfirm: true,
      });
      notifySuccess('Test Subscription Activated', `${course.title} (${planLabel}) unlocked.`);
      setSandboxOrder(null);
      await onSuccess?.();
      onClose?.();
    } catch (err) {
      notifyError('Activation Failed', err?.message || 'Could not confirm sandbox payment.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Complete Certificate Subscription"
      description="Unlock all practice tests, modules, and mock exams for this certificate."
      footer={
        sandboxOrder ? (
          <>
            <Button variant="secondary" onClick={handleClose} disabled={processing}>
              Cancel
            </Button>
            <Button variant="success" onClick={handleConfirmSandbox} loading={processing}>
              <CheckCircle2 className="h-4 w-4" />
              Complete Test Payment ({formatInr(amount)})
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={handleClose} disabled={processing}>
              Cancel
            </Button>
            <Button onClick={handleProceedPayment} loading={processing}>
              <CreditCard className="h-4 w-4" />
              Pay {formatInr(amount)}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4 text-sm">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
          <div className="h-1 w-full bg-primary-600" aria-hidden="true" />
          <div className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Certificate
                </p>
                <p className="mt-0.5 font-display text-base font-bold text-slate-900">
                  {course.title}
                </p>
              </div>
              <Badge tone="primary">{planLabel}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-3 text-xs text-slate-600">
              <span>Included Practice Tests: <strong className="text-slate-900">{course.practiceTestCount ?? 0}</strong></span>
              <span>Included Mock Exams: <strong className="text-slate-900">{course.mockTestCount ?? 0}</strong></span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200/80 pt-3">
              <span className="font-medium text-slate-600">Total Payable (INR)</span>
              <span className="font-display text-xl font-extrabold tabular-nums text-slate-900">
                {formatInr(amount)}
              </span>
            </div>
          </div>
        </div>

        {sandboxOrder ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Razorpay Sandbox Mode Active</p>
              <p className="mt-0.5">
                Server order <code className="font-mono">{sandboxOrder.orderId}</code> created. Live
                Razorpay API keys are not configured yet, so you can complete this verified test
                transaction below.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
            <span>
              Secured by Razorpay (UPI, Cards, Netbanking). Prices and subscription validity are
              verified server-side before unlocking tests.
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
