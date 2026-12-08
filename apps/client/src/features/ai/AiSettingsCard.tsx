import { useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import {
  AI_FEATURE_LABELS,
  aiSettingsInputSchema,
  type AiStatus,
  type AiUsageSummary,
} from '@dreamstudio/shared';
import { useAiStatus, useAiUsage, useSaveAiSettings } from '../../api/ai';
import {
  Badge,
  Button,
  Card,
  cx,
  FormRow,
  SectionTitle,
  Spinner,
  TextInput,
} from '../../components/ui';
import { formatUsd } from './availability';

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** Company page: AI switch, monthly limit and this month's use. Admins edit; others see it. */
export function AiSettingsCard({ isAdmin }: { isAdmin: boolean }) {
  const { data: status, isPending, error } = useAiStatus();
  return (
    <Card className="space-y-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Sparkles size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-neutral-900">AI features</h2>
            <p className="text-sm text-neutral-500">
              Material matching, design assistant, 4K upscaling, and material / 3D model from a
              photo. Design data is sent to Anthropic (Claude) or fal.ai only when someone uses an
              AI feature.
            </p>
          </div>
        </div>
        {status && <StatusBadge status={status} />}
      </div>
      {isPending && <Spinner label="Loading…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {status && (
        <>
          {status.testMode && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              <strong>Test mode:</strong> AI requests go to {status.testMode}, not Claude. Use test
              designs only, not client projects.
            </p>
          )}
          <UsageBar status={status} />
          {isAdmin && <SetupNotes status={status} />}
          {isAdmin ? (
            <SettingsForm key={`${status.enabled}-${status.limitUsd}`} status={status} />
          ) : (
            <p className="text-xs text-neutral-500">Only admins can change these.</p>
          )}
          {isAdmin && <UsageDetails />}
        </>
      )}
    </Card>
  );
}

function StatusBadge({ status }: { status: AiStatus }) {
  if (!status.enabled) return <Badge>Off</Badge>;
  if (status.paused) return <Badge tone="amber">Paused — limit reached</Badge>;
  return <Badge tone="green">On</Badge>;
}

function UsageBar({ status }: { status: AiStatus }) {
  const share = status.limitUsd > 0 ? Math.min(1, status.usedUsd / status.limitUsd) : 1;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-neutral-900">
          {formatUsd(status.usedUsd)} of {formatUsd(status.limitUsd)} used this month
        </span>
        <span className="text-xs text-neutral-500">
          Starts again on {formatDay(status.resetsAt)}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100">
        <div
          className={cx('h-full rounded-full', status.paused ? 'bg-amber-500' : 'bg-accent')}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      {status.paused && status.enabled && (
        <p className="mt-2 text-xs text-amber-700">
          AI buttons are paused until next month. Raise the limit below to continue now.
        </p>
      )}
    </div>
  );
}

/** Which services still need their key on the server (names only, never values). */
function SetupNotes({ status }: { status: AiStatus }) {
  const missing = [
    !status.configured.claude && 'Claude (material matching, design assistant): ANTHROPIC_API_KEY',
    !status.configured.images && 'fal.ai (upscaling, material / 3D model from a photo): FAL_KEY',
  ].filter((item): item is string => Boolean(item));
  if (missing.length === 0) return null;
  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
      <p className="font-medium text-neutral-800">Not set up on the server yet</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        {missing.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-1">
        The developer adds these keys in the server settings (Railway variables).
      </p>
    </div>
  );
}

function SettingsForm({ status }: { status: AiStatus }) {
  const save = useSaveAiSettings();
  const [enabled, setEnabled] = useState(status.enabled);
  const [limit, setLimit] = useState(String(status.limitUsd));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = aiSettingsInputSchema.safeParse({
      enabled,
      monthlyLimitUsd: limit.trim() === '' ? Number.NaN : Number(limit),
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setError(null);
    save.mutate(parsed.data, {
      onSuccess: () => setSaved(true),
      onError: (err) => setError(err.message),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4 border-t border-neutral-200 pt-4">
      <label className="flex items-center gap-2 text-sm text-neutral-800">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            setSaved(false);
            setEnabled(e.target.checked);
          }}
        />
        Turn on AI features for the whole company
      </label>
      <div className="max-w-xs">
        <FormRow
          label="Monthly limit (US dollars)"
          hint="When this month's AI use reaches it, AI buttons pause until the 1st of next month."
        >
          <TextInput
            type="number"
            min={0}
            step={1}
            inputMode="decimal"
            value={limit}
            onChange={(e) => {
              setSaved(false);
              setLimit(e.target.value);
            }}
          />
        </FormRow>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" loading={save.isPending}>
          Save
        </Button>
        {saved && <span className="text-xs text-neutral-600">Saved.</span>}
      </div>
    </form>
  );
}

function UsageDetails() {
  const { data: usage, error } = useAiUsage(undefined);
  if (error) return <p className="text-xs text-red-600">{error.message}</p>;
  if (!usage) return null;
  return (
    <div className="space-y-3 border-t border-neutral-200 pt-4">
      <SectionTitle>This month's use</SectionTitle>
      {usage.calls === 0 ? (
        <p className="text-sm text-neutral-500">No AI used yet this month.</p>
      ) : (
        <UsageTables usage={usage} />
      )}
    </div>
  );
}

function UsageTables({ usage }: { usage: AiUsageSummary }) {
  return (
    <>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr>
            <th className="py-1 font-medium">Feature</th>
            <th className="py-1 text-right font-medium">Uses</th>
            <th className="py-1 text-right font-medium">Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {usage.byFeature.map((row) => (
            <tr key={row.feature}>
              <td className="py-1.5 text-neutral-800">{AI_FEATURE_LABELS[row.feature]}</td>
              <td className="py-1.5 text-right text-neutral-600 tabular-nums">{row.calls}</td>
              <td className="py-1.5 text-right text-neutral-800 tabular-nums">
                {formatUsd(row.costUsd)}
              </td>
            </tr>
          ))}
          <tr className="font-medium">
            <td className="py-1.5 text-neutral-900">Total</td>
            <td className="py-1.5 text-right tabular-nums">{usage.calls}</td>
            <td className="py-1.5 text-right tabular-nums">{formatUsd(usage.totalUsd)}</td>
          </tr>
        </tbody>
      </table>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-medium text-neutral-600">
          Latest uses ({usage.recent.length})
        </summary>
        <ul className="mt-2 divide-y divide-neutral-100">
          {usage.recent.map((call) => (
            <li
              key={call.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5 text-xs"
            >
              <span className="w-36 text-neutral-500 tabular-nums">
                {new Date(call.createdAt).toLocaleString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span className="min-w-0 flex-1 text-neutral-800">
                {AI_FEATURE_LABELS[call.feature]}
                {call.userName && <span className="text-neutral-500"> · {call.userName}</span>}
              </span>
              {call.status !== 'OK' && (
                <Badge tone={call.status === 'REFUSED' ? 'amber' : 'red'}>
                  {call.status === 'REFUSED' ? 'Declined' : 'Failed'}
                </Badge>
              )}
              <span className="text-neutral-800 tabular-nums">{formatUsd(call.costUsd)}</span>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
