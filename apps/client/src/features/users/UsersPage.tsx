import { useState, type FormEvent } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { Badge, Page, PageHeader, Spinner } from '../../components/ui';
import { createUserRequestSchema, type CurrentUser, type UserRole } from '@dreamstudio/shared';
import { Field } from '../../components/Field';
import { useCreateUser, useUsers } from '../../api/users';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Admins: the people of the company, and adding new ones. */
export function UsersPage({ me }: { me: CurrentUser }) {
  const { data: users, isPending, error } = useUsers();
  const createUser = useCreateUser();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'designer' as UserRole,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  if (me.role !== 'admin') {
    return <p className="p-6 text-sm text-neutral-600">Only admins can manage users.</p>;
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createUserRequestSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setFormError(null);
    createUser.mutate(parsed.data, {
      onSuccess: () => {
        setAdded(parsed.data.email);
        setForm({ name: '', email: '', password: '', role: 'designer' });
      },
      onError: (err) => setFormError(err.message),
    });
  };

  return (
    <Page>
      <PageHeader
        icon={Users}
        title="Users"
        description={`People of ${me.companyName} who can sign in`}
      />

      <form
        onSubmit={submit}
        className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-card"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <UserPlus size={16} className="text-accent" />
          Add a person
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Name"
            name="name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Field
            label="Email"
            name="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Field
            label="First password (at least 8 characters)"
            name="password"
            type="text"
            autoComplete="off"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <label className="block">
            <span className="text-xs font-medium text-neutral-700">Role</span>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="mt-1.5 h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
            >
              <option value="designer">Designer — works on projects</option>
              <option value="admin">Admin — also manages users</option>
            </select>
          </label>
        </div>
        {formError && <p className="text-xs text-red-600">{formError}</p>}
        {added && !formError && (
          <p className="text-xs text-green-700">
            {added} can now sign in. Give them their first password in person.
          </p>
        )}
        <button
          type="submit"
          disabled={createUser.isPending}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {createUser.isPending ? 'Adding…' : 'Add person'}
        </button>
      </form>

      {isPending && <Spinner label="Loading users…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {users && (
        <ul className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
          {users.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                {user.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase() ?? '')
                  .join('')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-neutral-900">
                  {user.name} {user.id === me.id && <span className="text-neutral-400">(you)</span>}
                </p>
                <p className="truncate text-xs text-neutral-500">{user.email}</p>
              </div>
              <Badge tone={user.role === 'admin' ? 'accent' : 'neutral'}>
                {user.role === 'admin' ? 'Admin' : 'Designer'}
              </Badge>
              <span className="w-28 text-right text-xs text-neutral-500">
                {formatDate(user.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
