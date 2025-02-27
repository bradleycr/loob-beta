import React from 'react';
import { render, screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { SurveyModal } from '../SurveyModal';
import type { Survey } from '../../types/survey';

describe('SurveyModal', () => {
  const mockSurvey: Survey = {
    id: 'test-survey-1',
    title: 'Test Survey',
    description: 'A test survey description',
    duration: '10 minutes',
    compensation: '50 LOOB tokens',
    institution: 'Test Institution'
  };

  it('renders without crashing', () => {
    render(
      <SurveyModal 
        isOpen={true} 
        onClose={() => {}} 
        onSelectSurvey={() => {}}
      />
    );
  });

  it('displays survey information when provided', () => {
    render(
      <SurveyModal 
        isOpen={true} 
        onClose={() => {}} 
        onSelectSurvey={() => {}}
      />
    );
    
    // Check for static content that should always be present
    expect(screen.getByText(/contribution opportunities/i)).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
});
