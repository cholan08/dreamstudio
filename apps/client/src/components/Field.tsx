import type { InputHTMLAttributes } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

/** A labelled text input. */
export function Field({ label, id, ...input }: FieldProps) {
  const inputId = id ?? input.name;
  return (
    <label htmlFor={inputId} className="block">
      <span className="text-xs font-medium text-neutral-700">{label}</span>
      <input
        id={inputId}
        {...input}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
      />
    </label>
  );
}
