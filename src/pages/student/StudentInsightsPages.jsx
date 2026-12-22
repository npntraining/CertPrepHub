import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { studentProfileSchema } from '@/schemas/forms';
import { updateStudentProfile } from '@/services/studentService';
import { notifyError, notifySuccess } from '@/store/toastStore';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';

export function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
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
      acceptedTerms: true,
    },
  });

  useEffect(() => {
    if (profile) {
      reset({
        fullName: profile.fullName || '',
        mobile: profile.mobile || '',
        organization: profile.organization || '',
        educationQualification: profile.educationQualification || '',
        experience: profile.experience || '',
        acceptedTerms: true,
      });
    }
  }, [profile, reset]);

  const onSubmit = async (values) => {
    try {
      await updateStudentProfile({ ...values, acceptedTerms: true });
      await refreshProfile();
      notifySuccess('Profile updated', 'Your student profile has been saved.');
    } catch (err) {
      notifyError('Update failed', err?.message || 'Could not update profile.');
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Student Profile</h1>
        <p className="text-sm text-slate-600">
          Keep your student contact and background information up to date.
        </p>
      </div>
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Full Name" required {...register('fullName')} error={errors.fullName?.message} />
          <Input label="Email" value={user?.email || profile?.email || ''} disabled />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Mobile Number" {...register('mobile')} error={errors.mobile?.message} />
            <Input label="College / Organization" {...register('organization')} error={errors.organization?.message} />
            <Input label="Education Qualification" {...register('educationQualification')} error={errors.educationQualification?.message} />
            <Input label="Experience" {...register('experience')} error={errors.experience?.message} />
          </div>
          <Button type="submit" loading={isSubmitting}>
            <Save className="h-4 w-4" />
            Save Changes
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const { user, logout } = useAuth();

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
      <Card className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Signed-in Account</h2>
          <p className="text-sm text-slate-600">{user?.email || 'Not signed in'}</p>
        </div>
        <Link to="/student/profile">
          <Button variant="secondary">Edit Profile</Button>
        </Link>
      </Card>

      <Card className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Session</h2>
          <p className="text-sm text-slate-600">
            Sign out of your active Firebase session on this browser.
          </p>
        </div>
        <Button variant="danger" onClick={logout}>Sign Out</Button>
      </Card>
    </div>
  );
}
