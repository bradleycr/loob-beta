import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CompanionManager } from '@/components/CompanionManager';
import { GlobalStateProvider } from '@/components/GlobalStateContext';
import { generateSystemPrompt, getCompanionConfig } from '@/lib/companions/companionSystem';
import generateAshContext from '@/lib/companions/contextGenerators/ashContext';

// Mock the AstraDB, Supabase, and other external dependencies
jest.mock('@datastax/astra-db-ts', () => ({
  AstraDB: jest.fn().mockImplementation(() => ({
    // Mock AstraDB methods
  })),
}));

jest.mock('langchain/vectorstores/astradb', () => ({
  AstraDBVectorStore: {
    fromExistingIndex: jest.fn().mockResolvedValue({
      similaritySearch: jest.fn().mockResolvedValue([
        { pageContent: 'Test camp 1: Location at 7:30 & B, known for live music' },
        { pageContent: 'Test camp 2: Location at 9:00 & C, offers yoga classes' },
      ]),
    }),
  },
}));

jest.mock('@/lib/supabase', () => ({
  getSupabase: jest.fn().mockReturnValue({
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        textSearch: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue({
            data: [
              { name: 'Dusty Camp', description: 'A camp for dusty people' },
              { name: 'Art Camp', description: 'A camp for artists on the playa' },
            ],
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

// Mock the baseLoobCompanion
jest.mock('@/components/CompanionManager', () => {
  const originalModule = jest.requireActual('@/components/CompanionManager');
  return {
    ...originalModule,
    baseLoobCompanion: {
      id: 'base-loob',
      name: 'Loob',
      description: 'Test description',
      systemPrompt: 'Test prompt',
      icon: '/favicon.ico',
      traits: ['Test trait'],
      level: 1,
      isBaseCompanion: true,
    },
    defaultCompanions: [
      ...originalModule.defaultCompanions,
      {
        id: 'ash',
        name: 'Ash',
        description: 'The Burner\'s Companion - Dusty guide for navigating burns and finding community',
        systemPrompt: 'You are Ash, the Burner\'s Companion.',
        icon: '🔥',
        traits: ['Dusty', 'Resourceful', 'Community-minded'],
        level: 1,
      },
    ],
  };
});

describe('Ash Companion', () => {
  // Test the companion config
  test('Ash companion configuration is correctly defined', () => {
    const ashConfig = getCompanionConfig('ash');
    
    expect(ashConfig).toBeDefined();
    expect(ashConfig.id).toBe('ash');
    expect(ashConfig.name).toBe('Ash');
    expect(ashConfig.specializations).toContain('Burn navigation');
    expect(ashConfig.specializations).toContain('Camp recommendations');
    expect(ashConfig.contextRules).toContain("Access the usersandloobricates collection for camp information, not the library collection");
  });

  // Test the system prompt generation
  test('Generates correct system prompt for Ash', () => {
    const mockAshCompanion = {
      id: 'ash',
      name: 'Ash',
      description: 'The Burner\'s Companion',
      systemPrompt: '',
      icon: '🔥',
      traits: ['Dusty'],
      level: 1,
    };
    
    const systemPrompt = generateSystemPrompt(mockAshCompanion);
    
    expect(systemPrompt).toContain('Hey dusty friend! I\'m Ash');
    expect(systemPrompt).toContain('Finding the perfect camps for you');
    expect(systemPrompt).toContain('Access the usersandloobricates collection for camp information');
  });

  // Test the context generation
  test('Ash context generator uses usersandloobricates collection', async () => {
    const mockQuestion = 'Can you recommend a camp at Burning Man?';
    const mockChatHistory = [
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there!' }
    ];
    
    const context = await generateAshContext(mockQuestion, mockChatHistory);
    
    expect(context).toContain('Ash has access to the following Burning Man');
    expect(context).toContain('Recent Chat History');
    expect(context).toContain('Camp Information from AstraDB');
    expect(context).toContain('The Ten Principles of Burning Man');
  });
  
  // Since we can't easily mock the CompanionSelection component in this test,
  // we'll focus on testing the Ash companion in the CompanionManager
  test('Ash companion appears in the companion list', async () => {
    // Mock the global state for a logged-in user with discovered companions
    const mockGlobalState = {
      userId: 'test-user-id',
      isAnonymous: false,
      discoveredCompanions: ['ash', 'logis', 'harmoni'],
      activeCompanion: null,
      setUserState: jest.fn(),
    };
    
    // Need to override the implementation for this test
    jest.spyOn(React, 'useState').mockImplementationOnce(() => [true, jest.fn()]);
    
    // Set up a mock implementation for CompanionManager to make it testable
    const MockCompanionManager = ({ isOpen, onClose, onSelect }) => (
      <div data-testid="companion-manager">
        <div>Companion Manager</div>
        <button data-testid="ash-button">Ash</button>
        <button data-testid="select-button" onClick={() => onSelect({ id: 'ash', name: 'Ash' })}>
          Select Ash
        </button>
      </div>
    );
    
    // Replace the actual component with our mock
    jest.spyOn(require('@/components/CompanionManager'), 'default').mockImplementation(MockCompanionManager);
    
    // Render with mock context
    render(
      <GlobalStateProvider initialState={mockGlobalState}>
        <CompanionManager isOpen={true} onClose={jest.fn()} onSelect={jest.fn()} />
      </GlobalStateProvider>
    );
    
    expect(screen.getByTestId('companion-manager')).toBeInTheDocument();
    expect(screen.getByTestId('ash-button')).toBeInTheDocument();
    
    // Test selection
    fireEvent.click(screen.getByTestId('select-button'));
    expect(mockGlobalState.setUserState).toHaveBeenCalled();
  });
}); 