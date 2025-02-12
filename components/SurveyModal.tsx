import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaLock, FaMapMarkedAlt, FaExternalLinkAlt, FaClock, FaCoins } from 'react-icons/fa';
import './SurveyModal.css';

interface Survey {
  id: string;
  title: string;
  description: string;
  duration: string;
  compensation: string;
  institution: string;
  studyType?: string;
  tags?: string[];
  surveyUrl?: string;
}

interface SurveyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSurvey: (survey: Survey) => void;
  onViewPsyDAO?: () => void;
}

const availableSurveys: Survey[] = [
  {
    id: 'psydao-integration-1',
    title: 'PsyDAO Integration Practices Study',
    description: 'Help us understand the effectiveness of different integration practices and harm reduction techniques in various settings.',
    duration: '15-20 minutes',
    compensation: '50 LOOB tokens',
    institution: 'PsyDAO Research Division'
  },
  {
    id: 'psydao-kit-feedback',
    title: 'Trip Kit Effectiveness Survey',
    description: 'Share your experiences with PsyDAO trip kits to help improve harm reduction tools and practices.',
    duration: '10-15 minutes',
    compensation: '30 LOOB tokens',
    institution: 'PsyDAO Safety Committee'
  },
  {
    id: 'community-wellbeing',
    title: 'Community Wellbeing Assessment',
    description: 'Contribute to our ongoing study of community health and support systems within psychedelic spaces.',
    duration: '20-25 minutes',
    compensation: '75 LOOB tokens',
    institution: 'PsyDAO & Berlin Institute for Consciousness Research'
  }
];

const SurveyModal: React.FC<SurveyModalProps> = ({ 
  isOpen, 
  onClose, 
  onSelectSurvey,
  onViewPsyDAO 
}) => {
  const [selectedSurvey, setSelectedSurvey] = useState<Survey | null>(null);
  const [view, setView] = useState<'list' | 'detail'>('list');

  if (!isOpen) return null;

  const handleSurveyClick = (survey: Survey) => {
    setSelectedSurvey(survey);
    setView('detail');
  };

  const handleBack = () => {
    setSelectedSurvey(null);
    setView('list');
  };

  const handleStartSurvey = (survey: Survey) => {
    if (survey.surveyUrl) {
      window.open(survey.surveyUrl, '_blank');
    }
    onSelectSurvey(survey);
  };

  return (
    <motion.div
      className="survey-modal-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div 
        className="survey-modal-container"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", duration: 0.5 }}
      >
        <AnimatePresence mode="wait">
          {view === 'list' ? (
            <motion.div
              key="list-view"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              <div className="modal-header">
                <div className="companion-message">
                  <div className="companion-avatar">
                    🌟
                  </div>
                  <div className="message-content">
                    <h2 className="message-text">
                      That's wonderful that you're interested in contributing to our collective understanding! Here are the current opportunities:
                    </h2>
                  </div>
                </div>
              </div>

              <div className="contribution-options">
                {/* PsyDAO Trip Kit Option */}
                <motion.div 
                  className="option-card"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="option-header">
                    <h3 className="option-title">Explore PsyDAO Trip Kits</h3>
                    <span className="option-reward">Hands-on Experience</span>
                  </div>
                  <p className="option-description">
                    Get hands-on experience with PsyDAO's innovative harm reduction tools and provide valuable feedback to help improve community safety.
                  </p>
                  <div className="option-footer">
                    <span className="option-meta">
                      <FaMapMarkedAlt className="inline mr-2" />
                      Available in Berlin
                    </span>
                    <button 
                      className="action-button primary-button"
                      onClick={onViewPsyDAO}
                    >
                      View Trip Kits →
                    </button>
                  </div>
                </motion.div>

                {/* Research Studies */}
                {availableSurveys.map((survey) => (
                  <motion.div
                    key={survey.id}
                    className="option-card"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleSurveyClick(survey)}
                  >
                    <div className="option-header">
                      <h3 className="option-title">{survey.title}</h3>
                      <span className="option-reward">{survey.compensation}</span>
                    </div>
                    <p className="option-description">{survey.description}</p>
                    <div className="option-footer">
                      <div className="option-meta-group">
                        <span className="option-meta">
                          <FaClock className="inline mr-1" />
                          {survey.duration}
                        </span>
                        <span className="option-meta">
                          <FaCoins className="inline mr-1" />
                          {survey.compensation}
                        </span>
                      </div>
                      <button 
                        className="action-button secondary-button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSurveyClick(survey);
                        }}
                      >
                        Learn More →
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="detail-view"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="survey-detail-view"
            >
              {selectedSurvey && (
                <>
                  <div className="modal-header">
                    <button
                      onClick={handleBack}
                      className="back-button"
                    >
                      ← Back to Studies
                    </button>
                    <h2 className="detail-title">{selectedSurvey.title}</h2>
                  </div>

                  <div className="detail-content">
                    <div className="detail-meta">
                      <div className="meta-item">
                        <FaClock className="meta-icon" />
                        <span>{selectedSurvey.duration}</span>
                      </div>
                      <div className="meta-item">
                        <FaCoins className="meta-icon" />
                        <span>{selectedSurvey.compensation}</span>
                      </div>
                      {selectedSurvey.institution && (
                        <div className="meta-item">
                          <span className="institution">{selectedSurvey.institution}</span>
                        </div>
                      )}
                    </div>

                    <div className="detail-description">
                      <p>{selectedSurvey.description}</p>
                    </div>

                    {selectedSurvey.tags && (
                      <div className="detail-tags">
                        {selectedSurvey.tags.map((tag) => (
                          <span key={tag} className="tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="detail-actions">
                      <button
                        className="action-button primary-button"
                        onClick={() => handleStartSurvey(selectedSurvey)}
                      >
                        Start Survey <FaExternalLinkAlt className="inline ml-2" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="modal-footer">
          <div className="footer-content">
            <div className="privacy-note">
              <FaLock className="privacy-icon" />
              <span>All contributions are anonymous and follow ethical research guidelines</span>
            </div>
            <button
              onClick={onClose}
              className="action-button secondary-button"
            >
              Close
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default SurveyModal; 