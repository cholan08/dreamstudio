import { z } from 'zod';

/** Logo image types (no SVG: it could carry scripts). */
export const ACCEPTED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_LOGO_BYTES = 5 * 1024 * 1024;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a colour.');

/** Company settings form (multipart field `data`; the logo arrives as `logo`). */
export const companySettingsInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter the company name.').max(120),
  brandColor: hexColor,
  /** Line under the logo at the start of videos, e.g. "Kitchens made to measure". */
  introText: z.string().trim().max(120),
  /** Line at the end of videos, e.g. website and phone number. */
  outroText: z.string().trim().max(200),
  removeLogo: z.boolean().default(false),
});
export type CompanySettingsInput = z.infer<typeof companySettingsInputSchema>;

/** `GET /api/company` — branding used in images and videos. */
export const companySettingsSchema = z.object({
  id: z.string(),
  name: z.string(),
  brandColor: hexColor,
  introText: z.string(),
  outroText: z.string(),
  hasLogo: z.boolean(),
  updatedAt: z.string(),
});
export type CompanySettings = z.infer<typeof companySettingsSchema>;
