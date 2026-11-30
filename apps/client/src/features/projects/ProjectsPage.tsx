import { Link } from 'react-router';
import { useProjects } from '../../api/projects';
import { NewProjectForm } from './NewProjectForm';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Home page: all projects, newest activity first. */
export function ProjectsPage() {
  const { data: projects, isPending, error } = useProjects();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <h1 className="text-xl font-semibold text-neutral-900">Projects</h1>
        <NewProjectForm />

        {isPending && <p className="text-sm text-neutral-500">Loading projects…</p>}
        {error && <p className="text-sm text-red-600">{error.message}</p>}
        {projects && projects.length === 0 && (
          <p className="text-sm text-neutral-500">No projects yet. Create the first one above.</p>
        )}

        {projects && projects.length > 0 && (
          <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
            {projects.map((project) => (
              <li key={project.id}>
                <Link
                  to={`/projects/${project.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-neutral-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-neutral-900">{project.name}</p>
                    <p className="truncate text-xs text-neutral-500">
                      {project.customerName ?? 'No customer'}
                    </p>
                  </div>
                  <p className="text-xs text-neutral-500">
                    {project.importCount === 0
                      ? 'No design imported'
                      : `${project.importCount} import${project.importCount === 1 ? '' : 's'}`}
                  </p>
                  <p className="w-28 text-right text-xs text-neutral-500">
                    {formatDate(project.updatedAt)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
