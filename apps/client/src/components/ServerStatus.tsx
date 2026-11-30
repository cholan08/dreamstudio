import { useEffect, useState } from 'react';
import { API_PREFIX, healthResponseSchema } from '@dreamstudio/shared';
import { cx } from './ui';

type Status = 'checking' | 'connected' | 'offline';

/** Calls `GET /api/health` and shows whether the server is reachable (a small dot). */
export function ServerStatus() {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    fetch(`/${API_PREFIX}/health`)
      .then((res) => res.json())
      .then((data) => {
        healthResponseSchema.parse(data); // same schema the server uses
        setStatus('connected');
      })
      .catch(() => setStatus('offline'));
  }, []);

  const label = {
    checking: 'Checking server…',
    connected: 'Server connected',
    offline: 'Server not reachable',
  }[status];

  return (
    <div className="flex items-center gap-2 text-xs text-neutral-500" title={label}>
      <span
        className={cx(
          'h-2 w-2 rounded-full',
          status === 'connected' && 'bg-emerald-500',
          status === 'offline' && 'bg-red-500',
          status === 'checking' && 'animate-pulse bg-neutral-400',
        )}
      />
      <span className={cx('hidden xl:inline', status === 'offline' && 'inline text-red-600')}>
        {label}
      </span>
    </div>
  );
}
