import Link from 'next/link';
export const dynamic = 'force-static';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center" style={{ 
      backgroundColor: 'var(--background-primary)', 
      color: 'var(--text-primary)',
      fontFamily: 'var(--font-family-primary)'
    }}>
      <div className="text-center px-4 py-8 rounded-lg glass-effect" style={{
        background: 'rgba(26, 26, 26, 0.7)',
        boxShadow: 'var(--shadow-primary)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        maxWidth: '400px',
        width: '100%'
      }}>
        <h1 className="text-6xl font-bold mb-4" style={{ 
          background: 'var(--gradient-title)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>404</h1>
        <p className="text-xl mb-8" style={{ color: 'var(--text-secondary)' }}>
          Oops! This page has wandered into the desert
        </p>
        <Link 
          href="/" 
          className="px-6 py-2 rounded-full btn-primary"
          style={{
            background: 'var(--gradient-button-1)',
            color: '#111',
            fontWeight: 'var(--font-weight-medium)',
            transition: 'var(--transition-normal)',
            textDecoration: 'none',
            display: 'inline-block'
          }}
        >
          Return to Camp
        </Link>
      </div>
    </div>
  );
} 