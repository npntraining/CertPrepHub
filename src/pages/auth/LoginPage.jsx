import { forwardRef, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  emailLoginSchema,
  emailSignUpSchema,
  forgotPasswordSchema,
} from '@/schemas/forms';
import { getSafeRedirectPath } from '@/utils/redirect';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';

function GoogleGlyph() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

const PasswordInput = forwardRef(function PasswordInput(
  { label, error, show, onToggleShow, id, ...props },
  ref
) {
  const inputId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {props.required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={show ? 'text' : 'password'}
          className={`w-full rounded-lg border bg-white py-2 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus-ring ${
            error ? 'border-danger focus-visible:ring-danger' : 'border-slate-300'
          }`}
          {...props}
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 focus-ring"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
});

export function LoginPage() {
  const {
    user,
    profile,
    loading,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
  } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [showSignUpPass, setShowSignUpPass] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const returnTo = getSafeRedirectPath(searchParams.get('returnTo'), '/student/dashboard');

  useEffect(() => {
    if (!loading && user) {
      if (profile && !profile.profileCompleted) {
        navigate(`/student/onboarding?returnTo=${encodeURIComponent(returnTo)}`, { replace: true });
      } else {
        navigate(returnTo, { replace: true });
      }
    }
  }, [user, profile, loading, returnTo, navigate]);

  const signInForm = useForm({
    resolver: zodResolver(emailLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const signUpForm = useForm({
    resolver: zodResolver(emailSignUpSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      mobile: '',
      organization: '',
      acceptedTerms: false,
    },
  });

  const resetForm = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const switchMode = (nextMode) => {
    clearAuthError();
    setResetSent(false);
    setMode(nextMode);
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleBusy(true);
      await signInWithGoogle();
    } catch {
      // Error surfaced via AuthContext
    } finally {
      setGoogleBusy(false);
    }
  };

  const onSignInSubmit = async (values) => {
    try {
      await signInWithEmail(values);
    } catch {
      // Error surfaced via AuthContext
    }
  };

  const onSignUpSubmit = async (values) => {
    try {
      await signUpWithEmail(values);
    } catch {
      // Error surfaced via AuthContext
    }
  };

  const onResetSubmit = async (values) => {
    try {
      await resetPassword(values.email);
      setResetSent(true);
    } catch {
      // Error surfaced via AuthContext
    }
  };

  const anyBusy =
    googleBusy ||
    loading ||
    signInForm.formState.isSubmitting ||
    signUpForm.formState.isSubmitting ||
    resetForm.formState.isSubmitting;

  return (
    <div className="bg-hero-grid py-10 sm:py-14">
      <div className="container-page flex min-h-[75vh] items-center justify-center">
        <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-elevated lg:grid-cols-12">
          {/* Desktop Brand Panel */}
          <div className="hidden flex-col justify-between border-r border-slate-200/80 bg-slate-50/90 p-8 lg:col-span-5 lg:flex">
            <div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                <GraduationCap className="h-6 w-6" />
              </span>
              <h2 className="mt-6 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                Prepare with confidence. Pass on exam day.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Unlock structured practice tests and server-timed mock examinations across AWS, GCP,
                Databricks, Microsoft Azure, and Python.
              </p>

              <ul className="mt-6 space-y-3 text-xs font-medium text-slate-700">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>6-Month &amp; 1-Year flexible per-certificate plans</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>Server-authoritative timers &amp; answer scoring</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>Detailed topic accuracy &amp; weak-area review</span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
              <p className="font-semibold text-slate-900">Supported Certification Tracks</p>
              <p className="mt-1">AWS • Google Cloud (GCP) • Databricks • Azure • Python</p>
            </div>
          </div>

          {/* Auth Form Panel */}
          <div className="space-y-5 p-6 sm:p-8 lg:col-span-7">
            <div className="text-center lg:text-left">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm lg:hidden">
                <GraduationCap className="h-6 w-6" />
              </span>
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 lg:mt-0">
                {mode === 'signup'
                  ? 'Create your CertPrepHub Account'
                  : mode === 'reset'
                  ? 'Reset your Password'
                  : 'Sign in to CertPrepHub'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                {mode === 'reset'
                  ? 'Enter your email address to receive a password reset link.'
                  : 'Continue with your Google account or sign in with your email and password.'}
              </p>
            </div>

        {mode !== 'reset' && (
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`rounded-md py-2 text-sm font-medium transition-colors focus-ring ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`rounded-md py-2 text-sm font-medium transition-colors focus-ring ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        {mode === 'signin' && (
          <form onSubmit={signInForm.handleSubmit(onSignInSubmit)} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="student@example.com"
              required
              {...signInForm.register('email')}
              error={signInForm.formState.errors.email?.message}
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              show={showSignInPass}
              onToggleShow={() => setShowSignInPass((v) => !v)}
              {...signInForm.register('password')}
              error={signInForm.formState.errors.password?.message}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => switchMode('reset')}
                className="text-xs font-medium text-primary-600 hover:underline focus-ring rounded"
              >
                Forgot password?
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={signInForm.formState.isSubmitting}>
              Sign In
            </Button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={signUpForm.handleSubmit(onSignUpSubmit)} className="space-y-3.5">
            <Input
              label="Full Name"
              autoComplete="name"
              placeholder="Jane Doe"
              required
              {...signUpForm.register('fullName')}
              error={signUpForm.formState.errors.fullName?.message}
            />
            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="student@example.com"
              required
              {...signUpForm.register('email')}
              error={signUpForm.formState.errors.email?.message}
            />
            <PasswordInput
              label="Password"
              autoComplete="new-password"
              placeholder="At least 8 characters with letters & numbers"
              required
              show={showSignUpPass}
              onToggleShow={() => setShowSignUpPass((v) => !v)}
              {...signUpForm.register('password')}
              error={signUpForm.formState.errors.password?.message}
            />
            <PasswordInput
              label="Confirm Password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              required
              show={showSignUpPass}
              onToggleShow={() => setShowSignUpPass((v) => !v)}
              {...signUpForm.register('confirmPassword')}
              error={signUpForm.formState.errors.confirmPassword?.message}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Mobile (Optional)"
                placeholder="+1 555 0100"
                {...signUpForm.register('mobile')}
                error={signUpForm.formState.errors.mobile?.message}
              />
              <Input
                label="Organization (Optional)"
                placeholder="College or company"
                {...signUpForm.register('organization')}
                error={signUpForm.formState.errors.organization?.message}
              />
            </div>

            <div>
              <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3">
                <input
                  id="signup-accept-terms"
                  type="checkbox"
                  {...signUpForm.register('acceptedTerms')}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus-ring"
                />
                <label htmlFor="signup-accept-terms" className="text-xs text-slate-700">
                  I agree to the{' '}
                  <Link to="/terms-and-conditions" className="text-primary-600 underline">
                    Terms & Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy-policy" className="text-primary-600 underline">
                    Privacy Policy
                  </Link>
                  .
                </label>
              </div>
              {signUpForm.formState.errors.acceptedTerms && (
                <p className="mt-1 text-xs text-danger">
                  {signUpForm.formState.errors.acceptedTerms.message}
                </p>
              )}
            </div>

            <Button type="submit" size="lg" className="w-full" loading={signUpForm.formState.isSubmitting}>
              Create Account
            </Button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={resetForm.handleSubmit(onResetSubmit)} className="space-y-4">
            {resetSent && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>
                  If an account exists for that email address, a password reset link has been sent.
                </span>
              </div>
            )}
            <Input
              label="Account Email Address"
              type="email"
              autoComplete="email"
              placeholder="student@example.com"
              required
              {...resetForm.register('email')}
              error={resetForm.formState.errors.email?.message}
            />
            <Button type="submit" size="lg" className="w-full" loading={resetForm.formState.isSubmitting}>
              Send Reset Link
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => switchMode('signin')}
            >
              Back to Sign In
            </Button>
          </form>
        )}

        {mode !== 'reset' && (
          <>
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink-0 text-xs font-medium uppercase text-slate-400">
                or continue with
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <Button
              variant="secondary"
              onClick={handleGoogleSignIn}
              loading={googleBusy}
              disabled={anyBusy && !googleBusy}
              size="lg"
              className="w-full"
            >
              <GoogleGlyph />
              Continue with Google
            </Button>
          </>
        )}

        <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
          <span>
            Google Sign-In supports popup and automatic redirect fallback. All sessions are verified
            server-side by Firebase Authentication.
          </span>
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}
