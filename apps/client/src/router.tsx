import * as Sentry from '@sentry/react';
import { useEffect } from 'react';
import { createBrowserRouter, Link, useRouteError } from 'react-router';
import { AppLayout, useCurrentUser } from './components/AppLayout';
import { LoginPage } from './features/auth/LoginPage';
import { SetupPage } from './features/auth/SetupPage';
import { CompanyPage } from './features/company/CompanyPage';
import { FurniturePage } from './features/furniture/FurniturePage';
import { MaterialsPage } from './features/materials/MaterialsPage';
import { ProjectPage } from './features/projects/ProjectPage';
import { ProjectsPage } from './features/projects/ProjectsPage';
import { UsersPage } from './features/users/UsersPage';

function NotFoundPage() {
  return (
    <div className="p-6 text-sm">
      <p className="text-neutral-700">This page does not exist.</p>
      <Link to="/" className="mt-2 inline-block text-neutral-600 underline">
        Back to projects
      </Link>
    </div>
  );
}

/** A page crashed: say so plainly (work is saved automatically) and offer a way back. */
function CrashPage() {
  const error = useRouteError();
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="flex h-full items-center justify-center bg-canvas p-6">
      <div className="max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-sm shadow-card">
        <p className="text-base font-semibold text-neutral-900">
          Something went wrong on this page
        </p>
        <p className="mt-2 text-neutral-600">
          Your work is saved automatically, so reloading is safe. If it happens again, tell us what
          you were doing.
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-accent px-3.5 py-2 font-medium text-accent-fg"
          >
            Reload
          </button>
          <Link
            to="/"
            reloadDocument
            className="rounded-lg border border-neutral-300 px-3.5 py-2 text-neutral-700"
          >
            Back to projects
          </Link>
        </div>
        {import.meta.env.DEV && error instanceof Error && (
          <pre className="mt-4 max-h-40 overflow-auto rounded bg-neutral-100 p-2 text-xs text-red-700">
            {error.message}
          </pre>
        )}
      </div>
    </div>
  );
}

function UsersRoute() {
  return <UsersPage me={useCurrentUser()} />;
}

function MaterialsRoute() {
  return <MaterialsPage me={useCurrentUser()} />;
}

function CompanyRoute() {
  return <CompanyPage me={useCurrentUser()} />;
}

function FurnitureRoute() {
  return <FurniturePage me={useCurrentUser()} />;
}

// Wrapped so Sentry names page loads by route pattern (runs after Sentry.init in instrument.ts).
const sentryCreateBrowserRouter = Sentry.wrapCreateBrowserRouter(createBrowserRouter);

export const router = sentryCreateBrowserRouter([
  // Open to everyone
  { path: '/login', element: <LoginPage /> },
  { path: '/setup', element: <SetupPage /> },
  // Signed-in only (AppLayout redirects to /login or /setup)
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <CrashPage />,
    children: [
      { index: true, element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectPage /> },
      { path: 'materials', element: <MaterialsRoute /> },
      { path: 'furniture', element: <FurnitureRoute /> },
      { path: 'users', element: <UsersRoute /> },
      { path: 'company', element: <CompanyRoute /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
