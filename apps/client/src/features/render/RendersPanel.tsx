import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  isOpenAiJob,
  upscaleCostUsd,
  upscaleTarget,
  type AiJob,
  type RenderRecord,
} from '@dreamstudio/shared';
import { useAiJobs, useAiStatus, useStartUpscale } from '../../api/ai';
import {
  renderFileUrl,
  renderThumbnailUrl,
  rendersKey,
  useDeleteRender,
  useRenders,
} from '../../api/renders';
import { aiAvailability, formatUsd } from '../ai/availability';

/** Short label: the view of an image, or the length of a video. */
function label(render: RenderRecord): string {
  const settings = render.settings;
  if ('kind' in settings) return `Video ${Math.round(settings.durationSeconds)} s`;
  return settings.viewName ?? 'View';
}

const isUpscaled = (render: RenderRecord) =>
  !('kind' in render.settings) && Boolean(render.settings.upscaledFrom);

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** The newest upscale job of each image. */
function latestJobs(jobs: AiJob[] | undefined): Map<string, AiJob> {
  const byRender = new Map<string, AiJob>();
  for (const job of jobs ?? []) {
    if (job.sourceId && !byRender.has(job.sourceId)) byRender.set(job.sourceId, job);
  }
  return byRender;
}

/** The project's photoreal images and videos (all versions): open, download, 4K copy, delete. */
export function RendersPanel({ projectId, showEmpty }: { projectId: string; showEmpty?: boolean }) {
  const { data: renders, error } = useRenders(projectId);
  const remove = useDeleteRender(projectId);
  const queryClient = useQueryClient();
  const aiStatus = useAiStatus();
  const ai = aiAvailability(aiStatus.data, 'images');
  const jobs = useAiJobs('UPSCALE', ai.visible);
  const upscale = useStartUpscale();
  const jobOf = latestJobs(jobs.data);

  // A finished 4K copy is a new image: reload the list once per finished job.
  const seenDone = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!jobs.data) return;
    const done = jobs.data.filter((job) => job.status === 'DONE').map((job) => job.id);
    if (seenDone.current && done.some((id) => !seenDone.current!.has(id))) {
      void queryClient.invalidateQueries({ queryKey: rendersKey(projectId) });
    }
    seenDone.current = new Set(done);
  }, [jobs.data, projectId, queryClient]);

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

  const startUpscale = (render: RenderRecord) => {
    const target = upscaleTarget(render.width, render.height);
    if (!target) return;
    const cost = formatUsd(upscaleCostUsd(target.width, target.height));
    if (
      window.confirm(
        `Make a ${target.width} × ${target.height} (4K) copy of this image with AI?\n\n` +
          `It costs about ${cost} and takes a minute or two. The design stays exactly as rendered — ` +
          'the image is only sharpened to the larger size. The original is kept.',
      )
    ) {
      upscale.mutate(
        { renderId: render.id },
        {
          onError: (failure) => window.alert(failure.message),
        },
      );
    }
  };

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        Images and videos ({renders.length})
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {renders.map((render) => {
          const job = jobOf.get(render.id);
          const working = job ? isOpenAiJob(job) : false;
          const canUpscale =
            ai.visible && render.type === 'IMAGE' && upscaleTarget(render.width, render.height);
          return (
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
                {isUpscaled(render) && (
                  <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] text-on-dark">
                    4K · AI
                  </span>
                )}
                {working && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/50 text-[11px] font-medium text-on-dark">
                    Upscaling to 4K…
                  </span>
                )}
              </a>
              <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                v{render.version} · {label(render)} ·{' '}
                {dateFormat.format(new Date(render.createdAt))}
              </p>
              {job?.status === 'FAILED' && job.error && (
                <p className="text-[11px] text-red-600">{job.error}</p>
              )}
              <div className="absolute right-1 top-1 hidden gap-1 group-hover:flex">
                {canUpscale && !working && (
                  <button
                    type="button"
                    disabled={Boolean(ai.disabledReason) || upscale.isPending}
                    title={ai.disabledReason ?? 'Make a 4K copy with AI'}
                    onClick={() => startUpscale(render)}
                    className="rounded bg-white/90 px-1.5 text-xs font-medium text-neutral-800 shadow-sm hover:bg-white disabled:opacity-50"
                  >
                    4K
                  </button>
                )}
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
          );
        })}
      </div>
    </section>
  );
}
