import type { InputHTMLAttributes } from 'react';
import { TextInput } from './ui';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

/** A labelled text input. */
export function Field({ label, id, ...input }: FieldProps) {
  const inputId = id ?? input.name;
  return (
    <label htmlFor={inputId} className="block">
      <span className="text-xs font-medium text-neutral-700">{label}</span>
      <TextInput id={inputId} {...input} className="mt-1.5" />
    </label>
  );
}
