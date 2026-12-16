import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { isOpenAiJob, upscaleCostUsd, upscaleTarget, type RenderRecord } from '@dreamstudio/shared';
import { useAiJobs, useAiStatus, useStartUpscale } from '../../api/ai';
import { renderFileUrl, rendersKey } from '../../api/renders';
import { Button, Spinner } from '../../components/ui';
import { aiAvailability, formatUsd } from '../ai/availability';

/**
 * Next to a finished HD / 2K image: make a 4K copy with AI (non-generative upscaling — the design
 * stays as rendered). The same job as the Media panel's 4K button; the original stays.
 */
export function UpscaleOffer({
  projectId,
  render,
  cleanCopy,
}: {
  projectId: string;
  render: RenderRecord;
  /** The image without the logo + the logo layer (Photoreal window): a sharper 4K copy. */
  cleanCopy?: () => Promise<{ source: Blob; overlay: Blob | null }>;
}) {
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const aiStatus = useAiStatus();
  const ai = aiAvailability(aiStatus.data, 'images');
  const jobs = useAiJobs('UPSCALE', ai.visible);
  const upscale = useStartUpscale();
  const queryClient = useQueryClient();
  const target = upscaleTarget(render.width, render.height);
  // Newest first: the latest job for this image.
  const job = jobs.data?.find((candidate) => candidate.sourceId === render.id);
  const done = job?.status === 'DONE' && job.resultId ? job.resultId : null;

  // The 4K copy is a new image in the project's Media list.
  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: rendersKey(projectId) });
  }, [done, projectId, queryClient]);

  if (!ai.visible || !target) return null;

  if (done) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={renderFileUrl(done, true)}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110"
        >
          Download 4K
        </a>
        <a
          href={renderFileUrl(done)}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-medium text-neutral-600 underline"
        >
          Open 4K
        </a>
      </div>
    );
  }

  const start = async () => {
    setPrepareError(null);
    let clean: { source: Blob; overlay: Blob | null } | undefined;
    if (cleanCopy) {
      setPreparing(true);
      try {
        clean = await cleanCopy();
      } catch {
        setPrepareError('Could not prepare the image. Please try again.');
        return;
      } finally {
        setPreparing(false);
      }
    }
    upscale.mutate({ renderId: render.id, clean });
  };

  if (preparing || upscale.isPending || (job && isOpenAiJob(job))) {
    return <Spinner label="Making the 4K image with AI… usually a minute or two" />;
  }

  const failed =
    prepareError ?? upscale.error?.message ?? (job?.status === 'FAILED' ? job.error : null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        icon={Sparkles}
        disabled={Boolean(ai.disabledReason)}
        title={
          ai.disabledReason ??
          `Make a ${target.width} × ${target.height} copy with AI. The design stays exactly as rendered; the image is only enlarged and sharpened.`
        }
        onClick={() => void start()}
      >
        {failed ? 'Try 4K again' : 'Make 4K with AI'} · about{' '}
        {formatUsd(upscaleCostUsd(target.width, target.height))}
      </Button>
      {failed && <span className="text-xs text-red-600">{failed}</span>}
    </div>
  );
}
