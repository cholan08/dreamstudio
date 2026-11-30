/**
 * Command-line converter, for testing the importer without the app.
 *
 *   node packages/importer/dist/cli.js <file.zip | file.vok | file.dae> [output-folder] [--include-hidden]
 *
 * Writes `<name>.glb` and `<name>.report.json` (next to the input file by default).
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { convertCabinetVisionArchive, convertCabinetVisionDae, ImportError } from './index.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const includeHiddenParts = args.includes('--include-hidden');
  const [input, outputDir] = args.filter((arg) => !arg.startsWith('--'));
  if (!input) {
    console.log(
      'Usage: node packages/importer/dist/cli.js <file.zip|file.vok|file.dae> [output-folder] [--include-hidden]',
    );
    process.exitCode = 1;
    return;
  }

  const inputPath = path.resolve(input);
  const result =
    path.extname(inputPath).toLowerCase() === '.dae'
      ? await convertCabinetVisionDae(
          {
            daeName: path.basename(inputPath),
            daeText: await readFile(inputPath, 'utf8'),
            readFile: (relative) => {
              const file = path.resolve(path.dirname(inputPath), relative);
              return existsSync(file) ? readFileSync(file) : null;
            },
          },
          { includeHiddenParts },
        )
      : await convertCabinetVisionArchive(await readFile(inputPath), { includeHiddenParts });

  const outDir = path.resolve(outputDir ?? path.dirname(inputPath));
  await mkdir(outDir, { recursive: true });
  const base = path.basename(inputPath, path.extname(inputPath));
  const glbPath = path.join(outDir, `${base}.glb`);
  const reportPath = path.join(outDir, `${base}.report.json`);
  await writeFile(glbPath, result.glb);
  await writeFile(reportPath, JSON.stringify(result.report, null, 2));

  const { report } = result;
  const [w, h, d] = report.boundsMetres.size;
  console.log(`Converted ${report.source.daeFile} in ${report.durationMs} ms`);
  console.log(
    `  parts: ${report.parts.included} written / ${report.parts.total} total (${report.parts.hiddenByDefault} hidden by default)`,
  );
  console.log(
    `  triangles: ${report.triangles.toLocaleString('en')}  ·  size: ${w} × ${h} × ${d} m`,
  );
  console.log(
    `  holes: ${report.holes.filled} filled, ${report.holes.kept} kept  ·  textures: ${report.textures.found} found, ${report.textures.missing.length} missing`,
  );
  for (const warning of report.warnings) console.log(`  warning: ${warning}`);
  console.log(`  → ${glbPath} (${(result.glb.length / 1024 / 1024).toFixed(1)} MB)`);
  console.log(`  → ${reportPath}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof ImportError ? `Import failed: ${error.message}` : error);
  process.exitCode = 1;
});
