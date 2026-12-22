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

  return (
    <motion.div
      className="loginScreen splashScreen signUpScreenWrap"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
      data-testid="motion-signupScreen"
    >
      <div className="gridBackground" />

      <div className="splashScreenContent">
        <div className="loginHeader signUpHeader">
          <div className="logoTitleContainer">
            <Image
              src="/LoobLogo.png"
              alt="Loob Logo"
              width={58}
              height={58}
              priority={true}
              className="loginLogo signUpLogo"
            />
            <h1 className="splashTitle loginTitle signUpTitle">Loob</h1>
          </div>
        </div>

        <motion.div
          key="signup-form"
          className="signUpAuthWrap"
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
