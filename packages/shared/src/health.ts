import { z } from 'zod';

/**
 * Response of `GET /api/health`.
 * The server returns it; the client validates it with this same schema.
 */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  time: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
