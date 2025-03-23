import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DailyDump } from '../DailyDump';
import { GlobalStateProvider } from '../GlobalStateContext';
import '@testing-library/jest-dom';

// Mock the ImmersiveAudioRecorder component
jest.mock('../ImmersiveAudioRecorder', () => ({
  ImmersiveAudioRecorder: ({ onRecordingComplete, onClose }: any) => (
    <div data-testid="immersive-recorder">
      <button 
        data-testid="complete-recording" 
        onClick={() => onRecordingComplete(new Blob())}
      >
        Complete Recording
      </button>
      <button 
        data-testid="close-recorder" 
        onClick={onClose}
      >
        Close
      </button>
    </div>
  )
}));

// Mock the AudioRecorder component
jest.mock('../AudioRecorder', () => ({
  AudioRecorder: ({ onRecordingComplete, onError }: any) => (
    <div data-testid="audio-recorder">
      <button 
        data-testid="complete-basic-recording" 
        onClick={() => onRecordingComplete(new Blob())}
      >
        Complete Basic Recording
      </button>
      <button 
        data-testid="trigger-error" 
        onClick={() => onError('Test error')}
      >
        Trigger Error
      </button>
    </div>
  )
}));

// Mock the DailyDumpArchive component
jest.mock('../DailyDumpArchive', () => ({
  DailyDumpArchive: ({ onClose }: any) => (
    <div data-testid="archive-view">
      <button data-testid="close-archive" onClick={onClose}>Close Archive</button>
    </div>
  )
}));

// Mock fetch
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ transcription: 'Test transcription' }),
    text: () => Promise.resolve('')
  })
) as jest.Mock;

const renderDailyDump = (props = {}) => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onDumpComplete: jest.fn()
  };

  return render(
    <GlobalStateProvider>
      <DailyDump {...defaultProps} {...props} />
    </GlobalStateProvider>
  );
};

describe('DailyDump Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders properly when open', () => {
    renderDailyDump();
    expect(screen.getByText('Your Thought Space')).toBeInTheDocument();
    expect(screen.getByTestId('audio-recorder')).toBeInTheDocument();
    expect(screen.getByText('Try Enhanced Recording')).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    renderDailyDump({ isOpen: false });
    expect(screen.queryByText('Your Thought Space')).not.toBeInTheDocument();
  });

  it('shows the archive view when archive button is clicked', () => {
    renderDailyDump();
    fireEvent.click(screen.getByText('View Archive'));
    expect(screen.getByTestId('archive-view')).toBeInTheDocument();
    
    // Close archive
    fireEvent.click(screen.getByTestId('close-archive'));
    expect(screen.getByText('Your Thought Space')).toBeInTheDocument();
  });

  it('shows the immersive recorder when enhanced recording button is clicked', () => {
    renderDailyDump();
    fireEvent.click(screen.getByText('Try Enhanced Recording'));
    expect(screen.getByTestId('immersive-recorder')).toBeInTheDocument();
    
    // Close immersive recorder
    fireEvent.click(screen.getByTestId('close-recorder'));
    expect(screen.getByText('Your Thought Space')).toBeInTheDocument();
  });

  it('handles immersive recording completion', async () => {
    renderDailyDump();
    fireEvent.click(screen.getByText('Try Enhanced Recording'));
    
    // Complete recording
    fireEvent.click(screen.getByTestId('complete-recording'));
    
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/transcribe', expect.any(Object));
    });

    // Back to main view
    expect(screen.getByText('Your Thought Space')).toBeInTheDocument();
    
    // Transcription should be displayed in textarea
    await waitFor(() => {
      const textarea = screen.getByRole('textbox');
      expect(textarea).toHaveValue('Test transcription');
    });
  });

  it('handles basic recording completion', async () => {
    renderDailyDump();
    
    // Complete basic recording
    fireEvent.click(screen.getByTestId('complete-basic-recording'));
    
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/transcribe', expect.any(Object));
    });
    
    // Transcription should be displayed in textarea
    await waitFor(() => {
      const textarea = screen.getByRole('textbox');
      expect(textarea).toHaveValue('Test transcription');
    });
  });

  it('handles recording errors', () => {
    renderDailyDump();
    
    // Trigger error
    fireEvent.click(screen.getByTestId('trigger-error'));
    
    // Error should be displayed
    expect(screen.getByText('Test error')).toBeInTheDocument();
  });

  it('saves dump text when save button is clicked', async () => {
    renderDailyDump();
    
    // Enter text
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Test dump text' } });
    
    // Click save
    fireEvent.click(screen.getByText('Save Dump'));
    
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/daily-dumps', expect.any(Object));
      expect(global.fetch).toHaveBeenCalledWith('/api/companions/process-thought', expect.any(Object));
    });
  });
});
