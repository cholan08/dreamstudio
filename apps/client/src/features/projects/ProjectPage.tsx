import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  Box,
  Boxes,
  FileUp,
  Images,
  Info,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { cx } from '../../components/ui';
import type { CameraView } from '@dreamstudio/shared';
import { useFurniture } from '../../api/furniture';
import { useAliases, useMaterials } from '../../api/materials';
import { importModelUrl, useProject } from '../../api/projects';
import { useScene } from '../../api/scenes';
import { useCurrentUser } from '../../components/AppLayout';
import { EditorCanvas } from '../editor/EditorCanvas';
import { useEditorStore, type CameraMode } from '../editor/editorStore';
import { EditorToolbar } from '../editor/EditorToolbar';
import { FurniturePanel } from '../editor/FurniturePanel';
import { LightingPanel } from '../editor/LightingPanel';
import { PartInspector } from '../editor/PartInspector';
import { useEditorShortcuts } from '../editor/useEditorShortcuts';
import { useSceneAutosave } from '../editor/useSceneAutosave';
import { ImportList } from '../import/ImportList';
import { RendersPanel } from '../render/RendersPanel';
import { ImportPanel } from '../import/ImportPanel';
import { ImportSummary } from '../import/ImportSummary';
import { SyncPanel } from '../import/SyncPanel';
import { CategoryPanel } from '../viewer/CategoryPanel';
import { defaultVisibility, type CategoryVisibility } from '../viewer/categories';

type SideTab = 'design' | 'parts' | 'media' | 'info';
const SIDE_TABS: { id: SideTab; label: string; icon: LucideIcon }[] = [
  { id: 'design', label: 'Design', icon: FileUp },
  { id: 'parts', label: 'Parts', icon: Boxes },
  { id: 'media', label: 'Media', icon: Images },
  { id: 'info', label: 'Info', icon: Info },
];

// Loaded when first opened: the photoreal renderer (WebGPU, path tracer) is large.
const VideoDialog = lazy(() =>
  import('../video/VideoDialog').then((module) => ({ default: module.VideoDialog })),
);
const RenderDialog = lazy(() =>
  import('../render/RenderDialog').then((module) => ({ default: module.RenderDialog })),
);

/** One project: import designs, pick a version, edit it in 3D. */
export function ProjectPage() {
  const { projectId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: project, isPending, error } = useProject(projectId);
  const me = useCurrentUser();
  const [renderOpen, setRenderOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  // Selected version: ?import=<id>, otherwise the newest one that converted.
  const requestedId = searchParams.get('import');
  const readyImports = project?.imports.filter((item) => item.status === 'READY') ?? [];
  const selected = readyImports.find((item) => item.id === requestedId) ?? readyImports[0] ?? null;

  // Part visibility, reset whenever another version is shown.
  const [visibility, setVisibility] = useState<CategoryVisibility>({});
  const [visibilityFor, setVisibilityFor] = useState<string | null>(null);
  if (selected?.report && visibilityFor !== selected.id) {
    setVisibilityFor(selected.id);
    setVisibility({
      ...defaultVisibility(selected.report),
      ...(useEditorStore.getState().mode === 'walk' ? { CEIL: true } : {}),
    });
  }

  // Load the saved editor choices of the selected version into the editor.
  const scene = useScene(selected?.id ?? null);
  const editorImportId = useEditorStore((state) => state.importId);
  const loadScene = useEditorStore((state) => state.load);
  const selectedPartCount = useEditorStore((state) => state.selected.length);
  const panel = useEditorStore((state) => state.panel);
  const setMode = useEditorStore((state) => state.setMode);
  useEffect(() => {
    if (selected && scene.data?.importId === selected.id && editorImportId !== selected.id) {
      loadScene(
        selected.id,
        scene.data.data.materials,
        scene.data.data.lighting,
        scene.data.data.furniture,
        scene.data.data.views,
      );
    }
  }, [selected, scene.data, editorImportId, loadScene]);
  const editorReady = Boolean(selected) && editorImportId === selected?.id;

  // Company libraries and remembered choices.
  const materials = useMaterials();
  const furniture = useFurniture();
  const setFurnitureLibrary = useEditorStore((state) => state.setFurnitureLibrary);
  const aliases = useAliases();
  const setLibrary = useEditorStore((state) => state.setLibrary);
  const setAliases = useEditorStore((state) => state.setAliases);
  useEffect(() => {
    if (materials.data) setLibrary(materials.data);
  }, [materials.data, setLibrary]);
  useEffect(() => {
    if (aliases.data) setAliases(aliases.data);
  }, [aliases.data, setAliases]);
  useEffect(() => {
    if (furniture.data) setFurnitureLibrary(furniture.data);
  }, [furniture.data, setFurnitureLibrary]);

  const { status: saveStatus, retry: retrySave } = useSceneAutosave();
  useEditorShortcuts();
  const [resetToken, setResetToken] = useState(0);
  const [sideTab, setSideTab] = useState<SideTab>('design');

  const changeMode = (mode: CameraMode) => {
    setMode(mode);
    // Inside the room the ceiling belongs in view; from outside it blocks the view.
    if (selected?.report?.categories.some((category) => category.code === 'CEIL')) {
      setVisibility((current) => ({ ...current, CEIL: mode === 'walk' }));
    }
  };

  /** Saved view: switch camera mode (and ceiling) first, then move the camera. */
  const goToView = (view: CameraView) => {
    if (useEditorStore.getState().mode !== view.mode) changeMode(view.mode);
    useEditorStore.getState().requestView(view);
  };

  const selectImport = (id: string) => setSearchParams({ import: id }, { replace: true });

  if (isPending) return <p className="p-6 text-sm text-neutral-500">Loading project…</p>;
  if (error || !project) {
    return (
      <div className="p-6 text-sm">
        <p className="text-red-600">{error?.message ?? 'Project not found.'}</p>
        <Link to="/" className="mt-2 inline-block text-neutral-600 underline">
          Back to projects
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <aside className="flex w-80 shrink-0 flex-col border-r border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-4 pt-3 pb-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft size={13} />
            Projects
          </Link>
          <h1
            className="mt-1.5 truncate text-base font-semibold text-neutral-900"
            title={project.name}
          >
            {project.name}
          </h1>
          <p className="truncate text-xs text-neutral-500">
            {project.customerName ?? 'No customer'}
            {selected && ` · v${selected.version}`}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-1 border-b border-neutral-200 p-2">
          {SIDE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSideTab(id)}
              className={cx(
                'flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition',
                sideTab === id
                  ? 'bg-accent-soft text-accent'
                  : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900',
              )}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
          {sideTab === 'design' && (
            <>
              <ImportPanel
                projectId={project.id}
                hasImports={project.imports.length > 0}
                onImported={(result) => selectImport(result.id)}
              />
              <ImportList
                imports={project.imports}
                selectedId={selected?.id ?? null}
                onSelect={selectImport}
              />
            </>
          )}
          {sideTab === 'parts' &&
            (selected?.report ? (
              <CategoryPanel
                categories={selected.report.categories}
                visibility={visibility}
                onChange={setVisibility}
                onReset={() => selected.report && setVisibility(defaultVisibility(selected.report))}
              />
            ) : (
              <p className="text-xs text-neutral-500">Import a design to see its parts.</p>
            ))}
          {sideTab === 'media' && <RendersPanel projectId={project.id} showEmpty />}
          {sideTab === 'info' &&
            (selected?.report ? (
              <>
                <SyncPanel projectId={project.id} imports={project.imports} selected={selected} />
                <ImportSummary report={selected.report} />
              </>
            ) : (
              <p className="text-xs text-neutral-500">Import a design to see its details.</p>
            ))}
        </div>
      </aside>

      <main className="@container relative min-w-0 flex-1">
        {!selected && (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-500">
              <Box size={30} strokeWidth={1.5} />
            </span>
            <p className="mt-4 text-base font-medium text-neutral-900">No design yet</p>
            <p className="mt-1 max-w-sm text-sm text-neutral-500">
              Import the Cabinet Vision COLLADA export (Design tab on the left) to see the room in
              3D.
            </p>
          </div>
        )}
        {selected && scene.error && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-red-600">
            {scene.error.message}
          </div>
        )}
        {selected && !scene.error && !editorReady && (
          <div className="flex h-full items-center justify-center gap-2 p-6 text-sm text-neutral-500">
            <Loader2 size={16} className="animate-spin" />
            Loading the design…
          </div>
        )}
        {selected && editorReady && (
          <>
            <EditorCanvas
              url={importModelUrl(selected.id)}
              visibility={visibility}
              resetToken={resetToken}
            />
            <EditorToolbar
              saveStatus={saveStatus}
              onRetrySave={retrySave}
              onModeChange={changeMode}
              onResetView={() => setResetToken((token) => token + 1)}
              onGoToView={goToView}
              onRender={() => setRenderOpen(true)}
              onVideo={() => setVideoOpen(true)}
            />
          </>
        )}
      </main>

      {editorReady && videoOpen && selected && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 text-sm text-white">
              Loading…
            </div>
          }
        >
          <VideoDialog
            projectId={project.id}
            projectName={project.name}
            importId={selected.id}
            companyName={me.companyName}
            onGoToView={goToView}
            onClose={() => setVideoOpen(false)}
          />
        </Suspense>
      )}
      {editorReady && renderOpen && selected && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 text-sm text-white">
              Loading…
            </div>
          }
        >
          <RenderDialog
            projectId={project.id}
            projectName={project.name}
            importId={selected.id}
            companyName={me.companyName}
            onGoToView={goToView}
            onClose={() => setRenderOpen(false)}
          />
        </Suspense>
      )}
      {editorReady && panel === 'lighting' && <LightingPanel />}
      {editorReady && panel === 'furniture' && <FurniturePanel />}
      {editorReady && panel === 'parts' && selectedPartCount > 0 && (
        <PartInspector visibility={visibility} />
      )}
    </div>
  );
}
