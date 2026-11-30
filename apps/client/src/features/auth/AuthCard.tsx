import type { ReactNode } from 'react';
import { Box, Film, ImageIcon, Layers } from 'lucide-react';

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
      <aside className="relative hidden w-[44%] max-w-xl overflow-hidden bg-[#111216] p-12 text-white lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -left-40 h-[36rem] w-[36rem] rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--color-accent), transparent 65%)' }}
        />
        <div className="relative flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
            <Box size={18} />
          </span>
          <span className="text-lg font-semibold tracking-tight">DreamStudio</span>
        </div>
        <div className="relative mt-auto">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">
            Present interiors the way your customers will live in them.
          </h2>
          <ul className="mt-8 space-y-3.5">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/80">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 ring-1 ring-white/10">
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
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg">
              <Box size={18} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-neutral-900">
              DreamStudio
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-neutral-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
