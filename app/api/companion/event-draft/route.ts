// POST /api/companion/event-draft
//
// Looks at the last few turns of a chat and answers one question: is the
// person putting an event on, and what do they need for it? The chat uses the
// answer to offer a card that sets the event up, so a conversation like
// "I want to throw a birthday party, I need a speaker stack and a cake" turns
// into the host-an-event flow without anyone filling in a form.
//
// Never throws on model trouble: { draft: null } means "say nothing".

import { NextResponse } from 'next/server';
import { getChatModel, getOpenAIClient, getOpenAIConfig } from '@/lib/openai-client';
import { eventNeedGlossary, normalizeEventDraft, parseDraftJson } from '@/lib/eventDraft';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_MESSAGES = 10;
const MAX_MESSAGE_CHARS = 1400;
const NO_STORE = { 'Cache-Control': 'no-store' };

interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

function recentTurns(body: any): Turn[] {
  const list = Array.isArray(body?.messages) ? body.messages : [];
  return list
    .filter(
      (item: any) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string'
    )
    .slice(-MAX_MESSAGES)
    .map((item: any) => ({
      role: item.role as Turn['role'],
      content: item.content.trim().slice(0, MAX_MESSAGE_CHARS),
    }))
    .filter((item: Turn) => item.content.length > 0);
}

function buildExtractionPrompt(turns: Turn[]): string {
  const transcript = turns
    .map((turn) => `${turn.role === 'user' ? 'Person' : 'Companion'}: ${turn.content}`)
    .join('\n');
  return [
    'Here is the end of a conversation between a person and their companion in Loob, an app for borrowing things from people nearby.',
    '',
    '---',
    transcript,
    '---',
    '',
    'The person may be putting an event on (a birthday party, a dinner, a screening, a workshop) and saying what they need for it.',
    '',
    'Event needs you can name (use these ids):',
    eventNeedGlossary(),
    '',
    'Return raw JSON only, no markdown:',
    '{"event": {"name": "...", "needIds": ["speaker-stack"], "customNeeds": ["birthday cake"], "confidence": "high"}}',
    '',
    'Rules:',
    '- Use a name for the event only if the person actually said what it is, or clearly implied it. Keep it under 60 characters, plain words. Never invent a theme.',
    '- needIds: only ids from the list above, only for needs the person mentioned or that the event obviously requires and the person agreed to.',
    '- customNeeds: short noun phrases for things the person asked for that are not in the list. No duplicates of listed needs.',
    '- confidence: "high" when the person clearly said they want this event set up, "low" when it is a passing idea they have not committed to.',
    '- If the person is not planning an event, or has not said what they need, reply exactly: {"event": null}',
  ].join('\n');
}

export async function POST(request: Request) {
  let body: any = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const turns = recentTurns(body);
  if (turns.length === 0) {
    return NextResponse.json({ draft: null }, { headers: NO_STORE });
  }

  let configured = false;
  try {
    configured = Boolean(getOpenAIConfig().apiKey);
  } catch {
    configured = false;
  }
  if (!configured) {
    return NextResponse.json({ draft: null }, { headers: NO_STORE });
  }

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create(
      {
        model: getChatModel(),
        temperature: 0.1,
        max_tokens: 700,
        messages: [
          {
            role: 'system',
            content:
              'You read conversations and output raw JSON only. No prose, no markdown fences.',
          },
          { role: 'user', content: buildExtractionPrompt(turns) },
        ],
      },
      { timeout: 12000 }
    );
    const text = completion.choices?.[0]?.message?.content || '';
    return NextResponse.json({ draft: normalizeEventDraft(parseDraftJson(text)) }, { headers: NO_STORE });
  } catch (error: any) {
    console.warn('[companion] event draft failed:', error?.message || error);
    return NextResponse.json({ draft: null }, { headers: NO_STORE });
  }
}
