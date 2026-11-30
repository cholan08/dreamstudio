import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { createProjectRequestSchema } from '@dreamstudio/shared';
import { useCreateProject } from '../../api/projects';

/** Name + customer → creates the project and opens it. */
export function NewProjectForm() {
  const [name, setName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createProject = useCreateProject();
  const navigate = useNavigate();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Same rules as the server (packages/shared).
    const parsed = createProjectRequestSchema.safeParse({
      name,
      customerName: customerName || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setError(null);
    createProject.mutate(parsed.data, {
      onSuccess: (project) => navigate(`/projects/${project.id}`),
      onError: (err) => setError(err.message),
    });
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-neutral-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-neutral-900">New project</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Project name, e.g. Smith kitchen"
          className="min-w-48 flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm"
        />
        <input
          value={customerName}
          onChange={(event) => setCustomerName(event.target.value)}
          placeholder="Customer (optional)"
          className="min-w-48 flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={createProject.isPending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-400"
        >
          {createProject.isPending ? 'Creating…' : 'Create'}
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </form>
  );
}
