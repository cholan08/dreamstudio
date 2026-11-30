import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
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
      <aside className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-r border-neutral-200 bg-white p-4">
        <div>
          <Link to="/" className="text-xs text-neutral-500 hover:text-neutral-900">
            ← Projects
          </Link>
          <h1 className="mt-1 text-lg font-semibold text-neutral-900">{project.name}</h1>
          {project.customerName && (
            <p className="text-sm text-neutral-500">{project.customerName}</p>
          )}
        </div>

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

        {selected?.report && (
          <>
            <CategoryPanel
              categories={selected.report.categories}
              visibility={visibility}
              onChange={setVisibility}
              onReset={() => selected.report && setVisibility(defaultVisibility(selected.report))}
            />
            <SyncPanel projectId={project.id} imports={project.imports} selected={selected} />
            <ImportSummary report={selected.report} />
          </>
        )}

        <RendersPanel projectId={project.id} />
      </aside>

      <main className="relative min-w-0 flex-1">
        {!selected && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-500">
            Import a Cabinet Vision file to see the design here.
          </div>
        )}
        {selected && scene.error && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-red-600">
            {scene.error.message}
          </div>
        )}
        {selected && !scene.error && !editorReady && (
          <div className="flex h-full items-center justify-center p-6 text-sm text-neutral-500">
            Loading…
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
