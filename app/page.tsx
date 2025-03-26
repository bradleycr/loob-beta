import { AuthGuard } from '../components/AuthGuard';
import { HomePage } from '../components/HomePage';

export default function Home() {
  return (
    <AuthGuard>
      <HomePage />
    </AuthGuard>
  );
}
