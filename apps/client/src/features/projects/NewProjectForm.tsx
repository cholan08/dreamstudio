import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { FolderPlus } from 'lucide-react';
import { createProjectRequestSchema } from '@dreamstudio/shared';
import { useCreateProject } from '../../api/projects';
import { Button, Card, FormRow, TextInput } from '../../components/ui';

/** Name + customer → creates the project and opens it. */
export function NewProjectForm({ onCancel }: { onCancel?: () => void }) {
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
    <Card className="p-5">
      <form onSubmit={submit}>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <FolderPlus size={16} className="text-accent" />
          New project
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FormRow label="Project name">
            <TextInput
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Smith kitchen"
            />
          </FormRow>
          <FormRow label="Customer (optional)">
            <TextInput
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="e.g. Mr & Mrs Smith"
            />
          </FormRow>
        </div>
        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <Button type="submit" variant="primary" loading={createProject.isPending}>
            Create and open
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
