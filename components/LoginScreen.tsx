"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import ForgotPassword from './ForgotPassword';
import AuthPanel from './AuthPanel';
import "./LoginScreen.css";
import "./SplashScreen.css";
import Image from 'next/image';
import { SignUpScreen } from './SignUpScreen';

// Counter for debug purposes
let instanceCounter = 0;

export const LoginScreen: React.FC<{
  onComplete?: (username: string, password: string) => void,
  isProcessing?: boolean
}> = ({ onComplete, isProcessing }) => {
  const isDev = process.env.NODE_ENV === 'development';
  const instanceId = useRef(`login-${++instanceCounter}`);

  const { login } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"loginPhase" | "forgotPasswordPhase">("loginPhase");
  const [isProcessingLogin, setIsProcessingLogin] = useState(false);
  const [showSignUp, setShowSignUp] = useState<boolean>(false);
  const [magicError, setMagicError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('magic') === 'invalid') {
        setMagicError('That sign-in link has expired or was already used. Send yourself a new one below.');
      }
    }
  }, []);

  const handleStayAnonymous = async () => {
    if (isDev) {
      console.log(`[LoginScreen ${instanceId.current}] Continuing as guest`);
    }
    setIsProcessingLogin(true);

    try {
      const result = await login({
        pseudonym: "Anonymous Explorer",
        password: "",
        isAnonymous: true,
      });

      if (result && result.success === false) {
        console.error(`[LoginScreen ${instanceId.current}] Anonymous session error:`, result.error);
        setIsProcessingLogin(false);
        return;
      }
    } catch (error) {
      console.error(`[LoginScreen ${instanceId.current}] Anonymous session error:`, error);
      setIsProcessingLogin(false);
      return;
    }

    setIsProcessingLogin(false);
    onComplete?.("anonymous", "");
  };

  const handleSignUp = () => {
    if (isProcessing || isProcessingLogin) return;
    setShowSignUp(true);
  };

  if (!mounted) {
    return null;
  }

  if (showSignUp) {
    return (
      <SignUpScreen
        onClose={() => {
          setShowSignUp(false);
        }}
        onComplete={() => onComplete?.("", "")}
      />
    );
  }

  const headerContainerStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '1.25rem',
  };

  const busy = isProcessingLogin || isProcessing;

  return (
    <div
      className="loginScreen splashScreen"
      data-testid="motion-loginScreen"
      id={instanceId.current}
    >
      <div className="gridBackground" />

      <div className="splashScreenContent">
        <div style={headerContainerStyle}>
          <div className="logoTitleContainer" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            marginBottom: '0.5rem'
          }}>
            <Image
              src="/LoobLogo.png"
              alt="Loob Logo"
              width={72}
              height={72}
              priority={true}
              style={{ display: 'block', transform: 'translateY(2px)' }}
            />
            <h1 className="splashTitle" style={{
              margin: 0,
              fontSize: '2.7rem',
              lineHeight: 1,
              fontWeight: 600,
              letterSpacing: '0.5px',
              paddingLeft: '0.1rem',
              transform: 'translateY(1px)',
              background: 'linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff)',
              backgroundSize: '400% 400%',
              animation: 'gradient-shift 15s ease infinite',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: '#ff9a9e' // Fallback color
            }}>Loob</h1>
          </div>
          <p className="tagline" style={{
            margin: 0,
            fontSize: '0.95rem',
            opacity: 0.85,
            textAlign: 'center',
            letterSpacing: '0.7px',
            fontWeight: 400,
            transform: 'translateY(-3px)'
          }}>
            resource-sharing companions for real communities
          </p>
        </div>

        {phase === "loginPhase" && (
          <div className="loginAuthWrap">
            {magicError && (
              <p className="error loginMagicError" role="alert" style={{ maxWidth: 360, marginBottom: '0.85rem', fontSize: '0.85rem' }}>
                {magicError}
              </p>
            )}
            <AuthPanel
              initialMode="signin"
              allowModeSwitch={false}
              onSuccess={() => onComplete?.("", "")}
              onForgotPassword={() => setPhase("forgotPasswordPhase")}
            />

            <div className="loginAltActions">
              <button
                className="actionButton secondary"
                onClick={() => handleStayAnonymous()}
                disabled={busy}
              >
                {busy ? "Launching..." : "Continue as guest"}
              </button>

              <p className="createAccountText" style={{
                margin: 0,
                fontSize: '0.85rem',
                opacity: 0.9,
                letterSpacing: '0.3px',
                textAlign: 'center'
              }}>
                New to Loob?{' '}
                <span className="linkText" onClick={handleSignUp}>
                  Create an account
                </span>
              </p>
            </div>
          </div>
        )}

        {phase === "forgotPasswordPhase" && (
          <div style={{ width: '100%' }}>
            <ForgotPassword
              onBack={() => setPhase("loginPhase")}
            />
          </div>
        )}
      </div>
    </div>
  );
};
