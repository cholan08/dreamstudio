import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, NavLink, Outlet, useNavigate, useOutletContext } from 'react-router';
import type { CurrentUser } from '@dreamstudio/shared';
import { useMe, useSetupStatus } from '../api/session';
import { authClient } from '../lib/auth-client';
import { ServerStatus } from './ServerStatus';

/** Pages inside the layout get the signed-in user with `useCurrentUser()`. */
export function useCurrentUser(): CurrentUser {
  return useOutletContext<CurrentUser>();
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-sm text-neutral-500">
      {children}
    </div>
  );
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm ${isActive ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-900'}`;

/**
 * Every signed-in page: sends visitors to setup or sign-in first,
 * then shows the top bar and the current page.
 */
export function AppLayout() {
  const { data: session, isPending } = authClient.useSession();
  const setup = useSetupStatus();
  const me = useMe(session?.user.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  if (isPending || setup.isPending) return <Message>Loading…</Message>;
  if (setup.data?.needsSetup) return <Navigate to="/setup" replace />;
  if (!session) return <Navigate to="/login" replace />;
  if (me.isPending) return <Message>Loading…</Message>;
  if (me.error || !me.data) {
    return (
      <Message>
        <span>
          {me.error?.message ?? 'Could not load your account.'}{' '}
          <button type="button" onClick={signOut} className="underline">
            Sign out
          </button>
        </span>
      </Message>
    );
  }

  const user = me.data;
  return (
    <div className="flex h-full flex-col bg-neutral-100">
      <header className="flex h-12 shrink-0 items-center gap-6 border-b border-neutral-200 bg-white px-4">
        <Link to="/" className="text-base font-semibold text-neutral-900">
          DreamStudio
        </Link>
        <nav className="flex items-center gap-4">
          <NavLink to="/" end className={navClass}>
            Projects
          </NavLink>
          <NavLink to="/materials" className={navClass}>
            Materials
          </NavLink>
          <NavLink to="/furniture" className={navClass}>
            Furniture
          </NavLink>
          {user.role === 'admin' && (
            <>
              <NavLink to="/users" className={navClass}>
                Users
              </NavLink>
              <NavLink to="/company" className={navClass}>
                Company
              </NavLink>
            </>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <ServerStatus />
          <span className="hidden text-xs text-neutral-500 sm:inline">
            {user.name} · {user.companyName}
          </span>
          <button
            type="button"
            onClick={signOut}
            className="text-sm text-neutral-600 hover:text-neutral-900"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <Outlet context={user} />
      </div>
    </div>
  );
}
