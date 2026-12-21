"use client";

import React from 'react';
import AuthPanel from './AuthPanel';
import './SignUp.css';

interface LoobrarySignUpProps {
  onBack?: () => void;
  onExplore?: () => void;
}

/**
 * Sign-up step of the account-creation flow. One modern form (email + password + optional display
 * name, or a password-free email link) handled by AuthPanel — no multi-step "contact info" detour.
 * After the account exists, SignUpScreen moves on to choose a companion.
 */
const LoobrarySignUp: React.FC<LoobrarySignUpProps> = ({ onBack, onExplore }) => {
  return (
    <div className="signupScreen modernSignUp">
      <div className="formContainer modernSignUpContainer">
        <div className="formHeader modernSignUpHeader">
          {onBack && (
            <button
              type="button"
              className="backButton"
              onClick={onBack}
              aria-label="Go back to login screen"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M6 18L18 6M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          )}
        </div>

        <h2 className="modernSignUpTitle">Create your Loob account</h2>
        <p className="modernSignUpSubtitle">
          Email and password, or just a sign-in link — your call.
        </p>

        <AuthPanel
          initialMode="signup"
          allowModeSwitch={false}
          onSuccess={() => onExplore?.()}
        />
      </div>
    </div>
  );
};

export default LoobrarySignUp;
