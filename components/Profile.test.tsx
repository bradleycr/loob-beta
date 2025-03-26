'use client';

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Profile } from './Profile';
import { AuthContext } from '../contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useGetUserByIdQuery } from '@/hooks/useGetUserByIdQuery';
import { useGetMemoriesByUserIdQuery } from '@/hooks/useGetMemoriesByUserIdQuery';
import { useGetEntriesByUserIdQuery } from '@/hooks/useGetEntriesByUserIdQuery';

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

// Mock custom hooks
jest.mock('@/hooks/useGetUserByIdQuery');
jest.mock('@/hooks/useGetMemoriesByUserIdQuery');
jest.mock('@/hooks/useGetEntriesByUserIdQuery');

describe('Profile Component', () => {
  const mockToggleView = jest.fn();
  const mockSetActiveLoobricate = jest.fn();
  const mockPush = jest.fn();
  
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Default mock implementations
    (useRouter as jest.Mock).mockReturnValue({
      push: mockPush,
    });
    
    (useGetUserByIdQuery as jest.Mock).mockReturnValue({
      data: {
        id: 'test-user-id',
        name: 'Test User',
        pseudonym: 'Desert Wanderer',
        avatar: null,
        email: 'test@example.com',
      },
      isLoading: false,
      error: null,
    });
    
    (useGetMemoriesByUserIdQuery as jest.Mock).mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    });
    
    (useGetEntriesByUserIdQuery as jest.Mock).mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    });
  });
  
  const renderWithAuth = (isLoggedIn = true, userId = 'test-user-id') => {
    return render(
      <AuthContext.Provider value={{ 
        isLoggedIn, 
        setIsLoggedIn: jest.fn(),
        userId, 
        setUserId: jest.fn(),
        isLoading: false,
        setIsLoading: jest.fn(),
        isAnonymous: false
      }}>
        <Profile 
          toggleView={mockToggleView} 
          setActiveLoobricate={mockSetActiveLoobricate} 
        />
      </AuthContext.Provider>
    );
  };
  
  test('renders profile header with pseudonym', async () => {
    renderWithAuth();
    
    expect(await screen.findByText('Desert Wanderer')).toBeInTheDocument();
  });
  
  test('renders loading state', () => {
    (useGetUserByIdQuery as jest.Mock).mockReturnValue({
      data: null,
      isLoading: true,
      error: null,
    });
    
    renderWithAuth();
    
    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
  });
  
  test('renders error state', () => {
    (useGetUserByIdQuery as jest.Mock).mockReturnValue({
      data: null,
      isLoading: false,
      error: 'Failed to load user data',
    });
    
    renderWithAuth();
    
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });
  
  test('displays my camps section', async () => {
    (useGetUserByIdQuery as jest.Mock).mockReturnValue({
      data: {
        id: 'test-user-id',
        name: 'Test User',
        pseudonym: 'Desert Wanderer',
        connectedLoobricates: [
          { id: 'camp1', name: 'Camp Awesome', avatar: null, isAdmin: true },
          { id: 'camp2', name: 'Art Car Crew', avatar: null, isAdmin: false }
        ]
      },
      isLoading: false,
      error: null,
    });
    
    renderWithAuth();
    
    expect(await screen.findByText('My Camps')).toBeInTheDocument();
    expect(screen.getByText('Camp Awesome')).toBeInTheDocument();
    expect(screen.getByText('Art Car Crew')).toBeInTheDocument();
  });
  
  test('displays recent discoveries section', async () => {
    (useGetMemoriesByUserIdQuery as jest.Mock).mockReturnValue({
      data: [
        {
          id: 'memory1',
          content: 'Discovered an amazing art installation',
          createdAt: new Date().toISOString(),
          metadata: { location: 'Deep Playa' }
        }
      ],
      isLoading: false,
      error: null,
    });
    
    renderWithAuth();
    
    expect(await screen.findByText('Recent Discoveries')).toBeInTheDocument();
    expect(screen.getByText('Discovered an amazing art installation')).toBeInTheDocument();
  });
  
  test('displays memory bank section', async () => {
    renderWithAuth();
    
    expect(await screen.findByText('Memory Bank')).toBeInTheDocument();
    expect(screen.getByText(/access your personal and pod memories/i)).toBeInTheDocument();
  });
  
  test('displays omi integration section', async () => {
    renderWithAuth();
    
    expect(await screen.findByText('Omi Pod Integration')).toBeInTheDocument();
    expect(screen.getByText(/connect your omi device/i)).toBeInTheDocument();
  });
  
  test('daily dump button triggers router push', async () => {
    renderWithAuth();
    
    const dailyDumpButton = await screen.findByText('Daily Dump');
    fireEvent.click(dailyDumpButton);
    
    expect(mockPush).toHaveBeenCalledWith('/daily-dump');
  });
  
  test('daily quest button triggers router push', async () => {
    renderWithAuth();
    
    const dailyQuestButton = await screen.findByText('Daily Quest');
    fireEvent.click(dailyQuestButton);
    
    expect(mockPush).toHaveBeenCalledWith('/daily-quest');
  });
  
  test('renders for mobile and tablet views', async () => {
    // Mock window innerWidth for mobile
    global.innerWidth = 480;
    global.dispatchEvent(new Event('resize'));
    
    renderWithAuth();
    
    // Check responsive elements are rendered correctly
    expect(await screen.findByText('Desert Wanderer')).toBeInTheDocument();
    
    // Change to tablet size
    global.innerWidth = 768;
    global.dispatchEvent(new Event('resize'));
    
    // Re-render with tablet size
    renderWithAuth();
    expect(await screen.findByText('Desert Wanderer')).toBeInTheDocument();
  });
}); 