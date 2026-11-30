import type { LibraryModel } from '@dreamstudio/shared';
import { furnitureThumbnailUrl } from '../../api/furniture';

/** Preview image of a library model (grey box with its initial when there is none). */
export function ModelThumbnail({ model, size }: { model: LibraryModel; size: string }) {
  const url = furnitureThumbnailUrl(model);
  return (
    <div
      className={`${size} flex items-center justify-center overflow-hidden rounded-md bg-neutral-100 text-lg font-medium text-neutral-400`}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" className="h-full w-full object-contain" />
      ) : (
        model.name.slice(0, 1).toUpperCase()
      )}
    </div>
  );
}

/** "1807 × 709 × 818 mm" (width × height × depth). */
export const formatModelSize = (model: LibraryModel): string =>
  model.sizeMm ? `${model.sizeMm[0]} × ${model.sizeMm[1]} × ${model.sizeMm[2]} mm` : 'Size unknown';
