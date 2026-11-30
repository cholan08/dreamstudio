import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { setupRequestSchema } from '@dreamstudio/shared';
import { Field } from '../../components/Field';
import { useRunSetup, useSetupStatus } from '../../api/session';
import { authClient } from '../../lib/auth-client';
import { AuthCard } from './AuthCard';

/** First run only: the company name and the first admin account. */
export function SetupPage() {
  const setup = useSetupStatus();
  const runSetup = useRunSetup();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    companyName: '',
    name: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [error, setError] = useState<string | null>(null);

  if (setup.isPending) return null;
  if (!setup.data?.needsSetup) return <Navigate to="/login" replace />;

  const update = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.password !== form.confirm) {
      setError('The two passwords are not the same.');
      return;
    }
    const parsed = setupRequestSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setError(null);
    runSetup.mutate(parsed.data, {
      onSuccess: async () => {
        await authClient.signIn.email({ email: parsed.data.email, password: parsed.data.password });
        navigate('/', { replace: true });
      },
      onError: (err) => setError(err.message),
    });
  };

  return (
    <AuthCard
      title="Welcome — set up your company"
      subtitle="This creates the first admin account. It is only shown once."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Company name"
          name="companyName"
          required
          value={form.companyName}
          onChange={update('companyName')}
        />
        <Field
          label="Your name"
          name="name"
          autoComplete="name"
          required
          value={form.name}
          onChange={update('name')}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={update('email')}
        />
        <Field
          label="Password (at least 8 characters)"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={update('password')}
        />
        <Field
          label="Repeat password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={update('confirm')}
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={runSetup.isPending}
          className="w-full inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {runSetup.isPending ? 'Creating…' : 'Create admin account'}
        </button>
      </form>
    </AuthCard>
  );
}
