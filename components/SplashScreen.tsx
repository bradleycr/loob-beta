"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGlobalState } from "./GlobalStateContext";
import { useAuth } from "../hooks/useAuth";
import LoobrarySignUp from "./SignUp";
import { CompanionSelection } from './CompanionSelection';
import ForgotPassword from './ForgotPassword';
import "./SplashScreen.css";
import Image from 'next/image';

export const SplashScreen: React.FC<{ onClose?: () => void, onComplete?: () => void }> = ({ onClose, onComplete }) => {
  const { setSessionId } = useGlobalState();
  const { login, error: loginError, isLoading, updateCompanion } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"introPhase" | "loginPhase" | "signupPhase" | "forgotPasswordPhase" | "companionPhase" | "closing">("introPhase");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [selectedCompanion, setSelectedCompanion] = useState(null);

  // Handle completion callback (works with both prop names)
  const handleCompletion = () => {
    if (onComplete) {
      onComplete();
    } else if (onClose) {
      onClose();
    }
  };

  // Common styles
  const fontStyle = { 
    fontFamily: "var(--font-loob, 'Comfortaa'), 'Quicksand', 'Outfit', 'Nunito', 'Varela Round', sans-serif",
    fontWeight: 900,
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale"
  };

  useEffect(() => {
    // Set mounted immediately to avoid jittering
    setMounted(true);
    
    if (phase === "introPhase") {
      const timer = setTimeout(() => {
        setPhase("loginPhase");
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [phase]);

  const handleLogin = async () => {
    console.log('[SplashScreen] Attempting login');
    
    const result = await login(username, password);
    
    if (result.success) {
      console.log('[SplashScreen] Login successful');
      
      if (!result.hasExistingCompanion) {
        console.log('[SplashScreen] Moving to companion selection phase');
        // Transition to companion selection if no existing companion
        setPhase("companionPhase");
      } else {
        console.log('[SplashScreen] Moving to closing phase');
        setPhase("closing");
        setTimeout(() => handleCompletion(), 1000);
      }
    } else {
      console.error('[SplashScreen] Login error:', result.error);
    }
  };

  const handleStayAnonymous = () => {
    console.log('[SplashScreen] Anonymous login temporarily disabled');
    
    // Create a simple toast message
    const toastContainer = document.createElement('div');
    toastContainer.style.position = 'fixed';
    toastContainer.style.bottom = '20px';
    toastContainer.style.left = '50%';
    toastContainer.style.transform = 'translateX(-50%)';
    toastContainer.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
    toastContainer.style.color = 'white';
    toastContainer.style.padding = '12px 24px';
    toastContainer.style.borderRadius = '8px';
    toastContainer.style.zIndex = '10000';
    toastContainer.style.fontFamily = 'var(--font-family-primary)';
    toastContainer.style.fontSize = '14px';
    toastContainer.style.textAlign = 'center';
    toastContainer.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.2)';
    toastContainer.textContent = '✨ Anonymous Login Coming Soon ✨';
    
    document.body.appendChild(toastContainer);
    
    // Remove the toast after 3 seconds
    setTimeout(() => {
      if (toastContainer.parentNode) {
        toastContainer.parentNode.removeChild(toastContainer);
      }
    }, 3000);
    
    // Original code is commented out below
    /*
    const anonId = `anon-${Math.random().toString(36).substr(2, 9)}`;
    const userData = {
      userId: anonId,
      pseudonym: 'Anonymous User',
      email: undefined,
      phone: undefined,
      isAnonymous: true,
      hasChosenCompanion: false,
      activeCompanion: null,
      discoveredCompanions: [],
      connectedLoobricates: []
    };
    
    setUserState(userData);
    setSessionId(generateSessionId());
    localStorage.setItem('userState', JSON.stringify(userData));
    console.log('[SplashScreen] Anonymous user state saved');
    
    setPhase("closing");
    setTimeout(() => handleCompletion(), 1000);
    */
  };

  const handleSignUpComplete = () => {
    console.log('[SplashScreen] Sign up completed, moving to companion selection');
    // After signup, move to companion selection
    setPhase("companionPhase");
  };

  const handleCompanionSelected = (companion) => {
    console.log('[SplashScreen] Companion selected:', companion);
    setSelectedCompanion(companion);
    
    try {
      const success = updateCompanion(companion);
      
      if (success) {
        setPhase("closing");
        setTimeout(() => handleCompletion(), 1000);
      } else {
        console.error('[SplashScreen] Failed to update companion');
      }
    } catch (error) {
      console.error('[SplashScreen] Error updating companion:', error);
    }
  };

  if (!mounted) {
    return (
      <div className="splashScreen">
        <div className="gridBackground" />
        <div className="content intro">
          <div className="centeredLogo">
            <Image 
              src="/LoobLogo.png"
              alt="Loob Logo"
              width={80}
              height={80}
              className="introLogo"
              priority={true}
              loading="eager"
            />
          </div>
        </div>
      </div>
    );
  }

  const headerContainerStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '2rem',
    gap: '0.5rem'
  };

  return (
    <motion.div 
      className={`splashScreen ${phase === "closing" ? "closing" : ""}`}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
      data-testid="motion-splashScreen"
    >
      <div className="gridBackground" />
      
      <div className="splashScreenContent">
        {phase !== "forgotPasswordPhase" && (
          <div style={headerContainerStyle}>
            <Image 
              src="/LoobLogo.png"
              alt="Loob Logo"
              width={70}
              height={70}
              priority={true}
            />
            <h1 className="splashTitle" style={{ margin: 0 }}>Loob</h1>
          </div>
        )}

        {/* Developer Tools Section - Positioned at top right for desktop only */}
        <div className="devToolsCorner">
          <div className="devToolsLinks">
            <a 
              href="/rag-evaluation" 
              target="_blank" 
              rel="noopener noreferrer"
              className="devToolLink"
            >
              RAG Evaluation Tool
            </a>
            <a 
              href="/api/rag-diagnostic?query=camps+with+yoga" 
              target="_blank" 
              rel="noopener noreferrer"
              className="devToolLink"
            >
              RAG Diagnostic
            </a>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {phase === "loginPhase" && (
            <motion.div 
              className="inputContainer"
              key="login-form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <input
                type="text"
                placeholder="Enter your pseudonym"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="pseudonymInput"
                disabled={isLoading}
              />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pseudonymInput"
                disabled={isLoading}
              />
              {loginError && <p className="error">{loginError}</p>}
              <button
                className="actionButton"
                onClick={handleLogin}
                disabled={isLoading}
              >
                {isLoading ? "Logging in..." : "Log In"}
              </button>
              <button
                className="actionButton secondary"
                onClick={handleStayAnonymous}
                disabled={isLoading}
              >
                Stay Anonymous
              </button>
              <p className="createAccountText">
                <span className="linkText" onClick={() => setPhase("signupPhase")}>
                  Sign up
                </span> or <span className="linkText" onClick={() => setPhase("forgotPasswordPhase")}>
                  Forgot password?
                </span>
              </p>
            </motion.div>
          )}

          {phase === "signupPhase" && (
            <motion.div
              key="signup-form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <LoobrarySignUp
                onBack={() => setPhase("loginPhase")}
                onExplore={handleSignUpComplete}
              />
            </motion.div>
          )}

          {phase === "forgotPasswordPhase" && (
            <motion.div
              key="forgot-password-form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              style={{ width: '100%' }}
            >
              <ForgotPassword
                onBack={() => setPhase("loginPhase")}
              />
            </motion.div>
          )}

          {phase === "companionPhase" && (
            <motion.div
              key="companion-selection"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <CompanionSelection
                isOpen={true}
                onClose={() => {
                  console.log('[SplashScreen] Companion selection closed');
                  setPhase("closing");
                  setTimeout(() => handleCompletion(), 1000);
                }}
                onSelect={handleCompanionSelected}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

