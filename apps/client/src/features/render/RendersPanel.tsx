import type { RenderRecord } from '@dreamstudio/shared';
import { renderFileUrl, renderThumbnailUrl, useDeleteRender, useRenders } from '../../api/renders';

/** Short label: the view of an image, or the length of a video. */
function label(render: RenderRecord): string {
  const settings = render.settings;
  if ('kind' in settings) return `Video ${Math.round(settings.durationSeconds)} s`;
  return settings.viewName ?? 'View';
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** The project's photoreal images and videos (all versions): open, download, delete. */
export function RendersPanel({ projectId, showEmpty }: { projectId: string; showEmpty?: boolean }) {
  const { data: renders, error } = useRenders(projectId);
  const remove = useDeleteRender(projectId);

  if (error) return <p className="text-xs text-red-600">{error.message}</p>;
  if (!renders) return null;
  if (renders.length === 0) {
    return showEmpty ? (
      <p className="text-xs text-neutral-500">
        No images or videos yet. Use <strong>Photoreal image</strong> or <strong>Video</strong> in
        the toolbar — results are kept here.
      </p>
    ) : null;
  }

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        Images and videos ({renders.length})
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {renders.map((render) => (
          <div key={render.id} className="group relative">
            <a
              href={renderFileUrl(render.id)}
              target="_blank"
              rel="noreferrer"
              title={`Open full size (${render.width} × ${render.height})`}
            >
              <img
                src={renderThumbnailUrl(render.id)}
                alt=""
                loading="lazy"
                className="aspect-video w-full rounded-md bg-neutral-100 object-cover"
              />
              {render.type === 'VIDEO' && (
                <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] text-on-dark">
                  ▶ video
                </span>
              )}
            </a>
            <p className="mt-0.5 truncate text-[11px] text-neutral-500">
              v{render.version} · {label(render)} · {dateFormat.format(new Date(render.createdAt))}
            </p>
            <div className="absolute right-1 top-1 hidden gap-1 group-hover:flex">
              <a
                href={renderFileUrl(render.id, true)}
                title="Download"
                className="rounded bg-white/90 px-1.5 text-xs text-neutral-800 shadow-sm hover:bg-white"
              >
                ↓
              </a>
              <button
                type="button"
                title="Delete"
                disabled={remove.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      render.type === 'VIDEO' ? 'Delete this video?' : 'Delete this image?',
                    )
                  )
                    remove.mutate(render.id);
                }}
                className="rounded bg-white/90 px-1.5 text-xs text-red-700 shadow-sm hover:bg-white"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
