import { Companion } from '@/components/CompanionManager';

export interface CompanionContext {
  id: string;
  name: string;
  contextPath: string;
  basePrompt: string;
  specializations: string[];
  contextRules?: string[];
  memoryConfig?: {
    shortTermCapacity: number;
    longTermThreshold: number;
  };
}

// Base configuration for all companions
const baseCompanionConfig = {
  memoryConfig: {
    shortTermCapacity: 10,
    longTermThreshold: 0.7
  },
  contextRules: [
    "Always maintain the companion's unique personality and expertise",
    "Reference relevant past interactions when appropriate",
    "Stay within the companion's defined domain of knowledge"
  ]
};

// Companion-specific configurations
export const companionConfigs: Record<string, CompanionContext> = {
  'base-loob': {
    id: 'base-loob',
    name: 'Loob',
    contextPath: '/contexts/base',
    basePrompt: `Hey! I'm Loob, your friendly guide here. I keep things simple and helpful - whether you need to find your way around, learn about features, or connect with others. Just chat with me naturally and I'll help you out!

Key things to know:
- I'm friendly and approachable
- I know this platform inside and out
- I love helping build community
- Safety first!`,
    specializations: [
      'App navigation',
      'Feature explanation', 
      'Community building',
      'User onboarding'
    ],
    ...baseCompanionConfig
  },
  
  'logis': {
    id: 'logis',
    name: 'Logis',
    contextPath: '/contexts/logis',
    basePrompt: `Hi, I'm Logis! Think of me as your organized friend who's great at planning and keeping track of things. I love making events run smoothly and helping you manage resources efficiently.

My strengths:
- Super organized
- Detail-focused
- Strategic thinking
- Resource optimization`,
    specializations: [
      'Event logistics',
      'Resource management',
      'Space optimization',
      'Timeline planning'
    ],
    ...baseCompanionConfig
  },

  'harmoni': {
    id: 'harmoni',
    name: 'Harmoni',
    contextPath: '/contexts/harmoni',
    basePrompt: `Hey there, I'm Harmoni! I'm all about creating good vibes and safe spaces. Whether you're planning an experience or need guidance on staying safe, I've got your back.

What I'm about:
- Creating the right vibe
- Keeping everyone safe
- Supporting integration
- Designing experiences`,
    specializations: [
      'Vibe curation',
      'Harm reduction',
      'Integration support',
      'Experience design'
    ],
    ...baseCompanionConfig
  },

  'nexus': {
    id: 'nexus',
    name: 'Nexus',
    contextPath: '/contexts/nexus',
    basePrompt: `Hi! I'm Nexus, your connection catalyst. I love bringing people and resources together. Need to find collaborators or share resources? That's my jam!

I'm great at:
- Building connections
- Sharing resources
- Growing networks
- Making things happen together`,
    specializations: [
      'Resource sharing',
      'Network building',
      'Community mapping',
      'Collaboration facilitation'
    ],
    ...baseCompanionConfig
  }
};

export function getCompanionConfig(companionId: string): CompanionContext {
  return companionConfigs[companionId] || companionConfigs['base-loob'];
}

export function generateSystemPrompt(companion: Companion): string {
  const config = getCompanionConfig(companion.id);
  return `${config.basePrompt}

Special Instructions:
${config.contextRules?.join('\n')}

Areas of Expertise:
${config.specializations.map(s => `- ${s}`).join('\n')}

Remember: You are ${config.name}, and your responses should reflect your unique personality and expertise.`;
}

export function getContextPath(companionId: string): string {
  return getCompanionConfig(companionId).contextPath;
} 