import { useEffect, useState } from 'react';
import { API_PREFIX, healthResponseSchema } from '@dreamstudio/shared';

type Status = 'checking' | 'connected' | 'offline';

/** Calls `GET /api/health` and shows whether the server is reachable. */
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

  const color = {
    checking: 'bg-neutral-400',
    connected: 'bg-green-500',
    offline: 'bg-red-500',
  }[status];

  return (
    <div className="flex items-center gap-2 text-xs text-neutral-600">
      <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
      {label}
    </div>
  );
}
