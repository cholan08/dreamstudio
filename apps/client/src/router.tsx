import * as Sentry from '@sentry/react';
import { createBrowserRouter, Link } from 'react-router';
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
