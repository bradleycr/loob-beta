"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { useAuth } from "../hooks/useAuth";
import StarterCompanionPicker from './StarterCompanionPicker';
import "./SplashScreen.css";
import Image from 'next/image';
import LoobrarySignUp from './SignUp';

// Use the shared Companion type so CompanionSelection/CreateMemory agree
import type { Companion } from './CompanionManager';

export const SignUpScreen: React.FC<{
  onClose?: () => void;
  onComplete?: () => void;
}> = ({ onClose, onComplete }) => {
  const { updateCompanion } = useAuth();

  // State management
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"signupPhase" | "companionPhase">("signupPhase");

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSignUpComplete = useCallback(() => {
    // Account created — the first bond is the last step of onboarding.
    setPhase("companionPhase");
  }, []);

  const handleCompanionSelected = useCallback(async (companion: Companion) => {
    // Persist the first bond (state + server via setActiveCompanion). The picker
    // keeps showing the bonded screen; onEnter finishes the onboarding flow.
    await updateCompanion(companion);
  }, [updateCompanion]);

  if (!mounted) return null;

  if (phase === "companionPhase") {
    return (
      <StarterCompanionPicker
        isOpen={true}
        dismissible={false}
        onClose={() => onClose?.()}
        onSelect={handleCompanionSelected}
        onEnter={() => onComplete?.()}
      />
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
      className="splashScreen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
      data-testid="motion-signupScreen"
    >
      <div className="gridBackground" />

      <div className="splashScreenContent">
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

        <motion.div
          key="signup-form"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <LoobrarySignUp
            onBack={() => onClose?.()}
            onExplore={handleSignUpComplete}
          />
        </motion.div>
      </div>
    </motion.div>
  );
};
