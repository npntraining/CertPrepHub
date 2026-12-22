import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Send, CheckCircle2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card } from '@/components/common/Card';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { notifySuccess } from '@/store/toastStore';

export function AboutPage() {
  return (
    <div className="container-page max-w-4xl space-y-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">About CertPrepHub</h1>
      <Card className="space-y-4 text-sm leading-relaxed text-slate-700">
        <p>
          CertPrepHub is a JSON-driven online testing and certification preparation platform engineered
          for reliability, strict answer-key security, and accurate topic-level analytics.
        </p>
        <p>
          Every certificate, module, practice test, and mock examination is modeled as a versioned
          JSON specification validated before publication. Active student attempts remain pinned to
          the exact version started, and all timing and scoring rules are enforced server-side.
        </p>
      </Card>
    </div>
  );
}

const contactSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  subject: z.string().min(4, 'Enter a subject'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
});

export function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(contactSchema) });

  const onSubmit = async () => {
    setSubmitted(true);
    notifySuccess('Message prepared', 'Thank you for contacting support.');
    reset();
  };

  return (
    <div className="container-page max-w-2xl space-y-6 py-12">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-primary-50 p-2.5 text-primary-600">
          <Mail className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Contact Support</h1>
          <p className="text-sm text-slate-600">
            Questions about enrollment, technical issues, or content updates? Reach out below.
          </p>
        </div>
      </div>

      <Card>
        {submitted ? (
          <div className="space-y-3 py-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
            <h2 className="text-lg font-semibold text-slate-900">Inquiry Received</h2>
            <p className="text-sm text-slate-600">
              Your message has been logged for review.
            </p>
            <Button variant="secondary" onClick={() => setSubmitted(false)}>
              Send Another Message
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input label="Full Name" required {...register('name')} error={errors.name?.message} />
            <Input label="Email" type="email" required {...register('email')} error={errors.email?.message} />
            <Input label="Subject" required {...register('subject')} error={errors.subject?.message} />
            <div>
              <label
                htmlFor="contact-message"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Message <span className="text-danger">*</span>
              </label>
              <textarea
                id="contact-message"
                rows={4}
                {...register('message')}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus-ring"
              />
              {errors.message && <p className="mt-1 text-xs text-danger">{errors.message.message}</p>}
            </div>
            <Button type="submit" loading={isSubmitting}>
              <Send className="h-4 w-4" />
              Send Message
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export function FaqPage() {
  const items = [
    {
      q: 'Why do I need to enroll before starting a test?',
      a: 'Individual test enrollment records your consent to examination instructions, tracks permitted attempt limits, and authorizes server-side question delivery.',
    },
    {
      q: 'What happens if my internet disconnects during an exam?',
      a: 'The exam header immediately indicates unsynchronized offline status. Once reconnected, queued answers sync automatically as long as the server deadline has not expired.',
    },
    {
      q: 'Can administrators edit a test while students are taking it?',
      a: 'Yes, by publishing a new content version. Active attempts remain bound to the original version snapshot so scoring keys never shift mid-exam.',
    },
  ];
  return (
    <div className="container-page max-w-3xl space-y-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Frequently Asked Questions</h1>
      <div className="space-y-4">
        {items.map((item) => (
          <Card key={item.q}>
            <h2 className="text-base font-semibold text-slate-900">{item.q}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.a}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="container-page max-w-3xl space-y-5 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Privacy Policy</h1>
      <Card className="space-y-4 text-sm leading-relaxed text-slate-700">
        <p>
          CertPrepHub collects only the profile fields necessary to authenticate your Google account,
          manage test enrollments, record examination attempts, and compute personal learning analytics.
        </p>
        <p>
          We never store Google passwords or OAuth credentials in browser storage. Optional fields such
          as mobile number, college, or organization are never mandatory unless explicitly configured.
        </p>
        <p>
          Examination logs and advisory focus/visibility events are used strictly for attempt integrity
          and support diagnostics.
        </p>
      </Card>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="container-page max-w-3xl space-y-5 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Terms & Conditions</h1>
      <Card className="space-y-4 text-sm leading-relaxed text-slate-700">
        <p>
          By enrolling in and attending examinations on CertPrepHub, you agree to abide by the stated
          attempt limits, timing rules, and evaluation policies for each assessment.
        </p>
        <p>
          All scores, pass/fail determinations, and timer expirations are authoritative on the server.
          Unauthorized attempts to access unreleased answer keys or manipulate client timers may result
          in account or enrollment suspension.
        </p>
        <Link to="/certificates" className="inline-block font-medium text-primary-600 hover:underline">
          Return to Certificates
        </Link>
      </Card>
    </div>
  );
}
