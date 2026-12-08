import { useMemo, useState } from 'react';
import { ArrowRight, Check, Sparkles, X } from 'lucide-react';
import type { AiMatchConfidence, LibraryMaterial } from '@dreamstudio/shared';
import { useAiStatus, useMaterialSuggestions, useRunMaterialMatch } from '../../api/ai';
import { materialMapUrl, useSaveAlias } from '../../api/materials';
import { Badge, Button, Select, Spinner } from '../../components/ui';
import { useEditorStore } from '../editor/editorStore';
import { Swatch } from '../editor/Swatch';
import { aiAvailability } from './availability';
import { openHighRows, suggestionRows, type SuggestionRow } from './materialMatch';

const CONFIDENCE: Record<
  AiMatchConfidence,
  { label: string; tone: 'green' | 'amber' | 'neutral' }
> = {
  high: { label: 'Same decor', tone: 'green' },
  medium: { label: 'Similar', tone: 'amber' },
  low: { label: 'Rough match', tone: 'neutral' },
};

const librarySwatch = (material: LibraryMaterial) => (
  <Swatch
    color={material.color}
    image={material.maps.color ? materialMapUrl(material, 'color') : null}
    size="h-9 w-9"
  />
);

/**
 * "Match materials with AI": Claude suggests a library material for each material of this
 * design. Nothing changes until the designer accepts; an accepted choice is remembered for
 * every project (the same as "Always use … for …" in the part panel).
 */
export function AiMaterialMatchDialog({ onClose }: { onClose: () => void }) {
  const importId = useEditorStore((state) => state.importId);
  const model = useEditorStore((state) => state.model);
  const library = useEditorStore((state) => state.library);
  const aliasRecords = useEditorStore((state) => state.aliasRecords);
  const { data: status } = useAiStatus();
  const availability = aiAvailability(status, 'claude');
  const suggestions = useMaterialSuggestions(importId);
  const run = useRunMaterialMatch(importId);
  const [all, setAll] = useState(false);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  const result = suggestions.data ?? null;
  const rows = useMemo(
    () =>
      result
        ? suggestionRows(result.items, model?.sourceMaterials ?? [], aliasRecords, library).filter(
            (row) => !skipped.has(row.sourceName),
          )
        : [],
    [result, model, aliasRecords, library, skipped],
  );
  const choices = useMemo(
    () =>
      Object.values(library)
        .filter((material) => !material.archived)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [library],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      // Keys typed here must not reach the editor's shortcuts (1–7 switch tools, Delete…).
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        className="flex max-h-full w-full max-w-3xl flex-col rounded-2xl border border-neutral-200 bg-white shadow-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <Sparkles size={16} className="text-accent" /> Match materials with AI
            </h2>
            <p className="mt-1 text-xs text-neutral-500">
              Claude looks at each material of this design (its name and picture) and suggests one
              from your library. Nothing changes until you accept. An accepted choice is remembered:
              it shows in every project that uses this material.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-5 py-3">
          <Button
            variant="primary"
            size="sm"
            icon={Sparkles}
            loading={run.isPending}
            disabled={Boolean(availability.disabledReason) || !importId}
            onClick={() => run.mutate({ all })}
          >
            {result ? 'Check again' : 'Find matches'}
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-neutral-600">
            <input
              type="checkbox"
              checked={all}
              onChange={(event) => setAll(event.target.checked)}
            />
            Also check materials that already have a match
          </label>
          <span className="text-xs text-neutral-500">Uses AI: a few cents per design.</span>
          {status?.testMode && (
            <p className="w-full text-xs text-amber-700">
              <strong>Test mode:</strong> answers come from {status.testMode}. Use test designs
              only, not client projects.
            </p>
          )}
          {availability.disabledReason && (
            <p className="w-full text-xs text-amber-700">{availability.disabledReason}</p>
          )}
          {run.error && <p className="w-full text-xs text-red-600">{run.error.message}</p>}
        </div>

        <div className="min-h-40 flex-1 overflow-y-auto p-5">
          {run.isPending ? (
            <Spinner label="Claude is looking at the materials… this can take up to a minute." />
          ) : suggestions.isPending ? (
            <Spinner label="Loading…" />
          ) : suggestions.error ? (
            <p className="text-sm text-red-600">{suggestions.error.message}</p>
          ) : !result ? (
            <p className="text-sm text-neutral-500">
              No suggestions yet. Click <strong>Find matches</strong>.
            </p>
          ) : (
            <SuggestionList
              rows={rows}
              choices={choices}
              stale={result.stale}
              skippedCount={result.skipped}
              createdAt={result.createdAt}
              onSkip={(name) => setSkipped((current) => new Set(current).add(name))}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function SuggestionList({
  rows,
  choices,
  stale,
  skippedCount,
  createdAt,
  onSkip,
}: {
  rows: SuggestionRow[];
  choices: LibraryMaterial[];
  stale: boolean;
  skippedCount: number;
  createdAt: string;
  onSkip: (sourceName: string) => void;
}) {
  const saveAlias = useSaveAlias();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const high = openHighRows(rows);

  const acceptAllHigh = async () => {
    setBusy(true);
    setError(null);
    try {
      for (const row of high) {
        await saveAlias.mutateAsync({ sourceName: row.sourceName, materialId: row.suggested!.id });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
        <span>
          Checked {new Date(createdAt).toLocaleString()}
          {skippedCount > 0 &&
            ` · ${skippedCount} material${skippedCount === 1 ? '' : 's'} already had a match`}
        </span>
        {high.length > 0 && (
          <Button size="sm" icon={Check} loading={busy} onClick={() => void acceptAllHigh()}>
            Accept all "Same decor" ({high.length})
          </Button>
        )}
      </div>
      {stale && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          The library changed since this check. Click <strong>Check again</strong> to include new
          materials.
        </p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">
          Every material of this design already shows a library material.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200">
          {rows.map((row) => (
            <SuggestionItem
              key={row.sourceName}
              row={row}
              choices={choices}
              onSkip={() => onSkip(row.sourceName)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SuggestionItem({
  row,
  choices,
  onSkip,
}: {
  row: SuggestionRow;
  choices: LibraryMaterial[];
  onSkip: () => void;
}) {
  const saveAlias = useSaveAlias();
  const [choiceId, setChoiceId] = useState(row.suggested?.id ?? row.remembered?.id ?? '');
  const choice = choices.find((material) => material.id === choiceId) ?? null;
  const isRemembered = Boolean(choice && row.remembered?.id === choice.id);
  const confidence = CONFIDENCE[row.confidence];

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] items-start gap-3 py-3">
      <div className="flex min-w-0 items-center gap-2">
        {row.design ? (
          <Swatch color={row.design.color} image={row.design.previewUrl} size="h-9 w-9" />
        ) : (
          <span className="h-9 w-9 shrink-0 rounded-md border border-dashed border-neutral-300" />
        )}
        <span className="min-w-0 text-xs break-words text-neutral-800">{row.sourceName}</span>
      </div>
      <ArrowRight size={14} className="mt-3 text-neutral-400" />
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2">
          {choice ? (
            librarySwatch(choice)
          ) : (
            <span className="h-9 w-9 shrink-0 rounded-md border border-dashed border-neutral-300" />
          )}
          <Select
            value={choiceId}
            onChange={(event) => setChoiceId(event.target.value)}
            className="h-8 min-w-0 flex-1 text-xs"
            aria-label={`Library material for ${row.sourceName}`}
          >
            <option value="">Choose a material…</option>
            {choices.map((material) => (
              <option key={material.id} value={material.id}>
                {material.name}
                {material.code ? ` · ${material.code}` : ''}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-xs text-neutral-500">
          {row.suggested && <Badge tone={confidence.tone}>{confidence.label}</Badge>} {row.reason}
        </p>
        <div className="flex items-center gap-2">
          {isRemembered ? (
            <Badge tone="green">
              <Check size={11} /> Remembered
            </Badge>
          ) : (
            <Button
              size="sm"
              variant="primary"
              icon={Check}
              disabled={!choice}
              loading={saveAlias.isPending}
              onClick={() =>
                choice && saveAlias.mutate({ sourceName: row.sourceName, materialId: choice.id })
              }
            >
              Accept
            </Button>
          )}
          {!isRemembered && (
            <Button size="sm" variant="ghost" onClick={onSkip}>
              Skip
            </Button>
          )}
          {saveAlias.error && (
            <span className="text-xs text-red-600">{saveAlias.error.message}</span>
          )}
        </div>
      </div>
    </li>
  );
}
