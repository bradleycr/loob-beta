import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { Bubble } from '../Bubble';
import { renderWithProviders } from '../../test/setup';

describe('Bubble', () => {
  it('renders without crashing', () => {
    // Provide mock content with the required role property
    const mockContent = {
      role: 'assistant',
      content: 'Hello world',
      timestamp: new Date().toISOString()
    };
    
    renderWithProviders(<Bubble content={mockContent} />);
    
    // Add assertion to verify the content is displayed
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  it('renders user message correctly', () => {
    const mockContent = {
      role: 'user',
      content: 'User message',
      timestamp: new Date().toISOString()
    };
    
    renderWithProviders(<Bubble content={mockContent} />);
    
    expect(screen.getByText('User message')).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   const mockContent = {
  //     role: 'assistant',
  //     content: 'Hello world',
  //     timestamp: new Date().toISOString()
  //   };
  //   renderWithProviders(<Bubble content={mockContent} />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
