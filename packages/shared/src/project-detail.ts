import { z } from 'zod';
import { importSummarySchema } from './imports.js';
import { projectSummarySchema } from './projects.js';

/** Response of `GET /api/projects/:id`: the project with all its imports, newest first. */
export const projectDetailSchema = projectSummarySchema.extend({
  imports: z.array(importSummarySchema),
});

export type ProjectDetail = z.infer<typeof projectDetailSchema>;
