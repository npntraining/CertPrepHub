import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { studentProfileSchema } from '@/schemas/forms';
import { updateStudentProfile } from '@/services/studentService';
import { getSafeRedirectPath } from '@/utils/redirect';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';

export function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const returnTo = getSafeRedirectPath(searchParams.get('returnTo'), '/student/dashboard');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(studentProfileSchema),
    defaultValues: {
      fullName: profile?.fullName || user?.displayName || '',
      mobile: profile?.mobile || '',
      organization: profile?.organization || '',
      educationQualification: profile?.educationQualification || '',
      experience: profile?.experience || '',
      acceptedTerms: Boolean(profile?.acceptedTermsAt),
    },
  });

  useEffect(() => {
    if (profile?.profileCompleted) {
      navigate(returnTo, { replace: true });
    }
    reset({
      fullName: profile?.fullName || user?.displayName || '',
      mobile: profile?.mobile || '',
      organization: profile?.organization || '',
      educationQualification: profile?.educationQualification || '',
      experience: profile?.experience || '',
      acceptedTerms: Boolean(profile?.acceptedTermsAt),
    });
  }, [profile, user, returnTo, navigate, reset]);

  const onSubmit = async (values) => {
    if (!values.acceptedTerms) {
      notifyError('Consent required', 'Please accept the Terms & Conditions and Privacy Policy.');
      return;
    }
    try {
      await updateStudentProfile(values);
      await refreshProfile();
      notifySuccess('Registration complete', 'Your student profile is ready.');
      navigate(returnTo, { replace: true });
    } catch (err) {
      notifyError('Registration failed', err?.message || 'Could not save profile.');
    }
  };

  return (
    <div className="container-page max-w-2xl py-12">
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-primary-50 p-2.5 text-primary-600">
            <UserCheck className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Complete Student Registration
            </h1>
            <p className="text-sm text-slate-600">
              Completed once per account so you never re-enter profile details for each test.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Full Name"
            required
            {...register('fullName')}
            error={errors.fullName?.message}
          />
          <Input
            label="Email Address"
            value={user?.email || profile?.email || ''}
            disabled
            hint="Verified account email"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Mobile Number (Optional)"
              placeholder="+1 555 0100"
              {...register('mobile')}
              error={errors.mobile?.message}
            />
            <Input
              label="College / Organization (Optional)"
              {...register('organization')}
              error={errors.organization?.message}
            />
            <Input
              label="Education Qualification (Optional)"
              {...register('educationQualification')}
              error={errors.educationQualification?.message}
            />
            <Input
              label="Professional Experience (Optional)"
              placeholder="e.g., 2 years"
              {...register('experience')}
              error={errors.experience?.message}
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3.5">
            <input
              id="accept-terms"
              type="checkbox"
              {...register('acceptedTerms')}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus-ring"
            />
            <label htmlFor="accept-terms" className="text-xs text-slate-700">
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

          <div className="flex justify-end">
            <Button type="submit" size="lg" loading={isSubmitting}>
              Complete Registration & Continue
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
