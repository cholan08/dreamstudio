import { useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import { changePasswordFormSchema } from '@dreamstudio/shared';
import { Field } from '../../components/Field';
import { Button, IconButton } from '../../components/ui';
import { authClient } from '../../lib/auth-client';

/** Better Auth's answer → a sentence for the designer. */
function changeError(error: { status?: number; code?: string; message?: string }): string {
  if (error.status === 429) return 'Too many tries in a short time. Please wait a minute.';
  if (error.code === 'INVALID_PASSWORD') return 'The current password is not right.';
  if (error.code === 'PASSWORD_TOO_SHORT') return 'The new password needs at least 8 characters.';
  return error.message || 'The password could not be changed. Please try again.';
}

/**
 * "Change my password": checks the current password (Better Auth's /api/auth/change-password,
 * rate limited) and, by default, signs out every other device.
 */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', repeatPassword: '' });
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = changePasswordFormSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the passwords.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const result = await authClient.changePassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: signOutOthers,
      });
      if (result.error) setError(changeError(result.error));
      else setDone(true);
    } catch {
      setError('The server could not be reached. Check the internet connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white shadow-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4">
          <h2
            id="change-password-title"
            className="flex items-center gap-2 text-sm font-semibold text-neutral-900"
          >
            <KeyRound size={16} className="text-accent" />
            Change my password
          </h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>

        {done ? (
          <div className="space-y-4 p-5">
            <p className="text-sm text-green-700">
              Your password is changed.
              {signOutOthers && ' Other computers and phones are signed out.'}
            </p>
            <Button variant="primary" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="space-y-3 p-5">
            <Field
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            />
            <Field
              label="New password (at least 8 characters)"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            />
            <Field
              label="New password again"
              name="repeatPassword"
              type="password"
              autoComplete="new-password"
              value={form.repeatPassword}
              onChange={(e) => setForm({ ...form, repeatPassword: e.target.value })}
            />
            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={signOutOthers}
                onChange={(e) => setSignOutOthers(e.target.checked)}
              />
              Sign out on my other computers and phones
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex gap-2 pt-1">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Change password'}
              </Button>
              <Button onClick={onClose}>Cancel</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
