import { z } from 'zod';

/** Admins manage users; designers work on projects. */
export const userRoleSchema = z.enum(['admin', 'designer']);
export type UserRole = z.infer<typeof userRoleSchema>;

const nameSchema = z.string().trim().min(1, 'Enter a name.').max(120, 'The name is too long.');
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(200, 'The email address is too long.');
const passwordSchema = z
  .string()
  .min(8, 'The password needs at least 8 characters.')
  .max(128, 'The password is too long.');

/** `GET /api/setup` — true until the first admin account exists. */
export const setupStatusSchema = z.object({ needsSetup: z.boolean() });
export type SetupStatus = z.infer<typeof setupStatusSchema>;

/** Body of `POST /api/setup`: the company and its first admin (only allowed once). */
export const setupRequestSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, 'Enter the company name.')
    .max(120, 'The company name is too long.'),
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type SetupRequest = z.infer<typeof setupRequestSchema>;

/** Body of `POST /api/users` (admins only). */
export const createUserRequestSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: userRoleSchema,
});
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

/** One row of `GET /api/users`. */
export const userSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: userRoleSchema,
  createdAt: z.string(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

/** `GET /api/me` — the signed-in user and their company. */
export const currentUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: userRoleSchema,
  companyId: z.string(),
  companyName: z.string(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;
