import { z } from 'zod';
import { importStatusSchema } from './imports.js';

export const projectStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

/** Body of `POST /api/projects`. */
export const createProjectRequestSchema = z.object({
  name: z.string().trim().min(1, 'Enter a project name.').max(120, 'The name is too long.'),
  customerName: z.string().trim().max(120, 'The customer name is too long.').optional(),
});
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;

/** One row of the projects list (`GET /api/projects`). */
export const projectSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  customerName: z.string().nullable(),
  status: projectStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  importCount: z.number().int(),
  latestImport: z
    .object({
      id: z.string(),
      version: z.number().int(),
      status: importStatusSchema,
      createdAt: z.string(),
    })
    .nullable(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;
