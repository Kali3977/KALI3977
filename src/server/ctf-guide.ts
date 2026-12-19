import { GoogleGenAI } from '@google/genai';
import {
  buildCtfGuidePromptEnvelope,
  detectPromptInjection,
  redactGuideSensitiveText,
  type CtfGuideMode,
  type SafeCtfGuideContext,
} from '../lib/ctf-guide/context-guard.ts';

/**
 * Independent server-side Gemini client for the Kali3977 CTF Guide.
 * Uses the modern Interactions API (ai.interactions.create) with gemini-helium.
 *
 * STRICT BOUNDARY: Completely separate from the existing AI Mentor module.
 */

let guideAiClient: GoogleGenAI | null = null;

function getGuideAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!guideAiClient) {
    guideAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return guideAiClient;
}

export function isCtfGuideAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export interface AskCtfGuideResult {
  reply: string;
  model: string;
  injectionFlagged: boolean;
  redactedCount: number;
  latencyMs: number;
}

export async function runCtfGuideInteraction(params: {
  mode: CtfGuideMode;
  hintLevel?: number;
  question: string;
  context: SafeCtfGuideContext;
  instanceSecrets?: string[];
  strictRedaction: boolean;
}): Promise<AskCtfGuideResult> {
  const client = getGuideAiClient();
  if (!client) {
    const err = new Error('CTF Guide AI service is not configured on this server (missing GEMINI_API_KEY).');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const injection = detectPromptInjection([
    params.question,
    params.context.safeCommandOutput,
    params.context.errorMessage,
    params.context.safeTerminalSummary,
    params.context.safeDescriptionExcerpt,
  ]);

  const envelope = buildCtfGuidePromptEnvelope({
    mode: params.mode,
    hintLevel: params.hintLevel,
    question: params.question,
    context: params.context,
    injectionFlagged: injection.flagged,
  });

  const startedAt = Date.now();
  const model = 'gemini-helium';

  const interaction = await client.interactions.create({
    model,
    input: envelope.userInput,
    system_instruction: envelope.systemInstruction,
    store: false,
  });

  const latencyMs = Math.max(0, Date.now() - startedAt);
  const rawText = (interaction.output_text ?? '').trim();
  if (!rawText) {
    throw new Error('CTF Guide returned an empty response. Please rephrase your technical question.');
  }

  const redacted = params.strictRedaction
    ? redactGuideSensitiveText(rawText, params.instanceSecrets ?? [])
    : { text: rawText, redactedCount: 0 };

  return {
    reply: redacted.text,
    model,
    injectionFlagged: injection.flagged,
    redactedCount: redacted.redactedCount,
    latencyMs,
  };
}
