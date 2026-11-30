import { useState, type FormEvent } from 'react';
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
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Users</h1>
          <p className="text-sm text-neutral-500">People of {me.companyName} who can sign in.</p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4"
        >
          <h2 className="text-sm font-semibold text-neutral-900">Add a person</h2>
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
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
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
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-400"
          >
            {createUser.isPending ? 'Adding…' : 'Add person'}
          </button>
        </form>

        {isPending && <p className="text-sm text-neutral-500">Loading users…</p>}
        {error && <p className="text-sm text-red-600">{error.message}</p>}
        {users && (
          <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
            {users.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-900">
                    {user.name}{' '}
                    {user.id === me.id && <span className="text-neutral-400">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-neutral-500">{user.email}</p>
                </div>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                  {user.role}
                </span>
                <span className="w-28 text-right text-xs text-neutral-500">
                  {formatDate(user.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
