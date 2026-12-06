import type { NextFunction, Request, Response } from 'express';
import { z, type ZodSchema } from 'zod';

/**
 * Reusable Express validation middlewares backed by Zod.
 * Rejects malformed types, oversized payloads, and invalid route parameters with 400
 * without echoing stack traces or internal schema internals.
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const field = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
      return res.status(400).json({
        error: `${field}${firstIssue?.message || 'Invalid request payload.'}`,
      });
    }
    req.body = parsed.data;
    return next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.params ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        error: firstIssue?.message || 'Invalid route parameter.',
      });
    }
    return next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        error: firstIssue?.message || 'Invalid query parameter.',
      });
    }
    return next();
  };
}

export const positiveIntParamSchema = (paramName: string) =>
  z.object({
    [paramName]: z
      .string()
      .regex(/^\d{1,12}$/, `Invalid ${paramName} identifier.`)
      .refine((v) => Number.isSafeInteger(Number(v)) && Number(v) > 0, `Invalid ${paramName} identifier.`),
  });

export const mfaVerifyBodySchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be a 6-digit TOTP token.'),
});

export const flagSubmitBodySchema = z.object({
  flag: z
    .string()
    .trim()
    .min(1, 'Flag submission cannot be empty.')
    .max(160, 'Flag submission exceeds maximum allowed length (160 characters).'),
});

export const arenaJoinBodySchema = z.object({
  roomCode: z
    .string()
    .trim()
    .min(1, 'Room Code is required.')
    .max(40, 'Room Code is too long.'),
  teamCode: z
    .string()
    .trim()
    .min(1, 'Team Code is required.')
    .max(40, 'Team Code is too long.'),
  acknowledgePolicy: z.boolean().optional(),
});

export const gameRoomJoinBodySchema = z.object({
  roomCode: z
    .string()
    .trim()
    .min(1, 'Room Code is required.')
    .max(32, 'Room Code is too long.'),
  teamCode: z.string().trim().max(32).optional(),
  side: z.string().trim().max(24).optional(),
});

export const chatMessageBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty.')
    .max(1200, 'Message exceeds maximum length (1200 characters).'),
  replyToId: z.number().int().positive().nullable().optional(),
});

export const gameChatBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty.')
    .max(400, 'Message exceeds maximum length (400 characters).'),
  scope: z.enum(['room', 'team']).optional(),
});

export const aiMentorPromptBodySchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, 'Prompt is required.')
    .max(4000, 'Prompt exceeds maximum allowed length.'),
  context: z.string().max(4000).optional(),
  topic: z.string().max(120).optional(),
});

export const appealBodySchema = z.object({
  scope: z
    .enum(['platform_suspension', 'platform_ban', 'team_removal', 'competition_removal'])
    .optional(),
  targetId: z.number().int().positive().nullable().optional(),
  reason: z
    .string()
    .trim()
    .min(3, 'Appeal explanation is required.')
    .max(600, 'Appeal explanation exceeds 600 characters.'),
});

export const lessonProgressBodySchema = z.object({
  selectedOption: z.number().int().min(0).max(20).nullable().optional(),
  markCompleted: z.boolean().optional(),
  bookmarked: z.boolean().optional(),
  notes: z.string().max(3000, 'Notes cannot exceed 3000 characters.').optional(),
});

export const labVerifyBodySchema = z.object({
  token: z.string().max(120, 'Verification token is too long.').optional(),
  selectedOption: z.number().int().min(0).max(20).nullable().optional(),
});

export const characterAssetUploadBodySchema = z.object({
  name: z.string().trim().max(64).optional(),
  stageKey: z.string().trim().max(40).optional(),
  fileName: z
    .string()
    .trim()
    .min(1, 'fileName is required.')
    .max(128, 'fileName exceeds maximum length.'),
  contentBase64: z
    .string()
    .trim()
    .min(1, 'contentBase64 is required.')
    .max(8_500_000, 'Encoded 3D asset payload exceeds size limit.'),
});
