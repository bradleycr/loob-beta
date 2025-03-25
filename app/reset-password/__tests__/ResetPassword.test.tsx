import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResetPasswordPage } from '../page';
import '@testing-library/jest-dom';

// Mock useSearchParams
jest.mock('next/navigation', () => ({
  useSearchParams: jest.fn(() => ({
    get: jest.fn((param) => param === 'token' ? 'valid-token' : null),
  })),
  useRouter: jest.fn(() => ({
    push: jest.fn(),
  })),
}));

// Mock fetch
global.fetch = jest.fn();

describe('ResetPasswordPage Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default mock for successful response
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ 
        success: true, 
        message: 'Password successfully reset! ✨ You\'re all set to log in and continue your frictionless burn experience.'
      }),
    });
  });

  it('renders the form with a valid token', async () => {
    render(<ResetPasswordPage />);
    
    // Wait for the form to appear (after token validation)
    await waitFor(() => {
      expect(screen.getByText('Create Your New Password')).toBeInTheDocument();
      expect(screen.getByLabelText('New Password')).toBeInTheDocument();
      expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument();
      expect(screen.getByText('Reset Password')).toBeInTheDocument();
    });
  });

  it('validates passwords match', async () => {
    render(<ResetPasswordPage />);
    
    await waitFor(() => {
      expect(screen.getByLabelText('New Password')).toBeInTheDocument();
    });
    
    // Enter different passwords
    fireEvent.change(screen.getByLabelText('New Password'), { 
      target: { value: 'password123' } 
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { 
      target: { value: 'password456' } 
    });
    
    // Submit the form
    fireEvent.click(screen.getByText('Reset Password'));
    
    // Error message should appear
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('validates password length', async () => {
    render(<ResetPasswordPage />);
    
    await waitFor(() => {
      expect(screen.getByLabelText('New Password')).toBeInTheDocument();
    });
    
    // Enter short password
    fireEvent.change(screen.getByLabelText('New Password'), { 
      target: { value: 'short' } 
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { 
      target: { value: 'short' } 
    });
    
    // Submit the form
    fireEvent.click(screen.getByText('Reset Password'));
    
    // Error message should appear
    expect(await screen.findByText('Your password needs to be at least 8 characters long. Add a bit more dust to it!')).toBeInTheDocument();
  });

  it('submits the form with valid data', async () => {
    render(<ResetPasswordPage />);
    
    await waitFor(() => {
      expect(screen.getByLabelText('New Password')).toBeInTheDocument();
    });
    
    // Enter valid passwords
    fireEvent.change(screen.getByLabelText('New Password'), { 
      target: { value: 'validPassword123' } 
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { 
      target: { value: 'validPassword123' } 
    });
    
    // Submit the form
    fireEvent.click(screen.getByText('Reset Password'));
    
    // Check that fetch was called with the right arguments
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'valid-token', password: 'validPassword123' }),
      });
    });
    
    // Success message should appear
    await waitFor(() => {
      expect(screen.getByText('Password successfully reset! ✨ You\'re all set to log in and continue your frictionless burn experience.')).toBeInTheDocument();
      expect(screen.getByText('Redirecting to login page... get ready for frictionless burns!')).toBeInTheDocument();
    });
  });

  it('handles API errors', async () => {
    // Mock error response
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ 
        error: 'This reset link has expired like yesterday\'s ice. Please request a fresh one!', 
        code: 'token_expired' 
      }),
    });
    
    render(<ResetPasswordPage />);
    
    await waitFor(() => {
      expect(screen.getByLabelText('New Password')).toBeInTheDocument();
    });
    
    // Enter valid passwords
    fireEvent.change(screen.getByLabelText('New Password'), { 
      target: { value: 'validPassword123' } 
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { 
      target: { value: 'validPassword123' } 
    });
    
    // Submit the form
    fireEvent.click(screen.getByText('Reset Password'));
    
    // Error message should appear
    await waitFor(() => {
      expect(screen.getByText('This reset link has expired like yesterday\'s ice. Please request a fresh one!')).toBeInTheDocument();
    });
  });

  it('shows loading spinner while validating token', () => {
    // Mock useSearchParams before it returns a value
    require('next/navigation').useSearchParams.mockImplementationOnce(() => ({
      get: jest.fn(() => 'validating-token'),
    }));
    
    render(<ResetPasswordPage />);
    
    // Loading message should be shown
    expect(screen.getByText('Validating your reset token...')).toBeInTheDocument();
    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
  });
}); 