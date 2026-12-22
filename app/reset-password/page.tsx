import { redirect } from 'next/navigation';

// Password reset is retired: old reset links land on the email sign-in screen.
export default function ResetPasswordPage() {
  redirect('/?signin=1');
}
