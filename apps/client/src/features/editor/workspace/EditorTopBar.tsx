import { Link } from 'react-router';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  Clapperboard,
  CloudUpload,
  Loader2,
  Moon,
  Presentation,
  Redo2,
  Sun,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { ImportSummary } from '@dreamstudio/shared';
import { companyLogoUrl, useCompany } from '../../../api/company';
import { useCurrentUser } from '../../../components/AppLayout';
import { setEditorTheme, useEditorTheme } from '../../../components/editorTheme';
import { cx, IconButton } from '../../../components/ui';
import { useEditorStore } from '../editorStore';
import type { SaveStatus } from '../useSceneAutosave';

const SAVE: Record<SaveStatus, { label: string; icon: LucideIcon; spin?: boolean }> = {
  saved: { label: 'Saved', icon: Check },
  unsaved: { label: 'Unsaved…', icon: CloudUpload },
  saving: { label: 'Saving…', icon: Loader2, spin: true },
  error: { label: 'Saving failed', icon: AlertTriangle },
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

interface EditorTopBarProps {
  projectName: string;
  customerName: string | null;
  imports: ImportSummary[];
  selectedId: string | null;
  onSelectImport: (id: string) => void;
  onImportNew: () => void;
  saveStatus: SaveStatus;
  onRetrySave: () => void;
  ready: boolean;
  onPresent: () => void;
  onVideo: () => void;
  onRender: () => void;
}

/** Project, version, undo / redo, save status, and the outputs: present, video, photoreal image. */
export function EditorTopBar({
  projectName,
  customerName,
  imports,
  selectedId,
  onSelectImport,
  onImportNew,
  saveStatus,
  onRetrySave,
  ready,
  onPresent,
  onVideo,
  onRender,
}: EditorTopBarProps) {
  const me = useCurrentUser();
  const company = useCompany(true);
  const canUndo = useEditorStore((state) => state.past.length > 0);
  const canRedo = useEditorStore((state) => state.future.length > 0);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const save = SAVE[saveStatus];
  const logo = company.data ? companyLogoUrl(company.data) : null;
  const companyName = company.data?.name ?? me.companyName;
  const readyImports = imports.filter((item) => item.status === 'READY');
  const theme = useEditorTheme();

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-3">
      <Link
        to="/"
        title="Back to projects"
        className="flex shrink-0 items-center gap-1.5 rounded-lg py-1 pr-2 pl-1 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ChevronLeft size={16} />
        {logo ? (
          <img src={logo} alt={companyName} className="h-7 max-w-24 object-contain" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-fg">
            {companyName.slice(0, 1).toUpperCase()}
          </span>
        )}
      </Link>

      <div className="min-w-0 leading-tight">
        <h1 className="truncate text-sm font-semibold text-neutral-900" title={projectName}>
          {projectName}
        </h1>
        <p className="truncate text-[11px] text-neutral-500">{customerName ?? 'No customer'}</p>
      </div>

      {readyImports.length > 0 && (
        <select
          value={selectedId ?? ''}
          onChange={(event) =>
            event.target.value === '__new' ? onImportNew() : onSelectImport(event.target.value)
          }
          title="Version of the design"
          className="h-8 max-w-48 shrink-0 rounded-lg border border-neutral-300 bg-white px-2 text-xs font-medium text-neutral-800 shadow-sm focus:border-accent focus:outline-none"
        >
          {readyImports.map((item) => (
            <option key={item.id} value={item.id}>
              v{item.version} · {formatDate(item.createdAt)}
            </option>
          ))}
          <option value="__new">+ Import a new version…</option>
        </select>
      )}

      {ready && (
        <div className="ml-2 flex items-center gap-0.5 border-l border-neutral-200 pl-3">
          <IconButton icon={Undo2} label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo} />
          <IconButton icon={Redo2} label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo} />
          <IconButton
            icon={theme === 'dark' ? Sun : Moon}
            label={theme === 'dark' ? 'Light workspace' : 'Dark workspace'}
            onClick={() => setEditorTheme(theme === 'dark' ? 'light' : 'dark')}
          />
          <span
            title={save.label}
            className={cx(
              'ml-2 hidden items-center gap-1.5 text-xs sm:flex',
              saveStatus === 'error' ? 'text-red-600' : 'text-neutral-500',
            )}
          >
            <save.icon size={14} className={save.spin ? 'animate-spin' : undefined} />
            {save.label}
            {saveStatus === 'error' && (
              <button type="button" onClick={onRetrySave} className="font-medium underline">
                Retry
              </button>
            )}
          </span>
        </div>
      )}

      {ready && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onPresent}
            title="Present to the customer: full screen, panels hidden (P)"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50"
          >
            <Presentation size={16} />
            <span className="hidden lg:inline">Present</span>
          </button>
          <button
            type="button"
            onClick={onVideo}
            title="Make a walkthrough video through your saved views"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50"
          >
            <Clapperboard size={16} />
            <span className="hidden lg:inline">Video</span>
          </button>
          <button
            type="button"
            onClick={onRender}
            title="Make a photoreal image of this view"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-semibold text-accent-fg shadow-sm transition hover:brightness-110"
          >
            <Camera size={16} />
            <span className="hidden md:inline">Photoreal image</span>
          </button>
        </div>
      )}
    </header>
  );
}
