import { useState, type FormEvent } from 'react';
import { KeyRound, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { Badge, Button, Page, PageHeader, Spinner, TextInput, cx } from '../../components/ui';
import {
  createUserRequestSchema,
  passwordSchema,
  type CurrentUser,
  type UserRole,
  type UserSummary,
} from '@dreamstudio/shared';
import { Field } from '../../components/Field';
import { useCreateUser, useSetUserAccess, useSetUserPassword, useUsers } from '../../api/users';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

/**
 * One person. For colleagues (not yourself): a new password when they forgot theirs, and
 * removing or giving back access — both sign them out everywhere at once.
 */
function UserRow({ user, isMe }: { user: UserSummary; isMe: boolean }) {
  const setPassword = useSetUserPassword();
  const setAccess = useSetUserAccess();
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const savePassword = (event: FormEvent) => {
    event.preventDefault();
    const parsed = passwordSchema.safeParse(newPassword ?? '');
    if (!parsed.success) {
      setMessage({ text: parsed.error.issues[0]?.message ?? 'Check the password.', error: true });
      return;
    }
    setPassword.mutate(
      { userId: user.id, password: parsed.data },
      {
        onSuccess: () => {
          setNewPassword(null);
          setMessage({
            text: `New password saved. ${user.name} is signed out everywhere — give them the new password in person.`,
            error: false,
          });
        },
        onError: (err) => setMessage({ text: err.message, error: true }),
      },
    );
  };

  const toggleAccess = () => {
    if (
      user.active &&
      !window.confirm(
        `Remove ${user.name}'s access? They are signed out at once and cannot sign in until you give access again. Their projects stay.`,
      )
    ) {
      return;
    }
    setAccess.mutate(
      { userId: user.id, active: !user.active },
      {
        onSuccess: () =>
          setMessage({
            text: user.active
              ? `${user.name} can no longer sign in.`
              : `${user.name} can sign in again.`,
            error: false,
          }),
        onError: (err) => setMessage({ text: err.message, error: true }),
      },
    );
  };

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={cx(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
            user.active ? 'bg-accent-soft text-accent' : 'bg-neutral-100 text-neutral-400',
          )}
        >
          {initials(user.name)}
        </span>
        <div className={cx('min-w-0 flex-1', !user.active && 'opacity-60')}>
          <p className="truncate text-sm font-medium text-neutral-900">
            {user.name} {isMe && <span className="text-neutral-400">(you)</span>}
          </p>
          <p className="truncate text-xs text-neutral-500">{user.email}</p>
        </div>
        {!user.active && <Badge tone="neutral">No access</Badge>}
        <Badge tone={user.role === 'admin' ? 'accent' : 'neutral'}>
          {user.role === 'admin' ? 'Admin' : 'Designer'}
        </Badge>
        <span className="w-28 text-right text-xs text-neutral-500">
          {formatDate(user.createdAt)}
        </span>
        {!isMe && (
          <div className="flex gap-1.5">
            {user.active && (
              <Button
                size="sm"
                icon={KeyRound}
                onClick={() => {
                  setMessage(null);
                  setNewPassword(newPassword === null ? '' : null);
                }}
              >
                New password
              </Button>
            )}
            <Button
              size="sm"
              variant={user.active ? 'danger' : 'secondary'}
              icon={user.active ? UserX : UserCheck}
              loading={setAccess.isPending}
              onClick={toggleAccess}
            >
              {user.active ? 'Remove access' : 'Give access again'}
            </Button>
          </div>
        )}
      </div>
      {newPassword !== null && (
        <form onSubmit={savePassword} className="mt-3 flex flex-wrap items-center gap-2 pl-13">
          <TextInput
            aria-label={`New password for ${user.name}`}
            placeholder="New password (at least 8 characters)"
            type="text"
            autoComplete="off"
            autoFocus
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-72"
          />
          <Button type="submit" size="sm" variant="primary" loading={setPassword.isPending}>
            Save password
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setNewPassword(null)}>
            Cancel
          </Button>
        </form>
      )}
      {message && (
        <p className={cx('mt-2 pl-13 text-xs', message.error ? 'text-red-600' : 'text-green-700')}>
          {message.text}
        </p>
      )}
    </li>
  );
}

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
            {added} can now sign in. Give them their first password in person — they can change it
            with the key button at the top.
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
            <UserRow key={user.id} user={user} isMe={user.id === me.id} />
          ))}
        </ul>
      )}
    </Page>
  );
}
