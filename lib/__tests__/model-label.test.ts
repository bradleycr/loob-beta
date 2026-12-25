import { friendlyModelName } from '../modelLabel';

describe('friendlyModelName', () => {
  it('turns raw model ids into friendly names', () => {
    expect(friendlyModelName('deepseek-v4_1-flash')).toBe('DeepSeek V4.1 Flash');
    expect(friendlyModelName('deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free')).toBe('DeepSeek R1 Distill Llama 70B');
    expect(friendlyModelName('meta-llama/Llama-3.3-70B-Instruct-Turbo-Free')).toBe('Llama 3.3 70B Instruct Turbo');
  });

  it('never returns the raw provider id', () => {
    for (const id of ['deepseek-v4_1-flash', 'openai/gpt-4', 'anthropic-claude_3-haiku']) {
      const out = friendlyModelName(id);
      expect(out).not.toBe(id);
      expect(out).not.toMatch(/[-_/]/);
    }
  });

  it('handles empty input', () => {
    expect(friendlyModelName('')).toBe('');
  });
});
