import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Field } from '../../components/Field';
import { useSetupStatus } from '../../api/session';
import { authClient } from '../../lib/auth-client';
import { AuthCard } from './AuthCard';

export function LoginPage() {
  const { data: session, isPending } = authClient.useSession();
  const setup = useSetupStatus();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isPending || setup.isPending) return null;
  if (setup.data?.needsSetup) return <Navigate to="/setup" replace />;
  if (session) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await authClient.signIn.email({ email, password });
    setSubmitting(false);
    if (signInError) setError(signInError.message ?? 'Sign-in failed.');
    else navigate('/', { replace: true });
  };

  return (
    <AuthCard title="Sign in">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="text-xs text-neutral-500">No account? Ask an admin of your company.</p>
      </form>
    </AuthCard>
  );
}
