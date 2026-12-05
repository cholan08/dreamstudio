import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../../../components/ui';

/** A titled block inside a drawer or the inspector. */
export function Section({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
          {Icon && <Icon size={13} strokeWidth={2.25} />}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A short explanation under a heading. */
export function Tip({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-relaxed text-neutral-500">{children}</p>;
}

interface SliderProps {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function Slider({ label, value, display, min, max, step, onChange }: SliderProps) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-neutral-700">
        <span>{label}</span>
        <span className="tabular-nums text-neutral-500">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1.5 w-full"
      />
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-neutral-700">
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-5 w-9 shrink-0 rounded-full transition',
          checked ? 'bg-accent' : 'bg-neutral-300',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-on-dark shadow transition-all',
            checked ? 'left-[18px]' : 'left-0.5',
          )}
        />
      </button>
    </label>
  );
}

/** A number in millimetres (stored in metres), with a label. */
export function MillimetreField({
  label,
  metres,
  min,
  max,
  step = 10,
  onChange,
}: {
  label: string;
  metres: number;
  min: number;
  max: number;
  step?: number;
  onChange: (metres: number) => void;
}) {
  return (
    <label className="block">
      <span className="text-[11px] text-neutral-500">{label}</span>
      <span className="mt-1 flex items-center rounded-lg border border-neutral-300 bg-white shadow-sm focus-within:border-accent focus-within:ring-3 focus-within:ring-accent-soft">
        <input
          type="number"
          step={step}
          min={min * 1000}
          max={max * 1000}
          value={Math.round(metres * 1000)}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (Number.isFinite(value)) onChange(Math.min(max, Math.max(min, value / 1000)));
          }}
          className="h-8 min-w-0 flex-1 bg-transparent px-2 text-xs tabular-nums outline-none"
        />
        <span className="pr-2 text-[11px] text-neutral-400">mm</span>
      </span>
    </label>
  );
}

/** Pick one of a few options (like tabs). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      className="grid gap-0.5 rounded-lg bg-neutral-100 p-0.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          className={cx(
            'rounded-md px-1.5 py-1 text-xs font-medium transition',
            value === option.id
              ? 'bg-white text-neutral-900 shadow-sm'
              : 'text-neutral-500 hover:text-neutral-900',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A keyboard key (or mouse action) for instructions: a clear key cap in the panel colours. */
export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-b-2 border-neutral-400 bg-neutral-100 px-1.5 font-sans text-[11px] leading-none font-semibold text-neutral-900">
      {children}
    </kbd>
  );
}

/** A picture card in a library grid; can be clicked and dragged into the room. */
export function LibraryCard({
  title,
  subtitle,
  active,
  disabled,
  onClick,
  onDragStart,
  children,
}: {
  title: string;
  subtitle?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  onDragStart?: (event: React.DragEvent) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={subtitle ? `${title} · ${subtitle}` : title}
      disabled={disabled}
      draggable={Boolean(onDragStart) && !disabled}
      onDragStart={onDragStart}
      onClick={onClick}
      className={cx(
        'group rounded-xl border p-1 text-left transition disabled:opacity-40',
        active
          ? 'border-accent bg-accent-soft ring-1 ring-accent'
          : 'border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50',
      )}
    >
      {children}
      <span className="mt-1 block truncate px-0.5 text-[11px] font-medium text-neutral-800">
        {title}
      </span>
      {subtitle && (
        <span className="block truncate px-0.5 text-[10px] text-neutral-500">{subtitle}</span>
      )}
    </button>
  );
}
