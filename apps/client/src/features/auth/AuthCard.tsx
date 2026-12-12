import type { ReactNode } from 'react';
import { Box, Film, ImageIcon, Layers } from 'lucide-react';
import { LovitLogo } from '../../components/LovitLogo';

/** Faint drafting grid behind the brand panel (the identity's 10-unit construction grid). */
const BLUEPRINT_GRID = {
  backgroundImage:
    'linear-gradient(to right, rgb(142 162 240 / 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgb(142 162 240 / 0.07) 1px, transparent 1px)',
  backgroundSize: '32px 32px',
};

const FEATURES = [
  { icon: Box, text: 'Cabinet Vision designs in 3D, in the browser' },
  { icon: Layers, text: 'Real decors, lighting and furniture' },
  { icon: ImageIcon, text: 'Photoreal images for your customers' },
  { icon: Film, text: 'Walkthrough videos with your branding' },
];

/** Sign-in and first-run setup: product side panel + form card. */
export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full bg-canvas">
      <aside className="relative hidden w-[44%] max-w-xl overflow-hidden bg-brand-night p-12 text-white lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={BLUEPRINT_GRID} />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -left-40 h-[36rem] w-[36rem] rounded-full opacity-60 blur-3xl"
          style={{
            background: 'radial-gradient(circle, var(--color-brand-navy), transparent 65%)',
          }}
        />
        <LovitLogo on="dark" className="relative h-9 self-start" />
        <div className="relative mt-auto">
          <h2 className="text-[2.5rem] leading-[3rem] font-bold tracking-tight">
            Present interiors the way your customers will live in them.
          </h2>
          <ul className="mt-8 space-y-3.5">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/80">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-navy/40 text-brand-mist ring-1 ring-brand-drafting/20">
                  <Icon size={16} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <LovitLogo className="mb-10 h-8 lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-neutral-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
