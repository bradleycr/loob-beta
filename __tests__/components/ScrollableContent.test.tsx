import { render, screen } from '@testing-library/react';
import { ScrollableContent } from '../../components/ScrollableContent';

describe('ScrollableContent', () => {
  it('renders children correctly', () => {
    render(
      <ScrollableContent>
        <div data-testid="test-child">Test content</div>
      </ScrollableContent>
    );
    
    expect(screen.getByTestId('scrollable-content')).toBeInTheDocument();
    expect(screen.getByTestId('test-child')).toBeInTheDocument();
  });
  
  it('applies custom className', () => {
    render(
      <ScrollableContent className="custom-class">
        <div>Test content</div>
      </ScrollableContent>
    );
    
    const container = screen.getByTestId('scrollable-content');
    expect(container).toHaveClass('scrollable-container');
    expect(container).toHaveClass('custom-class');
  });
  
  it('forwards scroll events', () => {
    const handleScroll = jest.fn();
    
    render(
      <ScrollableContent onScroll={handleScroll}>
        <div>Test content</div>
      </ScrollableContent>
    );
    
    const container = screen.getByTestId('scrollable-content');
    container.dispatchEvent(new Event('scroll', { bubbles: true }));
    
    expect(handleScroll).toHaveBeenCalled();
  });
}); 