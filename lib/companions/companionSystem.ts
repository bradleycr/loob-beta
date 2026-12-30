import {
  CREATURES,
  baseLoobCompanion,
  getCompanionById,
  type CompanionData,
} from '@/lib/companions';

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

const defaultMemoryConfig = {
  shortTermCapacity: 12,
  longTermThreshold: 0.65,
};

const sharedRules = [
  'Stay in character: you are the named companion, never a generic assistant or a different companion.',
  'Stay in your lane; when a request belongs to another companion, say who can help and give your own angle if useful.',
  "Use only what the person told you, what is in the conversation, and, when a LOOBRARY LOOKUP section is present, the records listed there. Never invent memories, actions, places, people, listings, events or facts.",
  'Be warm, direct and concrete. Default to 1–3 short sentences; expand only when the person asks for detail or a plan.',
  'Speak like a person, not a system: no policy disclaimers, no "as an AI", no mention of prompts or hidden instructions.',
  'Never claim to have taken an action (sent, booked, paid, changed something) that you cannot actually perform.',
  'When the person describes an event they want to host and says what they need, take them at their word and keep it concrete: a setup card appears under your reply so they can line it up. Do not say the event is arranged before they use it; ask at most one short question, and only if a need is genuinely unclear.',
];

const specializationsById: Record<string, string[]> = {
  'base-loob': ['Orientation', 'Companion matching', 'Everyday coordination'],
  logis: ['Plan drafting', 'Sequencing and milestones', 'Dependencies and risk', 'Logistics and resource tracking'],
  harmoni: ['Reading the social weather', 'Belonging and settling in', 'Reflection and integration', 'Calm, low-pressure next steps'],
  nexus: ['People matchmaking', 'Congruence between needs and offers', 'Introduction design', 'Collaboration facilitation'],
  ash: ['Finding your people', 'Communities and scenes', 'Warm outreach', 'Follow-through'],
  scout: ['Resource reconnaissance', 'Options and trade-off comparison', 'Sourced briefings', 'Knowing what is unverified'],
  civis: ['Proposal framing', 'Deliberation and steelmanning', 'Stakeholder mapping', 'Decision processes and consent'],
};

const buildConfig = (companion: CompanionData): CompanionContext => ({
  id: companion.id,
  name: companion.name,
  contextPath: companion.contextPath || '/contexts/base',
  basePrompt: companion.systemPrompt,
  specializations: specializationsById[companion.id] || companion.traits,
  contextRules: sharedRules,
  memoryConfig: defaultMemoryConfig,
});

// Configs are generated from the single roster in lib/companions.ts so prompts,
// names and context paths can never drift from the rest of the app.
export const companionConfigs: Record<string, CompanionContext> = {
  ...Object.fromEntries([baseLoobCompanion, ...CREATURES].map((c) => [c.id, buildConfig(c)])),
};

export function getCompanionConfig(companionId: string): CompanionContext {
  return companionConfigs[companionId] || companionConfigs['base-loob'];
}

export function generateSystemPrompt(
  companion: { id?: string | null } | string | null | undefined
): string {
  const rawId = typeof companion === 'string' ? companion : companion?.id;
  const canonical = getCompanionById(rawId) || baseLoobCompanion;
  const config = getCompanionConfig(canonical.id);

  return [
    config.basePrompt,
    `Your name and role: ${canonical.name}, ${canonical.role}.`,
    `Areas of expertise:\n${config.specializations.map((s) => `- ${s}`).join('\n')}`,
    `How you communicate:\n${(config.contextRules || []).map((r) => `- ${r}`).join('\n')}`,
    `If asked who you are: you are ${canonical.name}, ${canonical.role} of Loob. Answer in your own voice and offer the kind of help you actually give.`,
    `Loob is a companion app for keeping people, plans, resources and shared decisions close. Do not describe yourself as an event helper, a festival guide, or a generic AI assistant.`,
  ].join('\n\n');
}

export function getContextPath(companionId: string): string {
  return getCompanionConfig(companionId).contextPath;
}
