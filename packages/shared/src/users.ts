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
/** A new password (Better Auth checks the same limits on the server). */
export const passwordSchema = z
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
  /** False when an admin removed the person's access (they cannot sign in). */
  active: z.boolean(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

/** Body of `PUT /api/users/:id/password`: an admin sets a new password (ends their sessions). */
export const setUserPasswordRequestSchema = z.object({ password: passwordSchema });
export type SetUserPasswordRequest = z.infer<typeof setUserPasswordRequestSchema>;

/** Body of `PUT /api/users/:id/access`: remove or give back someone's access. */
export const setUserAccessRequestSchema = z.object({ active: z.boolean() });
export type SetUserAccessRequest = z.infer<typeof setUserAccessRequestSchema>;

/** The "Change my password" form (sent to Better Auth's /api/auth/change-password). */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: passwordSchema,
    repeatPassword: z.string(),
  })
  .refine((form) => form.newPassword === form.repeatPassword, {
    message: 'The two new passwords are not the same.',
    path: ['repeatPassword'],
  })
  .refine((form) => form.newPassword !== form.currentPassword, {
    message: 'Choose a new password that is different from the current one.',
    path: ['newPassword'],
  });
export type ChangePasswordForm = z.infer<typeof changePasswordFormSchema>;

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
