import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ForgotPassword } from '../ForgotPassword';
import '@testing-library/jest-dom';

// Mock fetch
global.fetch = jest.fn();

describe('ForgotPassword Component', () => {
  const mockOnBack = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock successful fetch response
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ 
        success: true, 
        message: 'If your email exists in our system, we will send you reset instructions.' 
      }),
    });
  });

  it('renders the component correctly', () => {
    render(<ForgotPassword onBack={mockOnBack} />);
    
    expect(screen.getByText('Reset your password')).toBeInTheDocument();
    expect(screen.getByText("Enter your email and we'll send you a reset link.")).toBeInTheDocument();
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.getByText('Send reset link')).toBeInTheDocument();
    expect(screen.getByText('Back to log in')).toBeInTheDocument();
  });

  it('validates email input', async () => {
    render(<ForgotPassword onBack={mockOnBack} />);
    
    const emailInput = screen.getByPlaceholderText('you@example.com');
    const submitButton = screen.getByText('Send reset link');
    
    // Empty email (submit the form directly to bypass jsdom's native
    // constraint validation on the required email input)
    fireEvent.change(emailInput, { target: { value: '' } });
    fireEvent.submit(emailInput.closest('form')!);
    
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    
    // Invalid email format
    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    fireEvent.submit(emailInput.closest('form')!);
    
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
  });

  it('submits the form with valid email', async () => {
    render(<ForgotPassword onBack={mockOnBack} />);
    
    const emailInput = screen.getByPlaceholderText('you@example.com');
    const submitButton = screen.getByText('Send reset link');
    
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);
    
    // Check that fetch was called with the right arguments
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com' }),
      });
    });
    
    // Success state should be shown
    await waitFor(() => {
      expect(screen.getByText('If an account exists with that email, we\'ve sent password reset instructions.')).toBeInTheDocument();
      expect(screen.getByText('Back to log in')).toBeInTheDocument();
    });
  });

  it('handles API errors', async () => {
    // Mock error response
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ 
        error: 'Test error message', 
        code: 'test_error' 
      }),
    });
    
    render(<ForgotPassword onBack={mockOnBack} />);
    
    const emailInput = screen.getByPlaceholderText('you@example.com');
    const submitButton = screen.getByText('Send reset link');
    
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);
    
    // Error message should be shown
    await waitFor(() => {
      expect(screen.getByText('Test error message')).toBeInTheDocument();
    });
  });

  it('calls onBack when Back to log in is clicked', () => {
    render(<ForgotPassword onBack={mockOnBack} />);
    
    fireEvent.click(screen.getByText('Back to log in'));
    
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });

  it('calls onBack when Back to log in is clicked after success', async () => {
    render(<ForgotPassword onBack={mockOnBack} />);
    
    const emailInput = screen.getByPlaceholderText('you@example.com');
    const submitButton = screen.getByText('Send reset link');
    
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);
    
    // Wait for success state
    await waitFor(() => {
      expect(screen.getByText('If an account exists with that email, we\'ve sent password reset instructions.')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByText('Back to log in'));
    
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });
}); 