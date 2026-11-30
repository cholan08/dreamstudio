import { useState } from 'react';
import { Link } from 'react-router';
import { Box, Clock, FolderKanban, Plus, Search, User } from 'lucide-react';
import { useProjects } from '../../api/projects';
import { Badge, Button, EmptyState, Page, PageHeader, Spinner } from '../../components/ui';
import { NewProjectForm } from './NewProjectForm';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Soft colour per project (stable from its name), so cards are easy to tell apart. */
const HUES = [210, 160, 30, 280, 340, 190, 50, 120];
const hueFor = (name: string) =>
  HUES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % HUES.length]!;

/** Home page: all projects, newest activity first. */
export function ProjectsPage() {
  const { data: projects, isPending, error } = useProjects();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');

  const search = query.trim().toLowerCase();
  const shown = (projects ?? []).filter(
    (project) =>
      !search ||
      project.name.toLowerCase().includes(search) ||
      (project.customerName ?? '').toLowerCase().includes(search),
  );

  return (
    <Page wide>
      <PageHeader
        icon={FolderKanban}
        title="Projects"
        description={
          projects
            ? `${projects.length} project${projects.length === 1 ? '' : 's'} · newest activity first`
            : 'Your customers’ designs'
        }
        actions={
          <>
            <label className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search projects or customers"
                className="h-9 w-72 rounded-lg border border-neutral-300 bg-white pr-3 pl-9 text-sm shadow-sm placeholder:text-neutral-400 focus:border-accent focus:ring-3 focus:ring-accent-soft focus:outline-none"
              />
            </label>
            {!creating && (
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                New project
              </Button>
            )}
          </>
        }
      />

      {creating && <NewProjectForm onCancel={() => setCreating(false)} />}

      {isPending && <Spinner label="Loading projects…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {projects && projects.length === 0 && !creating && (
        <EmptyState icon={FolderKanban} title="No projects yet">
          Create a project for a customer, then import the Cabinet Vision design.
          <div className="mt-4">
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              New project
            </Button>
          </div>
        </EmptyState>
      )}
      {projects && projects.length > 0 && shown.length === 0 && (
        <p className="text-sm text-neutral-500">No project matches “{query}”.</p>
      )}

      {shown.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((project) => {
            const hue = hueFor(project.name);
            return (
              <li key={project.id}>
                <Link
                  to={`/projects/${project.id}`}
                  className="group flex h-full flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-pop"
                >
                  <div
                    className="relative flex h-28 items-end p-4"
                    style={{
                      background: `linear-gradient(135deg, hsl(${hue} 45% 92%), hsl(${hue + 25} 50% 84%))`,
                    }}
                  >
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/80 text-lg font-semibold shadow-sm backdrop-blur"
                      style={{ color: `hsl(${hue} 45% 30%)` }}
                    >
                      {project.name.slice(0, 1).toUpperCase()}
                    </span>
                    <Box
                      size={64}
                      strokeWidth={1}
                      className="absolute top-3 right-3 opacity-20"
                      style={{ color: `hsl(${hue} 45% 30%)` }}
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-neutral-900 group-hover:text-accent">
                        {project.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-neutral-500">
                        <User size={13} />
                        {project.customerName ?? 'No customer'}
                      </p>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2">
                      {project.importCount === 0 ? (
                        <Badge tone="amber">No design yet</Badge>
                      ) : (
                        <Badge tone="accent">
                          {project.importCount} version{project.importCount === 1 ? '' : 's'}
                        </Badge>
                      )}
                      <span className="flex items-center gap-1 text-xs text-neutral-500">
                        <Clock size={12} />
                        {formatDate(project.updatedAt)}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
