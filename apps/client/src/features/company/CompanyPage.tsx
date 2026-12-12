import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Building2 } from 'lucide-react';
import { Page, PageHeader, Spinner } from '../../components/ui';
import {
  ACCEPTED_LOGO_TYPES,
  companySettingsInputSchema,
  type CompanySettings,
  type CurrentUser,
} from '@dreamstudio/shared';
import { companyLogoUrl, loadCompanyLogo, useCompany, useSaveCompany } from '../../api/company';
import { Field } from '../../components/Field';
import { AiSettingsCard } from '../ai/AiSettingsCard';
import { drawTitleCard } from '../video/titleCard';

/** Company name and branding (logo, colour, video texts). Admins edit; others see it. */
export function CompanyPage({ me }: { me: CurrentUser }) {
  const { data: company, isPending, error } = useCompany();
  return (
    <Page>
      <PageHeader
        icon={Building2}
        title="Company"
        description="Your brand on photoreal images and videos: logo, colour, intro and outro. Your logo and name also show in the top bar."
      />
      {isPending && <Spinner label="Loading…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {company && (
        <CompanyForm key={company.updatedAt} company={company} canEdit={me.role === 'admin'} />
      )}
      <AiSettingsCard isAdmin={me.role === 'admin'} />
    </Page>
  );
}

function CompanyForm({ company, canEdit }: { company: CompanySettings; canEdit: boolean }) {
  const save = useSaveCompany();
  const [form, setForm] = useState({
    name: company.name,
    brandColor: company.brandColor,
    introText: company.introText,
    outroText: company.outroText,
  });
  const [logo, setLogo] = useState<File | undefined>();
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoBitmap, setLogoBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  };

  // The logo shown in the preview: a newly chosen file, else the saved one.
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (removeLogo) return null;
      if (logo) return createImageBitmap(logo).catch(() => null);
      return loadCompanyLogo(company);
    };
    void load().then((bitmap) => active && setLogoBitmap(bitmap));
    return () => {
      active = false;
    };
  }, [company, logo, removeLogo]);

  useEffect(() => {
    const canvas = preview.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    drawTitleCard(
      context,
      canvas.width,
      canvas.height,
      { ...form, logo: logoBitmap },
      'intro',
      'Smith kitchen',
    );
  }, [form, logoBitmap]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = companySettingsInputSchema.safeParse({ ...form, removeLogo });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setError(null);
    save.mutate(
      { data: parsed.data, logo },
      { onSuccess: () => setSaved(true), onError: (err) => setError(err.message) },
    );
  };

  const savedLogo = companyLogoUrl(company);

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5 shadow-card"
    >
      <fieldset disabled={!canEdit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <Field
            label="Company name"
            name="name"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
          />
          <label className="block">
            <span
              className="block text-xs font-medium text-neutral-700"
              title="Used for video intros and outros"
            >
              Brand colour (videos)
            </span>
            <input
              type="color"
              value={form.brandColor}
              onChange={(e) => set('brandColor', e.target.value)}
              className="mt-1 h-9 w-24 cursor-pointer rounded-md border border-neutral-300"
            />
          </label>
        </div>

        <div>
          <span className="text-xs font-medium text-neutral-700">Logo</span>
          <p className="text-xs text-neutral-500">
            PNG with a transparent background works best. Shown in video intros / outros and in the
            corner of images and videos.
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {savedLogo && !logo && !removeLogo && (
              <img
                src={savedLogo}
                alt=""
                className="h-10 rounded bg-neutral-100 object-contain p-1"
              />
            )}
            <input
              type="file"
              accept={ACCEPTED_LOGO_TYPES.join(',')}
              onChange={(e) => {
                setSaved(false);
                setLogo(e.target.files?.[0]);
                setRemoveLogo(false);
              }}
              className="text-xs"
            />
            {company.hasLogo && !logo && (
              <label className="flex items-center gap-1 text-xs text-neutral-600">
                <input
                  type="checkbox"
                  checked={removeLogo}
                  onChange={(e) => {
                    setSaved(false);
                    setRemoveLogo(e.target.checked);
                  }}
                />
                Remove the logo
              </label>
            )}
          </div>
        </div>

        <Field
          label="Intro line (start of videos)"
          name="introText"
          placeholder="e.g. Kitchens made to measure"
          value={form.introText}
          onChange={(e) => set('introText', e.target.value)}
        />
        <Field
          label="Outro line (end of videos)"
          name="outroText"
          placeholder="e.g. www.example.com · +91 98765 43210"
          value={form.outroText}
          onChange={(e) => set('outroText', e.target.value)}
        />
      </fieldset>

      <div>
        <span className="text-xs font-medium text-neutral-700">Video intro preview</span>
        <canvas
          ref={preview}
          width={640}
          height={360}
          className="mt-1 block w-full max-w-md rounded-md border border-neutral-200"
        />
      </div>

      {!canEdit && <p className="text-xs text-neutral-500">Only admins can change these.</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {canEdit && (
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={save.isPending}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
          {saved && <span className="text-xs text-neutral-600">Saved.</span>}
        </div>
      )}
    </form>
  );
}
