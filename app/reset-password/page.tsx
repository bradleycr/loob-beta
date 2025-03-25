"use client";

import React, { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import './reset-password.css';

// Import motion components with dynamic import to avoid SSR issues
const MotionWrapper = dynamic(
  () => import('framer-motion').then((mod) => ({ 
    default: ({ children, ...props }) => {
      const { motion } = mod;
      return <motion.div {...props}>{children}</motion.div>;
    }
  })),
  { ssr: false }
);

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [isTokenValid, setIsTokenValid] = useState(false);
  const [isValidating, setIsValidating] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  // Custom styles for the success screen
  const styles = {
    successIconContainer: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: '1.5rem',
    },
    customSuccessIcon: {
      width: '80px',
      height: '80px',
      filter: 'drop-shadow(0 4px 10px rgba(249, 168, 212, 0.5))',
      marginBottom: '0.5rem',
    }
  };

  // Handle client-side mounting
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Validate the token on mount
  useEffect(() => {
    if (!isMounted) return;
    
    const validateToken = async () => {
      if (!token) {
        setError('Missing reset token. Please check your reset link.');
        setIsValidating(false);
        return;
      }

      try {
        // Here we just check if token exists - actual validation happens server-side
        // when we try to use it to reset the password
        setIsTokenValid(true);
        setIsValidating(false);
      } catch (error) {
        console.error('Error validating token:', error);
        setError('Invalid or expired reset token.');
        setIsValidating(false);
      }
    };

    validateToken();
  }, [token, isMounted]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setIsResetting(true);

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Password reset failed');
      }

      setSuccess(data.message || 'Password reset successful! You can now log in with your new password.');
      
      // Redirect to login page after 3 seconds
      setTimeout(() => {
        router.push('/');
      }, 3000);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An error occurred during password reset.');
    } finally {
      setIsResetting(false);
    }
  };

  // Show loading state while the component is not mounted yet
  if (!isMounted) {
    return (
      <div className="resetPasswordContainer">
        <div className="gridBackground" />
        <div className="resetPasswordCard">
          <div className="loadingSpinner" data-testid="loading-spinner"></div>
          <div className="text-center mt-4">Loading...</div>
        </div>
      </div>
    );
  }

  if (isValidating) {
    return (
      <div className="resetPasswordContainer">
        <div className="gridBackground" />
        <div className="resetPasswordCard">
          <div className="logoContainer">
            <Image src="/favicon.ico" alt="Loob Logo" width={48} height={48} priority />
          </div>
          <div className="resetPasswordTitle">Loob</div>
          <div className="resetPasswordSubtitle">Validating your reset token...</div>
          <div className="loadingSpinner" data-testid="loading-spinner"></div>
        </div>
      </div>
    );
  }

  if (!isTokenValid) {
    return (
      <div className="resetPasswordContainer">
        <div className="gridBackground" />
        <div className="resetPasswordCard">
          <div className="logoContainer">
            <Image src="/favicon.ico" alt="Loob Logo" width={48} height={48} priority />
          </div>
          <div className="resetPasswordTitle">Loob</div>
          <div className="resetPasswordSubtitle">Password Reset</div>
          <div className="errorMessage">{error || "Hmm, this reset link seems lost in the dust. Please request a new one."}</div>
          <button 
            className="resetPasswordButton"
            onClick={() => router.push('/')}
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="resetPasswordContainer">
      <div className="gridBackground" />
      <div className="resetPasswordCard">
        <div className="logoContainer">
          <Image src="/favicon.ico" alt="Loob Logo" width={48} height={48} priority />
        </div>
        <div className="resetPasswordTitle">Loob</div>
        <div className="resetPasswordSubtitle">Create Your New Password</div>
        
        {success ? (
          <div className="successMessage">
            <div style={styles.successIconContainer}>
              {isMounted && (
                <MotionWrapper
                  style={styles.customSuccessIcon}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                >
                  <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="40" cy="40" r="38" fill="url(#gradient)" />
                    <path d="M28 40L36 48L52 32" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                    <defs>
                      <linearGradient id="gradient" x1="0" y1="0" x2="80" y2="80" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#ffb88c" />
                        <stop offset="33%" stopColor="#ff9a9e" />
                        <stop offset="66%" stopColor="#fad0c4" />
                        <stop offset="100%" stopColor="#ffd1ff" />
                      </linearGradient>
                    </defs>
                  </svg>
                </MotionWrapper>
              )}
            </div>
            {success}
            <div className="redirectText">Redirecting to login page... get ready for frictionless burns!</div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="resetPasswordForm">
            {error && <div className="errorMessage">{error}</div>}
            
            <div className="inputGroup">
              <label htmlFor="password">New Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="resetPasswordInput"
                disabled={isResetting}
                placeholder="Enter your new password"
                required
              />
              <small className="passwordHint">At least 8 characters for dusty security</small>
            </div>
            
            <div className="inputGroup">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="resetPasswordInput"
                disabled={isResetting}
                placeholder="Confirm your new password"
                required
              />
            </div>
            
            <button 
              type="submit" 
              className="resetPasswordButton"
              disabled={isResetting}
            >
              {isResetting ? 'Resetting Password...' : 'Reset Password'}
            </button>
            
            <div className="returnToLogin">
              <span onClick={() => router.push('/')}>Return to Login</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
} 