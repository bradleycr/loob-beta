import React from 'react';
import { render, screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { SurveyModal } from '../SurveyModal';

describe('SurveyModal', () => {
  const mockSurvey = {
    id: 'test-survey-1',
    title: 'Test Survey',
    description: 'A test survey description',
    type: 'public' as const,
    duration: '10 minutes',
    reward: '50 LOOB tokens',
    url: 'https://example.com/survey'
  };

  it('renders without crashing', () => {
    renderWithProviders(
      <SurveyModal
        isOpen={true}
        onClose={() => {}}
        onSelect={() => {}}
        surveys={[mockSurvey]}
      />
    );
    expect(screen.getByText('Available Surveys')).toBeInTheDocument();
  });

  it('displays survey information when provided', () => {
    renderWithProviders(
      <SurveyModal
        isOpen={true}
        onClose={() => {}}
        onSelect={() => {}}
        surveys={[mockSurvey]}
      />
    );
    expect(screen.getByText('Test Survey')).toBeInTheDocument();
    expect(screen.getByText('A test survey description')).toBeInTheDocument();
    expect(screen.getByText('50 LOOB tokens')).toBeInTheDocument();
  });
});
