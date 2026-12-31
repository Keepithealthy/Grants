import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';

type FieldProps = { label: string; wrong?: string; onText: (text: string) => void } & InputHTMLAttributes<HTMLInputElement>;

/** A field with its name above it and, in our words, what is wrong with it below. */
export function Field({ label, wrong, onText, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoComplete="off" aria-invalid={wrong ? true : undefined} aria-describedby={wrong && `${id}-wrong`}
             onChange={(e) => onText(e.target.value)} {...input} />
      {wrong && <span id={`${id}-wrong`} className="danger">{wrong}</span>}
    </div>
  );
}
