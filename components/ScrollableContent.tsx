"use client";

import React, { useRef, useEffect } from 'react';

type ScrollableContentProps = {
  children: React.ReactNode;
  className?: string;
  onScroll?: (event: React.UIEvent<HTMLDivElement>) => void;
  disableOverscroll?: boolean;
};

/**
 * A component that handles scrolling properly across devices
 * with special handling for mobile touch devices to prevent
 * rubber-banding and overscroll effects.
 */
export const ScrollableContent: React.FC<ScrollableContentProps> = ({
  children,
  className = '',
  onScroll,
  disableOverscroll = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !disableOverscroll) return;

    // Prevent overscroll/bounce effect in iOS Safari
    const handleTouchStart = (e: TouchEvent) => {
      startY.current = e.touches[0].clientY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startY.current === null) return;

      const currentY = e.touches[0].clientY;
      const scrollTop = container.scrollTop;
      const contentHeight = container.scrollHeight;
      const containerHeight = container.clientHeight;

      // Determine if we're at the top or bottom of the container
      const isAtTop = scrollTop <= 0;
      const isAtBottom = scrollTop + containerHeight >= contentHeight;

      // Prevent default when we reach top or bottom
      if (
        (isAtTop && currentY > startY.current) || // Scrolling down at top
        (isAtBottom && currentY < startY.current) // Scrolling up at bottom
      ) {
        e.preventDefault();
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
    };
  }, [disableOverscroll]);

  return (
    <div
      ref={containerRef}
      className={`scrollable-container ${className}`}
      onScroll={onScroll}
      data-testid="scrollable-content"
      style={{ pointerEvents: 'auto' }}
    >
      {children}
    </div>
  );
};

/**
 * Unit test for ScrollableContent component
 *
 * ```jsx
 * import { render, screen } from '@testing-library/react';
 * import { ScrollableContent } from './ScrollableContent';
 * 
 * describe('ScrollableContent', () => {
 *   it('renders children correctly', () => {
 *     render(
 *       <ScrollableContent>
 *         <div data-testid="test-child">Test content</div>
 *       </ScrollableContent>
 *     );
 *     
 *     expect(screen.getByTestId('scrollable-content')).toBeInTheDocument();
 *     expect(screen.getByTestId('test-child')).toBeInTheDocument();
 *   });
 *   
 *   it('applies custom className', () => {
 *     render(
 *       <ScrollableContent className="custom-class">
 *         <div>Test content</div>
 *       </ScrollableContent>
 *     );
 *     
 *     const container = screen.getByTestId('scrollable-content');
 *     expect(container).toHaveClass('scrollable-container');
 *     expect(container).toHaveClass('custom-class');
 *   });
 * });
 * ```
 */ 