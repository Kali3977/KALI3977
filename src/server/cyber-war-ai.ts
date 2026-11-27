import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  CYBER_WAR_DIFFICULTIES,
  CYBER_WAR_POOLS,
  type CyberWarDifficulty,
  type CyberWarPool,
} from '../lib/domain/cyber-war-challenges.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface AiChallengeDraftInput {
  topic: string;
  category: string;
  cyberWarDifficulty: CyberWarDifficulty;
  pool: CyberWarPool;
  basePoints: number;
  randomizedPerParticipant: boolean;
}

export interface AiChallengeDraftResult {
  title: string;
  description: string;
  flag: string;
  flagTemplate: string | null;
  hints: string[];
  referenceWalkthrough: string;
  explanationAfterSolve: string;
  attachmentName: string;
  attachmentContent: string;
}

export async function generateAiAssistedChallengeDraft(
  input: AiChallengeDraftInput,
): Promise<AiChallengeDraftResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('AI-assisted challenge generation requires GEMINI_API_KEY configured in server Secrets.');
  }

  const diff = CYBER_WAR_DIFFICULTIES.includes(input.cyberWarDifficulty)
    ? input.cyberWarDifficulty
    : 'Operator';
  const pool = CYBER_WAR_POOLS.includes(input.pool) ? input.pool : 'Standard';

  const systemInstruction = `You are a defensive cybersecurity CTF author designing an ethical, offline/artifact-based solo competition challenge for KALI3977 CYBER WAR.
Strict safety rules:
1. NEVER include real-world targets, live malware payloads, exploit kits against external infrastructure, or unsafe shell commands.
2. Produce a safe, deterministic defensive/analytical challenge solvable from a provided text/log/JSON/config artifact.
3. Return ONLY valid JSON with keys:
{
  "title": "short challenge title",
  "description": "clear participant brief",
  "flag": "KALI3977{...}",
  "flagTemplate": ${input.randomizedPerParticipant ? '"KALI3977{CW_{{SEED}}_{{TOKEN}}}"' : 'null'},
  "hints": ["hint 1", "hint 2"],
  "referenceWalkthrough": "step-by-step staff solution",
  "explanationAfterSolve": "educational takeaway",
  "attachmentName": "artifact filename like trace.log",
  "attachmentContent": "safe text artifact content${input.randomizedPerParticipant ? ' including {{SEED}} and {{VARIANT_TOKEN}}' : ''}"
}`;

  const prompt = `Create a ${pool} pool challenge at ${diff} difficulty in category "${input.category}" focused on: ${input.topic}. Base points: ${input.basePoints}. Randomized per participant: ${input.randomizedPerParticipant}.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      maxOutputTokens: 1600,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const rawText = (response.text || '').trim();
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as Partial<AiChallengeDraftResult>;

  return {
    title: String(parsed.title || `${input.category}: ${input.topic}`).slice(0, 120),
    description: String(parsed.description || `Analyze the provided ${input.category} artifact.`).slice(0, 1800),
    flag: String(parsed.flag || 'KALI3977{AI_DRAFT_VERIFY_BEFORE_PUBLISH}').slice(0, 120),
    flagTemplate: input.randomizedPerParticipant
      ? String(parsed.flagTemplate || 'KALI3977{CW_{{SEED}}_{{TOKEN}}}')
      : null,
    hints: Array.isArray(parsed.hints)
      ? parsed.hints.map((h) => String(h).slice(0, 240)).slice(0, 4)
      : ['Inspect the artifact metadata and correlate anomalies step by step.'],
    referenceWalkthrough: String(
      parsed.referenceWalkthrough || 'Staff must verify solution steps and artifact determinism before approval.',
    ).slice(0, 2000),
    explanationAfterSolve: String(
      parsed.explanationAfterSolve || 'Educational summary verified by competition staff.',
    ).slice(0, 1000),
    attachmentName: String(parsed.attachmentName || 'challenge-artifact.txt').slice(0, 80),
    attachmentContent: String(parsed.attachmentContent || 'Artifact content requires staff review.').slice(0, 8000),
  };
}
