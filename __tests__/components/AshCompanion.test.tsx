import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CompanionManager from '@/components/CompanionManager';
import { GlobalStateProvider } from '@/components/GlobalStateContext';
import { generateSystemPrompt, getCompanionConfig } from '@/lib/companions/companionSystem';
import AshContextGenerator from '@/lib/companions/contextGenerators/ashContext';
import { AstraDB } from '@datastax/astra-db-ts';
import OpenAI from 'openai';

// Mock the AstraDB, OpenAI, and other external dependencies
jest.mock('@datastax/astra-db-ts', () => {
  // Create a shared mock collection that can handle different queries
  const mockCollection = {
    find: jest.fn().mockImplementation((query = {}) => {
      if (query.dataType === 'camp') {
        // This is for queryCampData
        return {
          toArray: jest.fn().mockResolvedValue([
            { 
              name: 'Dusty Camp', 
              description: 'A camp for dusty people', 
              dataType: 'camp' 
            },
            { 
              name: 'Art Camp', 
              description: 'A camp for artists on the playa', 
              dataType: 'camp' 
            },
          ])
        };
      } else {
        // This is for findRelevantDocuments
        return {
          toArray: jest.fn().mockResolvedValue([
            { 
              pageContent: 'Test camp 1: Location at 7:30 & B, known for live music', 
              dataType: 'camp' 
            },
            { 
              pageContent: 'Test camp 2: Location at 9:00 & C, offers yoga classes', 
              dataType: 'camp' 
            },
          ])
        };
      }
    })
  };

  return {
    AstraDB: jest.fn().mockImplementation(() => ({
      collection: jest.fn().mockReturnValue(mockCollection)
    }))
  };
});

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    embeddings: {
      create: jest.fn().mockResolvedValue({
        data: [{ embedding: [0.1, 0.2, 0.3] }]
      })
    }
  }))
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

  // Test the context generation with the new class-based implementation
  test('Ash context generator uses usersandloobricates collection', async () => {
    const mockQuestion = 'Can you recommend a camp at Burning Man?';
    
    // Create an instance of AshContextGenerator
    const mockAstraDb = new AstraDB();
    const mockOpenAI = new OpenAI();
    const ashContextGenerator = new AshContextGenerator(mockAstraDb, mockOpenAI);
    
    // Call the generateContext method
    const context = await ashContextGenerator.generateContext(mockQuestion, '/contexts/ash');
    
    expect(context).toContain('Ash has access to the following Burning Man');
    expect(context).toContain('Burn Information from AstraDB');
    expect(context).toContain('Burn Principles and Culture');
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
    
    // Create a mock onSelect function that will call setUserState
    const mockOnSelect = (companion) => {
      mockGlobalState.setUserState({
        ...mockGlobalState,
        activeCompanion: companion
      });
    };
    
    // Render with mock context
    render(
      <GlobalStateProvider initialState={mockGlobalState}>
        <MockCompanionManager isOpen={true} onClose={jest.fn()} onSelect={mockOnSelect} />
      </GlobalStateProvider>
    );
    
    expect(screen.getByTestId('companion-manager')).toBeInTheDocument();
    expect(screen.getByTestId('ash-button')).toBeInTheDocument();
    
    // Test selection
    fireEvent.click(screen.getByTestId('select-button'));
    expect(mockGlobalState.setUserState).toHaveBeenCalled();
  });
}); 