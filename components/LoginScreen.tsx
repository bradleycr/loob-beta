"use client";

import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../hooks/useAuth";
import ForgotPassword from './ForgotPassword';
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
  // Create a unique instance ID for debugging
  const instanceId = useRef(`login-${++instanceCounter}`);
  console.log(`[LoginScreen ${instanceId.current}] Initializing`);
  
  const { login, error: loginError, isLoading } = useAuth();
  
  // State management
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"loginPhase" | "forgotPasswordPhase">("loginPhase");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [isProcessingLogin, setIsProcessingLogin] = useState(false);
  const [showSignUp, setShowSignUp] = useState<boolean>(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log(`[LoginScreen ${instanceId.current}] Cleaning up`);
      setMounted(false);
      setIsProcessingLogin(false);
      setIsTransitioning(false);
    };
  }, [instanceId]);

  // Initial setup
  useEffect(() => {
    if (!mounted) {
      console.log(`[LoginScreen ${instanceId.current}] Setting up component`);
      setMounted(true);
    }
  }, [mounted, instanceId]);

  const handleLogin = async () => {
    if (!mounted || isLoading || isProcessingLogin || isProcessing) {
      console.log(`[LoginScreen ${instanceId.current}] Login attempt blocked:`, {
        mounted,
        isLoading,
        isProcessingLogin,
        isProcessing
      });
      return;
    }
    
    console.log(`[LoginScreen ${instanceId.current}] Attempting login for: ${username}`);
    setIsProcessingLogin(true);
    
    try {
      // For integration callbacks like Telegram/OMI, use the direct callback approach
      // to maintain compatibility with external systems
      if (onComplete && (window.location.pathname.includes('/telegram') || 
                         window.location.pathname.includes('/omi'))) {
        console.log(`[LoginScreen ${instanceId.current}] Using direct callback for external integration`);
        onComplete(username, password);
        return;
      }
      
      // Standard login flow for regular users
      console.log(`[LoginScreen ${instanceId.current}] Using useAuth login`);
      const result = await login({
        pseudonym: username,
        password: password,
        isAnonymous: false // Explicitly set isAnonymous to false
      });
      
      if (!result.success) {
        console.error(`[LoginScreen ${instanceId.current}] Login failed:`, result.error);
        setIsProcessingLogin(false);
        return; // Exit early, error will be displayed via loginError
      }
      
      console.log(`[LoginScreen ${instanceId.current}] Login successful`, {
        userId: result.user?.userId,
        isAnonymous: false
      });
      
      // Allow a brief delay for state to propagate
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Finally call onComplete if provided
      if (onComplete) {
        console.log(`[LoginScreen ${instanceId.current}] Calling onComplete handler`);
        onComplete(username, password);
      }
      
      setIsProcessingLogin(false);
    } catch (error) {
      console.error(`[LoginScreen ${instanceId.current}] Login error:`, error);
      setIsProcessingLogin(false);
    }
  };

  const handleStayAnonymous = () => {
    console.log(`[LoginScreen ${instanceId.current}] Anonymous login temporarily disabled`);
  };

  const handleSignUp = () => {
    if (isTransitioning) return;
    
    console.log(`[LoginScreen ${instanceId.current}] Switching to sign-up view`);
    setIsTransitioning(true);
    setShowSignUp(true);
  };

  // Early return if not mounted
  if (!mounted) {
    return null;
  }

  if (showSignUp) {
    return (
      <SignUpScreen 
        onClose={() => {
          setIsTransitioning(false);
          setShowSignUp(false);
        }}
        onComplete={onComplete}
      />
    );
  }

  const headerContainerStyle = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '2.5rem',
  };

  return (
    <motion.div 
      className="loginScreen splashScreen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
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
            frictionless burns
          </p>
        </div>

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
              style={{ maxWidth: '320px', width: '100%' }}
            >
              <input
                type="text"
                placeholder="Enter your pseudonym"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="pseudonymInput"
                disabled={isLoading || isProcessingLogin}
                style={{ marginBottom: '0.85rem' }}
              />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pseudonymInput"
                disabled={isLoading || isProcessingLogin}
                style={{ marginBottom: '1.25rem' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleLogin();
                  }
                }}
              />
              {loginError && <p className="error" style={{ marginBottom: '0.85rem', fontSize: '0.85rem', color: '#f87171' }}>{loginError}</p>}
              <button
                className="actionButton"
                onClick={handleLogin}
                disabled={isLoading || isProcessingLogin}
                style={{ marginBottom: '0.85rem' }}
              >
                {isLoading || isProcessingLogin ? "Logging in..." : "Log In"}
              </button>
              <button
                className="actionButton secondary"
                onClick={handleStayAnonymous}
                disabled={isLoading || isProcessingLogin}
                style={{ marginBottom: '1.75rem' }}
              >
                Stay Anonymous
              </button>
              <p className="createAccountText" style={{ 
                margin: 0, 
                fontSize: '0.85rem', 
                opacity: 0.9,
                letterSpacing: '0.3px',
                textAlign: 'center'
              }}>
                <span className="linkText" onClick={handleSignUp}>
                  Sign up
                </span> or <span className="linkText" onClick={() => setPhase("forgotPasswordPhase")}>
                  Forgot password?
                </span>
              </p>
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
        </AnimatePresence>
      </div>
    </motion.div>
  );
}; 