import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../editorStore';

/** Header (title, actions, close) and scrolling body of an inspector panel. */
export function InspectorFrame({
  title,
  subtitle,
  picture,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  picture?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const clearSelection = useEditorStore((state) => state.clearSelection);
  return (
    <>
      <header className="border-b border-neutral-200 p-4">
        <div className="flex items-start gap-3">
          {picture}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-neutral-900" title={title}>
              {title}
            </h2>
            {subtitle && <p className="text-xs text-neutral-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={clearSelection}
            title="Done (Esc)"
            className="rounded-lg p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X size={16} />
          </button>
        </div>
        {actions && <div className="mt-3 flex flex-wrap gap-1.5">{actions}</div>}
      </header>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">{children}</div>
    </>
  );
}
