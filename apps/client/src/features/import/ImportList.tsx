import type { ImportSummary } from '@dreamstudio/shared';

interface ImportListProps {
  imports: ImportSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/** All imports (versions) of a project, newest first. */
export function ImportList({ imports, selectedId, onSelect }: ImportListProps) {
  if (imports.length === 0) return null;

  return (
    <section>
      <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">Versions</h2>
      <ul className="mt-2 space-y-1">
        {imports.map((item) => {
          const selected = item.id === selectedId;
          const ready = item.status === 'READY';
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => onSelect(item.id)}
                className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                  selected
                    ? 'border-accent bg-accent-soft text-neutral-900'
                    : 'border-transparent hover:bg-neutral-100 disabled:hover:bg-transparent'
                }`}
              >
                <span className="font-medium">v{item.version}</span>
                <span className={'text-neutral-500'}>
                  {' · '}
                  {formatDateTime(item.createdAt)}
                </span>
                {item.status === 'FAILED' && <span className="text-red-600"> · failed</span>}
                {item.status === 'PROCESSING' && (
                  <span className="text-neutral-500"> · converting…</span>
                )}
                <span className={`block truncate ${'text-neutral-400'}`}>
                  {item.error ?? item.fileName}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
