"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGlobalState } from "./GlobalStateContext";
import LoobrarySignUp from "./SignUp";
import { CompanionSelection } from './CompanionSelection';
import "./SplashScreen.css";
import Image from 'next/image';

export const SplashScreen: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { setUserState, setSessionId } = useGlobalState();
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"introPhase" | "loginPhase" | "signupPhase" | "companionPhase" | "closing">("introPhase");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [loginError, setLoginError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedCompanion, setSelectedCompanion] = useState(null);

  // Common styles
  const fontStyle = { 
    fontFamily: "var(--font-loob, 'Comfortaa'), 'Quicksand', 'Outfit', 'Nunito', 'Varela Round', sans-serif",
    fontWeight: 900,
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale"
  };

  useEffect(() => {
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
    setLoginError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pseudonym: username.trim(), password }),
      });

      const data = await response.json();
      console.log('[SplashScreen] Login response:', data);

      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }

      // Check if user has a previously chosen companion
      const hasExistingCompanion = data.user.activeCompanion || data.user.hasChosenCompanion;
      console.log('[SplashScreen] User has existing companion:', hasExistingCompanion);

      const userData = {
        userId: data.user._id,
        pseudonym: data.user.pseudonym,
        email: data.user.email || null,
        phone: data.user.phone || null,
        isAnonymous: false,
        hasChosenCompanion: hasExistingCompanion,
        activeCompanion: data.user.activeCompanion || null,
        discoveredCompanions: data.user.discoveredCompanions || [],
        connectedLoobricates: data.user.connectedLoobricates || []
      };

      console.log('[SplashScreen] Setting user state:', userData);
      setUserState(userData);
      
      const newSessionId = generateSessionId();
      setSessionId(newSessionId);
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userState', JSON.stringify(userData));
      console.log('[SplashScreen] User state saved to localStorage');

      if (!hasExistingCompanion) {
        console.log('[SplashScreen] Moving to companion selection phase');
        // Transition to companion selection if no existing companion
        setPhase("companionPhase");
      } else {
        console.log('[SplashScreen] Moving to closing phase');
        setPhase("closing");
        setTimeout(() => onClose(), 1000);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[SplashScreen] Login error:', errorMessage);
      setLoginError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleStayAnonymous = () => {
    console.log('[SplashScreen] Setting up anonymous user');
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
    setTimeout(() => onClose(), 1000);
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
      const userStateStr = localStorage.getItem('userState');
      console.log('[SplashScreen] Current user state from storage:', userStateStr);
      
      const userState = JSON.parse(userStateStr || '{}');
      const updatedState = {
        ...userState,
        hasChosenCompanion: true,
        activeCompanion: companion
      };
      
      console.log('[SplashScreen] Updating user state with companion:', updatedState);
      setUserState(updatedState);
      localStorage.setItem('userState', JSON.stringify(updatedState));
      
      setPhase("closing");
      setTimeout(() => onClose(), 1000);
    } catch (error) {
      console.error('[SplashScreen] Error updating companion:', error);
    }
  };

  const generateSessionId = () => {
    return `session-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  };

  if (!mounted) {
    return (
      <div className="splashScreen">
        <div className="gridBackground" />
        <div className="content intro">
          <div className="centeredLogo">
            <Image 
              src="/favicon.ico"
              alt="Loob Logo"
              width={48}
              height={48}
              className="introLogo"
              priority={true}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className={`splashScreen ${phase === "closing" ? "closing" : ""}`}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="gridBackground" />
      
      <AnimatePresence mode="wait">
        {phase === "introPhase" && (
          <motion.div 
            key="intro"
            className="content intro"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="centeredLogo">
              <Image 
                src="/favicon.ico"
                alt="Loob Logo"
                width={48}
                height={48}
                className="introLogo"
                priority={true}
              />
            </div>
          </motion.div>
        )}

        {phase === "loginPhase" && (
          <motion.div 
            key="login"
            className="content login"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <div className="titleSection">
              <h1 className="mainTitle" style={fontStyle}>Loob</h1>
              <h2 className="superSubtitle" style={fontStyle}>collective intelligence for frictionless burns</h2>
            </div>
            <div className="inputContainer">
              <input
                type="text"
                placeholder="Enter your pseudonym"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="pseudonymInput"
                disabled={loading}
              />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pseudonymInput"
                disabled={loading}
              />
              {loginError && <p className="error">{loginError}</p>}
              <button
                className="actionButton"
                onClick={handleLogin}
                disabled={loading}
              >
                {loading ? "Logging in..." : "Log In"}
              </button>
              <button
                className="actionButton secondary"
                onClick={handleStayAnonymous}
                disabled={loading}
              >
                Stay Anonymous
              </button>
              <p className="createAccountText" onClick={() => setPhase("signupPhase")}>
                Don't have an account? <span className="linkText">Sign up</span>
              </p>
            </div>
          </motion.div>
        )}

        {phase === "signupPhase" && (
          <motion.div 
            key="signup"
            className="content signup"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <LoobrarySignUp
              onBack={() => setPhase("loginPhase")}
              onExplore={handleSignUpComplete}
            />
          </motion.div>
        )}

        {phase === "companionPhase" && (
          <motion.div
            key="companion"
            className="content companion"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <CompanionSelection
              isOpen={true}
              onClose={() => {
                console.log('[SplashScreen] Companion selection closed');
                setPhase("closing");
                setTimeout(() => onClose(), 1000);
              }}
              onSelect={handleCompanionSelected}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

