import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { AlertTriangle, Box, ChevronsLeft, Loader2, X } from 'lucide-react';
import type { CameraView, ImportSummary as ImportSummaryData } from '@dreamstudio/shared';
import { useFurniture } from '../../api/furniture';
import { useAliases, useMaterials } from '../../api/materials';
import { importModelUrl, useProject } from '../../api/projects';
import { useScene } from '../../api/scenes';
import { useCurrentUser } from '../../components/AppLayout';
import { cx } from '../../components/ui';
import { dropAt, isItemDrag, readDragPayload } from '../editor/dragPayload';
import { EditorCanvas } from '../editor/EditorCanvas';
import { itemExists, useEditorStore, type CameraMode, type ToolId } from '../editor/editorStore';
import { isPartVisible } from '../editor/selectionGroups';
import { useEditorShortcuts } from '../editor/useEditorShortcuts';
import { useSceneAutosave } from '../editor/useSceneAutosave';
import { CameraDock } from '../editor/workspace/CameraDock';
import { AssistantDrawer } from '../editor/workspace/AssistantDrawer';
import { CeilingDrawer } from '../editor/workspace/CeilingDrawer';
import { EditorTopBar } from '../editor/workspace/EditorTopBar';
import { FurnitureDrawer } from '../editor/workspace/FurnitureDrawer';
import { Inspector } from '../editor/workspace/Inspector';
import { LightingDrawer } from '../editor/workspace/LightingDrawer';
import { MaterialsDrawer } from '../editor/workspace/MaterialsDrawer';
import { PresentBar } from '../editor/workspace/PresentBar';
import { SelectDrawer } from '../editor/workspace/SelectDrawer';
import { ShortcutsDialog } from '../editor/workspace/ShortcutsDialog';
import { ToolRail } from '../editor/workspace/ToolRail';
import { toolInfo } from '../editor/workspace/tools';
import { ViewsDrawer } from '../editor/workspace/ViewsDrawer';
import { WindowsDrawer } from '../editor/workspace/WindowsDrawer';
import { ImportList } from '../import/ImportList';
import { ImportPanel } from '../import/ImportPanel';
import { ImportSummary } from '../import/ImportSummary';
import { SyncPanel } from '../import/SyncPanel';
import { RendersPanel } from '../render/RendersPanel';
import { defaultVisibility, type CategoryVisibility } from '../viewer/categories';

// Loaded when first opened: the photoreal renderer (WebGPU, path tracer) is large.
const VideoDialog = lazy(() =>
  import('../video/VideoDialog').then((module) => ({ default: module.VideoDialog })),
);
const RenderDialog = lazy(() =>
  import('../render/RenderDialog').then((module) => ({ default: module.RenderDialog })),
);

const Loading = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 text-sm text-on-dark">
    Loading…
  </div>
);

/** One project: the 3D workspace — tools on the left, the room in the middle, settings on the right. */
export function ProjectPage() {
  const { projectId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: project, isPending, error } = useProject(projectId);
  const me = useCurrentUser();
  const [renderOpen, setRenderOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notice, setNotice] = useState<{ version: number; warnings: string[] } | null>(null);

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

  // Load the saved work of the selected version into the editor.
  const scene = useScene(selected?.id ?? null);
  const editorImportId = useEditorStore((state) => state.importId);
  const loadScene = useEditorStore((state) => state.load);
  const tool = useEditorStore((state) => state.tool);
  const drawerOpen = useEditorStore((state) => state.drawerOpen);
  const setDrawerOpen = useEditorStore((state) => state.setDrawerOpen);
  const openTool = useEditorStore((state) => state.openTool);
  const presenting = useEditorStore((state) => state.presenting);
  const setPresenting = useEditorStore((state) => state.setPresenting);
  const setMode = useEditorStore((state) => state.setMode);
  const inspectorOpen = useEditorStore(
    (state) => state.selected.length > 0 || itemExists(state, state.selectedItem),
  );
  useEffect(() => {
    if (selected && scene.data?.importId === selected.id && editorImportId !== selected.id) {
      loadScene(selected.id, scene.data.data);
    }
  }, [selected, scene.data, editorImportId, loadScene]);
  const editorReady = Boolean(selected) && editorImportId === selected?.id;

  // Company libraries and remembered choices.
  const materials = useMaterials();
  const furniture = useFurniture();
  const aliases = useAliases();
  const setFurnitureLibrary = useEditorStore((state) => state.setFurnitureLibrary);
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
  const visibleKeys = useCallback(() => {
    const model = useEditorStore.getState().model;
    return model
      ? Object.values(model.parts)
          .filter((part) => isPartVisible(part, visibility))
          .map((part) => part.key)
      : [];
  }, [visibility]);
  useEditorShortcuts({ visibleKeys, onShowShortcuts: () => setShortcutsOpen(true) });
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

  /** Straight down onto the room (Orbit). */
  const topView = () => {
    const model = useEditorStore.getState().model;
    if (!model) return;
    const center: [number, number, number] = [
      (model.roomMin[0] + model.roomMax[0]) / 2,
      model.floorY,
      (model.roomMin[2] + model.roomMax[2]) / 2,
    ];
    const span = Math.max(model.roomMax[0] - model.roomMin[0], model.roomMax[2] - model.roomMin[2]);
    goToView({
      id: 'top',
      name: 'Top',
      mode: 'orbit',
      position: [center[0], model.roomMax[1] + span * 1.2, center[2] + 0.01],
      target: center,
      fovDeg: 50,
    });
  };

  const selectImport = (id: string) => setSearchParams({ import: id }, { replace: true });
  const onImported = (result: ImportSummaryData) => {
    selectImport(result.id);
    const warnings = result.report?.warnings ?? [];
    setNotice(
      warnings.length > 0 || result.status === 'FAILED'
        ? { version: result.version, warnings: result.error ? [result.error] : warnings }
        : null,
    );
  };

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

  const importPanel = (
    <ImportPanel
      projectId={project.id}
      hasImports={project.imports.length > 0}
      onImported={onImported}
    />
  );

  const drawers: Record<ToolId, ReactNode> = {
    select: (
      <SelectDrawer
        report={selected?.report ?? null}
        visibility={visibility}
        onVisibilityChange={setVisibility}
        onVisibilityReset={() =>
          selected?.report && setVisibility(defaultVisibility(selected.report))
        }
      />
    ),
    materials: <MaterialsDrawer />,
    furniture: <FurnitureDrawer />,
    ceiling: <CeilingDrawer />,
    windows: <WindowsDrawer />,
    lighting: <LightingDrawer />,
    assistant: <AssistantDrawer visibility={visibility} />,
    views: <ViewsDrawer onGoToView={goToView} />,
    media: <RendersPanel projectId={project.id} showEmpty />,
    project: (
      <>
        {importPanel}
        <ImportList
          imports={project.imports}
          selectedId={selected?.id ?? null}
          onSelect={selectImport}
        />
        {selected?.report && (
          <>
            <SyncPanel projectId={project.id} imports={project.imports} selected={selected} />
            <ImportSummary report={selected.report} />
          </>
        )}
      </>
    ),
  };
  const info = toolInfo(tool);
  // Without a design only the project tools make sense.
  const drawerTool: ToolId = editorReady || tool === 'media' ? tool : 'project';
  const drawerInfo = toolInfo(drawerTool);

  return (
    <div className="flex h-full flex-col">
      {!presenting && (
        <EditorTopBar
          projectName={project.name}
          customerName={project.customerName}
          imports={project.imports}
          selectedId={selected?.id ?? null}
          onSelectImport={selectImport}
          onImportNew={() => openTool('project')}
          saveStatus={saveStatus}
          onRetrySave={retrySave}
          ready={editorReady}
          onPresent={() => setPresenting(true)}
          onVideo={() => setVideoOpen(true)}
          onRender={() => setRenderOpen(true)}
        />
      )}
      <div className="flex min-h-0 flex-1">
        {!presenting && <ToolRail onShowShortcuts={() => setShortcutsOpen(true)} />}
        {!presenting && drawerOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-r border-neutral-200 bg-white">
            <div className="flex items-start justify-between gap-2 border-b border-neutral-200 px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-neutral-900">{drawerInfo.label}</h2>
                <p className="text-xs text-neutral-500">{drawerInfo.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                title="Fold the panel away (click the tool again to open it)"
                className="rounded-lg p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-900"
              >
                <ChevronsLeft size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
              {drawers[drawerTool]}
            </div>
          </aside>
        )}

        <main
          className="@container relative min-w-0 flex-1 bg-canvas"
          onDragOver={(event) => {
            if (!isItemDrag(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(event) => {
            const payload = readDragPayload(event);
            if (!payload) return;
            event.preventDefault();
            dropAt(payload, event.clientX, event.clientY);
          }}
        >
          {!selected && (
            <div className="flex h-full flex-col items-center justify-center p-6">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-500">
                <Box size={30} strokeWidth={1.5} />
              </span>
              <p className="mt-4 text-base font-medium text-neutral-900">No design yet</p>
              <p className="mt-1 mb-5 max-w-sm text-center text-sm text-neutral-500">
                Bring in the Cabinet Vision export to see the room in 3D.
              </p>
              <div className="w-full max-w-sm">{importPanel}</div>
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
              {!presenting && <Inspector visibility={visibility} />}
              {!presenting && (
                <CameraDock
                  onModeChange={changeMode}
                  onResetView={() => setResetToken((token) => token + 1)}
                  onTopView={topView}
                  inspectorOpen={inspectorOpen}
                />
              )}
              {presenting && <PresentBar onGoToView={goToView} onModeChange={changeMode} />}
            </>
          )}
          {notice && !presenting && (
            <ImportNotice
              version={notice.version}
              warnings={notice.warnings}
              onDetails={() => openTool('project')}
              onClose={() => setNotice(null)}
            />
          )}
          {!presenting && !drawerOpen && editorReady && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="absolute top-3 left-3 z-10 rounded-xl border border-neutral-200 bg-white/90 px-3 py-1.5 text-xs font-medium text-neutral-700 shadow-pop backdrop-blur-md hover:text-neutral-900"
              title="Open the panel of the current tool"
            >
              {info.label} panel
            </button>
          )}
        </main>
      </div>

      {editorReady && videoOpen && selected && (
        <Suspense fallback={<Loading />}>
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
        <Suspense fallback={<Loading />}>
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
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}

/** Shown after an import with problems (e.g. missing texture pictures) — not hidden in a tab. */
function ImportNotice({
  version,
  warnings,
  onDetails,
  onClose,
}: {
  version: number;
  warnings: string[];
  onDetails: () => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute top-3 left-1/2 z-20 w-[min(36rem,calc(100%-2rem))] -translate-x-1/2 rounded-xl border border-amber-200 bg-amber-50 p-3 shadow-pop">
      <div className="flex items-start gap-2 text-xs text-amber-700">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">Version {version} imported — please check:</p>
          {warnings.slice(0, 3).map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          <button type="button" onClick={onDetails} className={cx('font-medium underline')}>
            Import report
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 hover:bg-amber-100"
          aria-label="Close"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
