import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  companySettingsSchema,
  type CompanySettings,
  type CompanySettingsInput,
} from '@dreamstudio/shared';
import { apiUrl, requestJson } from './http';

const companyKey = ['company'] as const;

/** Logo URL; changes when the settings change, so browsers never show an old logo. */
export const companyLogoUrl = (company: CompanySettings): string | null =>
  company.hasLogo ? apiUrl(`/company/logo?v=${encodeURIComponent(company.updatedAt)}`) : null;

/** The signed-in user's company: name and branding. */
export function useCompany(enabled = true) {
  return useQuery({
    queryKey: companyKey,
    queryFn: () => requestJson('/company', companySettingsSchema),
    enabled,
  });
}

export function useSaveCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ data, logo }: { data: CompanySettingsInput; logo?: File }) => {
      const body = new FormData();
      body.append('data', JSON.stringify(data));
      if (logo) body.append('logo', logo);
      return requestJson('/company', companySettingsSchema, { method: 'PUT', body });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(companyKey, saved);
      // The company name is part of the signed-in user (top bar).
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

/** Loads the logo as a bitmap for drawing into images and videos (null when there is none). */
export async function loadCompanyLogo(company: CompanySettings): Promise<ImageBitmap | null> {
  const url = companyLogoUrl(company);
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob());
  } catch {
    return null;
  }
}
