import type { ImportReport } from '@dreamstudio/shared';

/** Key numbers from the import report. */
export function ImportSummary({ report }: { report: ImportReport }) {
  // x = width, z = depth, y = height (Y-up)
  const [width, height, depth] = report.boundsMetres.size;
  const rows: [string, string][] = [
    ['File', report.source.daeFile],
    ['Cabinet Vision', report.source.revision ?? 'unknown'],
    ['Room size', `${width.toFixed(2)} × ${depth.toFixed(2)} m, ${height.toFixed(2)} m high`],
    [
      'Parts',
      `${(report.parts.total - report.parts.hiddenByDefault).toLocaleString('en')} visible · ${report.parts.hiddenByDefault.toLocaleString('en')} hidden detail`,
    ],
    ['Triangles', report.triangles.toLocaleString('en')],
    ['Drill holes filled', report.holes.filled.toLocaleString('en')],
    [
      'Textures',
      report.textures.missing.length > 0
        ? `${report.textures.found} found, ${report.textures.missing.length} missing`
        : `${report.textures.found} found`,
    ],
    ['Import time', `${(report.durationMs / 1000).toFixed(1)} s`],
  ];

  return (
    <section>
      <h2 className="text-sm font-semibold text-neutral-900">Import report</h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="text-neutral-900">{value}</dd>
          </div>
        ))}
      </dl>
      {report.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
          {report.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
