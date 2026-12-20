import { genPageMetadata } from '@/app/seo';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';

export const metadata = genPageMetadata({
  title: 'Forgot Password',
  description: 'Request a password reset link for your GymOS account.',
});

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
