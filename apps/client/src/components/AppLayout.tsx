import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, NavLink, Outlet, useMatch, useNavigate, useOutletContext } from 'react-router';
import {
  Armchair,
  Building2,
  FolderKanban,
  KeyRound,
  Layers,
  LogOut,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { CurrentUser } from '@dreamstudio/shared';
import { companyLogoUrl, useCompany } from '../api/company';
import { useMe, useSetupStatus } from '../api/session';
import { ChangePasswordDialog } from '../features/account/ChangePasswordDialog';
import { authClient } from '../lib/auth-client';
import { useEditorTheme } from './editorTheme';
import { LovitLogo } from './LovitLogo';
import { ServerStatus } from './ServerStatus';
import { cx, IconButton, Spinner } from './ui';

/** Pages inside the layout get the signed-in user with `useCurrentUser()`. */
export function useCurrentUser(): CurrentUser {
  return useOutletContext<CurrentUser>();
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-sm text-neutral-500">
      <LovitLogo variant="symbol" className="h-12" />
      {children}
    </div>
  );
}

function NavItem({
  to,
  icon: Icon,
  label,
  end,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium transition',
          isActive
            ? 'bg-neutral-100 text-neutral-900'
            : 'text-neutral-500 hover:bg-neutral-100/70 hover:text-neutral-900',
        )
      }
    >
      <Icon size={16} strokeWidth={2} />
      <span className="hidden md:inline">{label}</span>
    </NavLink>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('') || '?';

/**
 * Every signed-in page: sends visitors to setup or sign-in first, then shows the top bar and
 * the current page. The app wears the Lov-it identity; the company's logo and name sit beside
 * it (the company's colour is for its images and videos). The project editor is dark.
 */
export function AppLayout() {
  const { data: session, isPending } = authClient.useSession();
  const setup = useSetupStatus();
  const me = useMe(session?.user.id);
  const company = useCompany(Boolean(session));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const inEditor = Boolean(useMatch('/projects/:projectId'));
  const editorTheme = useEditorTheme();
  const [changingPassword, setChangingPassword] = useState(false);

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  if (isPending || setup.isPending)
    return (
      <Message>
        <Spinner label="Loading…" />
      </Message>
    );
  if (setup.data?.needsSetup) return <Navigate to="/setup" replace />;
  if (!session) return <Navigate to="/login" replace />;
  if (me.isPending)
    return (
      <Message>
        <Spinner label="Loading…" />
      </Message>
    );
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
  const logo = company.data ? companyLogoUrl(company.data) : null;
  const companyName = company.data?.name ?? user.companyName;

  // The 3D workspace has its own top bar (project, version, outputs) and uses the full height;
  // light like the other pages, or dark (sun / moon button in its top bar).
  if (inEditor) {
    return (
      <div className={cx(editorTheme === 'dark' && 'theme-dark', 'flex h-full flex-col bg-canvas')}>
        <div className="min-h-0 flex-1">
          <Outlet context={user} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-canvas">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-neutral-200 bg-white px-3 sm:px-5">
        <NavLink to="/" title="Projects" className="flex shrink-0 items-center">
          {/* Primary logo needs ≥ 96 px of width; on narrow screens the symbol alone. */}
          <LovitLogo className="hidden h-6 sm:block" />
          <LovitLogo variant="symbol" compact className="h-7 sm:hidden" />
        </NavLink>

        <span className="hidden h-6 w-px bg-neutral-200 sm:block" />

        <span className="hidden min-w-0 items-center gap-2 sm:flex" title={companyName}>
          {logo ? (
            <img src={logo} alt={companyName} className="h-7 max-w-28 object-contain" />
          ) : (
            <span className="max-w-44 truncate text-sm font-semibold text-neutral-700">
              {companyName}
            </span>
          )}
        </span>

        <span className="mx-1 hidden h-6 w-px bg-neutral-200 md:block" />

        <nav className="flex items-center gap-1">
          <NavItem to="/" end icon={FolderKanban} label="Projects" />
          <NavItem to="/materials" icon={Layers} label="Materials" />
          <NavItem to="/furniture" icon={Armchair} label="Furniture" />
          {user.role === 'admin' && (
            <>
              <NavItem to="/users" icon={Users} label="Users" />
              <NavItem to="/company" icon={Building2} label="Company" />
            </>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <ServerStatus />
          <div className="flex items-center gap-2.5 border-l border-neutral-200 pl-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
              {initials(user.name)}
            </span>
            <span className="hidden leading-tight lg:block">
              <span className="block text-sm font-medium text-neutral-900">{user.name}</span>
              <span className="block text-[11px] text-neutral-500 capitalize">{user.role}</span>
            </span>
            <IconButton
              icon={KeyRound}
              label="Change my password"
              onClick={() => setChangingPassword(true)}
            />
            <IconButton icon={LogOut} label="Sign out" onClick={signOut} />
          </div>
        </div>
      </header>
      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
      <div className="min-h-0 flex-1">
        <Outlet context={user} />
      </div>
    </div>
  );
}
