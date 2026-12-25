"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import AuthPanel from './AuthPanel';
import { FEATURES } from '@/lib/featureFlags';
import "./LoginScreen.css";
import "./SplashScreen.css";
import Image from 'next/image';

// Counter for debug purposes
let instanceCounter = 0;

export const LoginScreen: React.FC<{
  onComplete?: () => void,
  isProcessing?: boolean
}> = ({ onComplete, isProcessing }) => {
  const isDev = process.env.NODE_ENV === 'development';
  const instanceId = useRef(`login-${++instanceCounter}`);

  const { login } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [isProcessingLogin, setIsProcessingLogin] = useState(false);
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
    onComplete?.();
  };

  if (!mounted) {
    return null;
  }

  const busy = isProcessingLogin || isProcessing;

  return (
    <div
      className="loginScreen splashScreen"
      data-testid="motion-loginScreen"
      id={instanceId.current}
    >
      <div className="gridBackground" />

      <div className="splashScreenContent">
        <div className="loginHeader">
          <div className="logoTitleContainer">
            <Image
              src="/LoobLogo.png"
              alt="Loob Logo"
              width={72}
              height={72}
              priority={true}
              className="loginLogo"
            />
            <h1 className="splashTitle loginTitle">Loob</h1>
          </div>
          <p className="tagline loginTagline">
            reducing friction
          </p>
          <p className="loginLede">
            Pick a companion, explore the places around you, and share what you have with your community.
          </p>
        </div>

        <div className="loginAuthWrap">
          {magicError && (
            <p className="error loginMagicError" role="alert" style={{ maxWidth: 360, marginBottom: '0.85rem', fontSize: '0.85rem' }}>
              {magicError}
            </p>
          )}
          <AuthPanel />

          <a className="loginAboutLink" href="/about">
            <span className="loginAboutPlay" aria-hidden="true">▶</span>
            <span className="loginAboutCopy">
              <strong>See how Loob works</strong>
              <small>Take the visual tour in 60 seconds</small>
            </span>
            <span className="loginAboutArrow" aria-hidden="true">→</span>
          </a>

          {FEATURES.guestAccess && (
            <div className="loginAltActions">
              <button
                className="actionButton secondary"
                onClick={() => handleStayAnonymous()}
                disabled={busy}
              >
                {busy ? "Launching..." : "Continue as guest"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
