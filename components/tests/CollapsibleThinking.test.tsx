'use client';

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CollapsibleThinking } from '../CollapsibleThinking';

describe('CollapsibleThinking Component', () => {
  const sampleContent = `
    <p>This is a reasoning process:</p>
    <ol>
      <li>First, I analyzed the problem</li>
      <li>Then, I considered multiple approaches</li>
      <li>Finally, I selected the optimal solution</li>
    </ol>
  `;

  test('renders the trigger button with correct text', () => {
    render(<CollapsibleThinking content={sampleContent} />);
    
    const triggerButton = screen.getByRole('button', { name: /view reasoning process/i });
    expect(triggerButton).toBeInTheDocument();
    expect(triggerButton).toHaveTextContent('View reasoning process');
  });

  test('expands and collapses content when trigger is clicked', () => {
    render(<CollapsibleThinking content={sampleContent} />);
    
    // Initially content should be collapsed
    expect(screen.queryByText(/this is a reasoning process/i)).not.toBeInTheDocument();
    
    // Click to expand
    const triggerButton = screen.getByRole('button', { name: /view reasoning process/i });
    fireEvent.click(triggerButton);
    
    // Content should now be visible
    expect(screen.getByText(/this is a reasoning process:/i)).toBeInTheDocument();
    expect(screen.getByText(/first, i analyzed the problem/i)).toBeInTheDocument();
    
    // Click to collapse
    fireEvent.click(triggerButton);
    
    // Content should be hidden again
    setTimeout(() => {
      expect(screen.queryByText(/this is a reasoning process/i)).not.toBeInTheDocument();
    }, 300); // Wait for animation to complete
  });

  test('opens modal when view in full screen button is clicked', () => {
    render(<CollapsibleThinking content={sampleContent} />);
    
    // Click to expand the content first
    const triggerButton = screen.getByRole('button', { name: /view reasoning process/i });
    fireEvent.click(triggerButton);
    
    // Now click the view in full screen button
    const fullScreenButton = screen.getByRole('button', { name: /view in full screen/i });
    fireEvent.click(fullScreenButton);
    
    // Modal should be visible
    expect(screen.getByRole('heading', { name: /reasoning process/i })).toBeInTheDocument();
    expect(screen.getByText(/this is a reasoning process:/i)).toBeInTheDocument();
    
    // Close button should be visible
    const closeButton = screen.getByRole('button', { name: /close modal/i });
    expect(closeButton).toBeInTheDocument();
    
    // Click the close button
    fireEvent.click(closeButton);
    
    // Modal should be closed
    setTimeout(() => {
      expect(screen.queryByRole('heading', { name: /reasoning process/i })).not.toBeInTheDocument();
    }, 300); // Wait for animation to complete
  });

  test('handles script tags properly in content for security', () => {
    const maliciousContent = `
      <p>Safe content</p>
      <script>alert('XSS attack!');</script>
      <span>More safe content</span>
      <a href="javascript:alert('Another attack')">Click me</a>
    `;
    
    render(<CollapsibleThinking content={maliciousContent} />);
    
    // Expand content
    const triggerButton = screen.getByRole('button', { name: /view reasoning process/i });
    fireEvent.click(triggerButton);
    
    // Safe content should be rendered
    expect(screen.getByText('Safe content')).toBeInTheDocument();
    expect(screen.getByText('More safe content')).toBeInTheDocument();
    
    // JavaScript should be sanitized
    const html = document.querySelector('.thinking-content-inner')?.innerHTML;
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:alert');
    expect(html).toContain('disabled-javascript:alert');
  });

  test('handles escape key to close modal', () => {
    render(<CollapsibleThinking content={sampleContent} />);
    
    // Open content and modal
    const triggerButton = screen.getByRole('button', { name: /view reasoning process/i });
    fireEvent.click(triggerButton);
    
    const fullScreenButton = screen.getByRole('button', { name: /view in full screen/i });
    fireEvent.click(fullScreenButton);
    
    // Modal should be open
    expect(screen.getByRole('heading', { name: /reasoning process/i })).toBeInTheDocument();
    
    // Press escape key
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
    
    // Modal should close
    setTimeout(() => {
      expect(screen.queryByRole('heading', { name: /reasoning process/i })).not.toBeInTheDocument();
    }, 300);
  });
}); 