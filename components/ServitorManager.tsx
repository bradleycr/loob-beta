import type { Companion } from './CompanionManager';

export const baseLoobCompanion: Companion = {
  id: 'base-loob',
  name: 'Loob',
  description: 'Your guide to navigating the app and discovering resources',
  systemPrompt: "Hi there! I'm Loob. I can help you navigate the app, understand its features, and discover resources.",
  icon: '/LoobLogo.png',
  traits: ['Helpful', 'Knowledgeable', 'Friendly'],
  level: 1,
  isBaseCompanion: true
};

                <img 
                  src="/LoobLogo.png" 
                  alt="Loob"
                  className="w-full h-full object-contain transform transition-transform duration-300 hover:scale-110"
                /> 