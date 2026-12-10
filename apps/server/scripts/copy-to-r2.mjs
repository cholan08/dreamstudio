/**
 * Copies the stored files from the disk (`STORAGE_DIR`, else `.data`) to Cloudflare R2
 * (`R2_*` variables) — for the switch from the Railway Volume to R2.
 *
 * Run on Railway (the live files), from apps/server after `pnpm build`:
 *   node scripts/copy-to-r2.mjs          → counts what would be copied (nothing is uploaded)
 *   node scripts/copy-to-r2.mjs --yes    → copies
 * Safe to run again: files already in R2 with the same size are skipped.
 * Only the app's own folders are copied (imports, materials, furniture, renders, company);
 * file names there are IDs, never client or customer names.
 *
 * Not for a developer's laptop: apps/server/.data holds confidential client samples.
 */
import { existsSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
if (existsSync('.env')) process.loadEnvFile('.env');
const { R2Storage, r2ConfigFromEnv } = require(path.resolve('dist/storage/r2-storage.js'));

const FOLDERS = ['imports', 'materials', 'furniture', 'renders', 'company'];
const PARALLEL = 4;
const copy = process.argv.includes('--yes');
const root = path.resolve(process.env.STORAGE_DIR ?? '.data');
const r2 = new R2Storage(r2ConfigFromEnv());

/** Every file under the app's folders, with its storage key (forward slashes). */
async function listFiles() {
  const files = [];
  for (const folder of FOLDERS) {
    const dir = path.join(root, folder);
    if (!existsSync(dir)) continue;
    for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = path.join(entry.parentPath, entry.name);
      files.push({ file, key: path.relative(root, file).split(path.sep).join('/') });
    }
  }
  return files;
}

const files = await listFiles();
console.log(`From: ${root}\nTo:   ${r2.description}\nFiles on disk: ${files.length}`);

const counts = { copied: 0, skipped: 0, failed: 0, bytes: 0 };
let next = 0;
async function worker() {
  while (next < files.length) {
    const { file, key } = files[next++];
    try {
      const size = statSync(file).size;
      if ((await r2.sizeOf(key)) === size) {
        counts.skipped++;
        continue;
      }
      if (copy) await r2.putFile(key, file, size);
      counts.copied++;
      counts.bytes += size;
    } catch (error) {
      counts.failed++;
      console.error(`Failed: ${key} — ${error instanceof Error ? error.message : error}`);
    }
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));

const mb = (counts.bytes / 1e6).toFixed(1);
console.log(
  `${copy ? 'Copied' : 'Would copy'}: ${counts.copied} (${mb} MB) · already in R2: ${counts.skipped} · failed: ${counts.failed}`,
);
if (!copy) console.log('Nothing uploaded. Run again with --yes to copy.');
if (counts.failed > 0) process.exitCode = 1;
