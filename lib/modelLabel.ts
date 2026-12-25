/**
 * Human-friendly display name for a model id, so Settings > Connections never
 * shows a raw provider id like "deepseek-v4_1-flash".
 */
const KNOWN_MODELS: Record<string, string> = {
  'deepseek-v4_1-flash': 'DeepSeek V4.1 Flash',
  'deepseek-v4.1-flash': 'DeepSeek V4.1 Flash',
  'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free': 'DeepSeek R1 Distill Llama 70B',
  'meta-llama/Llama-3.3-70B-Instruct-Turbo-Free': 'Llama 3.3 70B Instruct Turbo',
  'gpt-3.5-turbo': 'GPT-3.5 Turbo',
  'gpt-4': 'GPT-4',
  'mistralai/Mixtral-8x7B-Instruct-v0.1': 'Mixtral 8x7B Instruct',
  'mistralai/Mistral-7B-Instruct-v0.2': 'Mistral 7B Instruct',
  'google/gemma-7b-it': 'Gemma 7B Instruct',
};

const WORD_NAMES: Record<string, string> = {
  deepseek: 'DeepSeek',
  llama: 'Llama',
  mixtral: 'Mixtral',
  mistral: 'Mistral',
  gemma: 'Gemma',
  gpt: 'GPT',
  instruct: 'Instruct',
  turbo: 'Turbo',
  free: 'Free',
  distill: 'Distill',
  flash: 'Flash',
  r1: 'R1',
};

export function friendlyModelName(id: string): string {
  const raw = String(id || '').trim();
  if (!raw) return '';
  if (KNOWN_MODELS[raw]) return KNOWN_MODELS[raw];
  let base = raw.includes('/') ? raw.slice(raw.lastIndexOf('/') + 1) : raw;
  base = base.replace(/(\d)_(\d)/g, '$1.$2').replace(/[-_]+/g, ' ').trim();
  return base
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (WORD_NAMES[lower]) return WORD_NAMES[lower];
      if (/^v\d+(\.\d+)?$/.test(lower)) return `V${word.slice(1)}`;
      if (/^\d+b$/.test(lower)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}
