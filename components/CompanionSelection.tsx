import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Companion } from './CompanionManager';
import { useGlobalState } from './GlobalStateContext';
import './CompanionSelection.css';

interface CompanionSelectionProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (companion: Companion) => void;
  initialCompanion?: Companion;
}

const defaultCompanions: Companion[] = [
  {
    id: 'logis',
    name: 'Logis',
    description: 'The Architect\'s Companion - Master of event logistics and resource tracking',
    systemPrompt: 'You are Logis, the Architect\'s Companion, an expert in event logistics, resource tracking, and planning.',
    icon: '🏗️',
    traits: ['Organized', 'Efficient', 'Strategic'],
    level: 1
  },
  {
    id: 'harmoni',
    name: 'Harmoni',
    description: 'The Explorer\'s Companion - Guide for vibe curation and conscious exploration',
    systemPrompt: 'You are Harmoni, the Explorer\'s Companion, specializing in vibe curation, harm reduction, and integration practices.',
    icon: '🌟',
    traits: ['Intuitive', 'Mindful', 'Supportive'],
    level: 1
  },
  {
    id: 'nexus',
    name: 'Nexus',
    description: 'The Alchemist\'s Companion - Catalyst for resource-sharing and connections',
    systemPrompt: 'You are Nexus, the Alchemist\'s Companion, focused on resource-sharing, network building, and community connections.',
    icon: '🔮',
    traits: ['Connected', 'Collaborative', 'Visionary'],
    level: 1
  }
];

const CompanionSelection: React.FC<CompanionSelectionProps> = ({ 
  isOpen, 
  onClose, 
  onSelect,
  initialCompanion
}) => {
  const { setUserState } = useGlobalState();
  const [selectedCompanion, setSelectedCompanion] = useState<Companion | null>(null);
  const [phase, setPhase] = useState<'intro' | 'selection' | 'ritual' | 'completion'>('intro');
  const [dialogText, setDialogText] = useState('Welcome, seeker. To begin your journey with Loob, you must choose a companion. Each has unique gifts to share, and while you start with one, you may discover others along your path.');
  const [typedText, setTypedText] = useState('');
  const [isTyping, setIsTyping] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setSelectedCompanion(null);
      setPhase('intro');
      setCurrentIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    
    const typeText = async () => {
      setIsTyping(true);
      setTypedText('');
      
      for (let i = 0; i <= dialogText.length; i++) {
        await new Promise(resolve => {
          timeoutId = setTimeout(resolve, 30);
        });
        setTypedText(dialogText.slice(0, i));
      }
      
      setIsTyping(false);
    };

    typeText();

    return () => clearTimeout(timeoutId);
  }, [dialogText]);

  const handleCompanionSelect = (companion: Companion) => {
    setSelectedCompanion(companion);
    setDialogText(`Ah, you are drawn to ${companion.name}. Their energy resonates with yours. Shall we begin the summoning?`);
  };

  const handleBeginRitual = () => {
    if (!selectedCompanion) return;
    
    setPhase('ritual');
    setDialogText(`Close your eyes. Feel the energy building as we summon ${selectedCompanion.name}...`);
    
    setTimeout(() => {
      setDialogText(`${selectedCompanion.name} approaches...`);
      setTimeout(() => {
        setDialogText(`${selectedCompanion.name} has been summoned! They are now your companion.`);
        setTimeout(() => {
          setPhase('completion');
          setDialogText(`${selectedCompanion.name} is ready to assist you on your journey.`);
        }, 2000);
      }, 2000);
    }, 2000);
  };

  const handleConfirm = async () => {
    if (selectedCompanion) {
      // Get current state to preserve existing discovered companions
      const existingState = localStorage.getItem('userState');
      const parsedState = existingState ? JSON.parse(existingState) : {};
      const existingDiscovered = parsedState.discoveredCompanions || [];

      // Create new state with merged discovered companions
      const newState = {
        activeCompanion: selectedCompanion,
        hasChosenCompanion: true,
        discoveredCompanions: [...new Set([...existingDiscovered, selectedCompanion.id])]
      };

      // Update local state
      setUserState(newState);
      
      // Update localStorage
      const userState = localStorage.getItem('userState');
      if (userState) {
        const parsedState = JSON.parse(userState);
        const updatedState = {
          ...parsedState,
          ...newState
        };
        localStorage.setItem('userState', JSON.stringify(updatedState));

        // Persist to AstraDB
        try {
          const response = await fetch(`/api/users/${parsedState.userId}/companions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(newState)
          });

          if (!response.ok) {
            console.error('Failed to persist companion data to AstraDB');
          }
        } catch (error) {
          console.error('Error persisting companion data:', error);
        }
      }
      
      onSelect(selectedCompanion);
      onClose();
    }
  };

  const handleContinue = () => {
    if (phase === 'intro') {
      setPhase('selection');
      setDialogText('Three unique companions await. Feel their energy and choose the one that resonates with your spirit...');
    }
  };

  const handleNext = () => {
    setCurrentIndex((prevIndex) => (prevIndex + 1) % defaultCompanions.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prevIndex) => 
      prevIndex === 0 ? defaultCompanions.length - 1 : prevIndex - 1
    );
  };

  if (!isOpen) return null;

  return (
    <motion.div
      className="companion-selection-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="companion-selection-container">
        <div className="companion-selection-content">
          <div className="professor-section">
            <div className="professor-avatar">🧙‍♂️</div>
            <motion.div 
              className="dialog-box"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <p className={`dialog-text ${isTyping ? 'typing' : ''}`}>
                {typedText}
              </p>
            </motion.div>
          </div>

          <AnimatePresence mode="wait">
            {phase === 'intro' && (
              <motion.button
                onClick={handleContinue}
                className="btn btn-primary w-full sm:w-auto mx-auto"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Begin Your Journey
              </motion.button>
            )}

            {phase === 'selection' && (
              <motion.div 
                className="companion-carousel"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div 
                  className="carousel-container"
                  style={{ transform: `translateX(-${currentIndex * 100}%)` }}
                >
                  {defaultCompanions.map((companion, index) => (
                    <motion.div
                      key={companion.id}
                      className={`companion-card ${selectedCompanion?.id === companion.id ? 'selected' : ''}`}
                      onClick={() => handleCompanionSelect(companion)}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <div className="companion-icon">{companion.icon}</div>
                      <h3 className="companion-name">{companion.name}</h3>
                      <p className="companion-description">{companion.description}</p>
                      <div className="companion-traits">
                        {(companion.traits ?? []).map((trait) => (
                          <span key={trait} className="trait-tag">
                            {trait}
                          </span>
                        ))}
                      </div>
                    </motion.div>
                  ))}
                </div>

                <div className="carousel-controls">
                  <button 
                    onClick={handlePrev}
                    className="carousel-nav"
                    aria-label="Previous companion"
                  >
                    ←
                  </button>

                  <div className="carousel-dots">
                    {defaultCompanions.map((_, index) => (
                      <div
                        key={index}
                        className={`carousel-dot ${index === currentIndex ? 'active' : ''}`}
                        onClick={() => setCurrentIndex(index)}
                      />
                    ))}
                  </div>

                  <button 
                    onClick={handleNext}
                    className="carousel-nav"
                    aria-label="Next companion"
                  >
                    →
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {selectedCompanion && phase === 'selection' && !isTyping && (
            <motion.button
              onClick={handleBeginRitual}
              className="btn btn-primary w-full sm:w-auto mx-auto mt-4"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Begin Summoning
            </motion.button>
          )}

          {phase === 'completion' && !isTyping && (
            <motion.button
              onClick={handleConfirm}
              className="btn btn-primary w-full sm:w-auto mx-auto mt-4"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Begin Your Journey
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default CompanionSelection; 