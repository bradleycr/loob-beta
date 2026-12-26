import { redirect } from 'next/navigation';
import { HomePage } from '../../components/HomePage';
import { getSessionCookie } from '../../lib/auth';

// The session cookie is read per request, so this page is never prerendered.
export const dynamic = 'force-dynamic';

/**
 * /settings typed or bookmarked opens the app with the Settings dialog showing.
 * Signed out (no session at all), it goes to the sign-in screen instead.
 */
export default async function SettingsPage() {
  const session = await getSessionCookie();
  if (!session || !session.userId) {
    redirect('/?signin=1');
  }
  return <HomePage openSettings />;
}
