import type { ImportReport } from '@dreamstudio/shared';
import { categoryLabel, type CategoryVisibility } from './categories';

interface CategoryPanelProps {
  categories: ImportReport['categories'];
  visibility: CategoryVisibility;
  onChange: (visibility: CategoryVisibility) => void;
  onReset: () => void;
}

/** Show / hide parts by Cabinet Vision category. */
export function CategoryPanel({ categories, visibility, onChange, onReset }: CategoryPanelProps) {
  const visible = categories.filter((c) => !c.hiddenByDefault);
  const detail = categories.filter((c) => c.hiddenByDefault);

  const row = (category: ImportReport['categories'][number]) => (
    <label key={category.code} className="flex cursor-pointer items-center gap-2 py-0.5 text-xs">
      <input
        type="checkbox"
        checked={visibility[category.code] ?? false}
        onChange={(event) => onChange({ ...visibility, [category.code]: event.target.checked })}
      />
      <span className="text-neutral-900">{categoryLabel(category.code)}</span>
      {categoryLabel(category.code) !== category.code && (
        <span className="text-neutral-400">{category.code}</span>
      )}
      <span className="ml-auto text-neutral-400">{category.parts}</span>
    </label>
  );

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">Parts</h2>
        <button
          type="button"
          onClick={onReset}
          className="text-xs text-neutral-500 hover:text-neutral-900"
        >
          Reset
        </button>
      </div>
      <div className="mt-2">{visible.map(row)}</div>
      {detail.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-medium text-neutral-500">
            Manufacturing detail (hidden by default)
          </h3>
          <div className="mt-1">{detail.map(row)}</div>
        </>
      )}
    </section>
  );
}
