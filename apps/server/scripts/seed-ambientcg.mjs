/**
 * Fills a company's material library with a starter set of free materials from ambientCG
 * (https://ambientcg.com — all assets are CC0 1.0: commercial use allowed, no credit needed).
 *
 * Development tool. Run from apps/server after `pnpm build`:
 *   node scripts/seed-ambientcg.mjs [--company "Company name"] [--resolution 1K|2K] [--dry-run]
 *
 * Safe to run again: materials already added (same ambientCG ID) are skipped.
 * Real sizes come from ambientCG when known (centimetres), otherwise a default per category;
 * admins can correct them on the Materials page.
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { unzipSync } from 'fflate';

const require = createRequire(import.meta.url);
if (existsSync('.env')) process.loadEnvFile('.env');
const { PrismaService } = require(path.resolve('dist/prisma/prisma.service.js'));
const { StorageService } = require(path.resolve('dist/storage/storage.service.js'));
const { MaterialsService } = require(path.resolve('dist/materials/materials.service.js'));

const API = 'https://ambientcg.com/api/v3/assets';
const USER_AGENT = 'DreamStudio material seeder (development script)';

/** What to fetch: the most popular materials per search, with a fallback size. */
const GROUPS = [
  { q: 'wood', count: 6, category: 'WOOD', sizeMm: 2000 },
  { q: 'wood floor', count: 2, category: 'WOOD', sizeMm: 2000 },
  { q: 'marble', count: 4, category: 'STONE', sizeMm: 2000 },
  { q: 'concrete', count: 2, category: 'STONE', sizeMm: 2000 },
  { q: 'tiles', count: 4, category: 'TILE', sizeMm: 1000 },
  // Kitchens need smooth metals, not corrugated sheets or rust.
  { q: 'metal', count: 3, category: 'METAL', sizeMm: 1000, exclude: /corrugated|rust|plate/i },
  { q: 'fabric', count: 2, category: 'FABRIC', sizeMm: 1000 },
  { q: 'plaster', count: 2, category: 'PAINT', sizeMm: 2000 },
];

function readArgs(argv) {
  const args = { company: null, resolution: '1K', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--company') args.company = argv[++i] ?? null;
    else if (argv[i] === '--resolution') args.resolution = argv[++i] ?? '1K';
    else if (argv[i] === '--dry-run') args.dryRun = true;
  }
  if (!['1K', '2K'].includes(args.resolution)) throw new Error('--resolution must be 1K or 2K');
  return args;
}

async function fetchOk(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return response;
}

/** ambientCG sizes are in centimetres; 0 means unknown. */
function sizeMm(value, fallback) {
  const mm = Math.round(Number(value) * 10);
  return mm >= 100 && mm <= 10000 ? mm : fallback;
}

const sourceFor = (id) => `ambientCG ${id} — https://ambientcg.com/a/${id}`;

async function main() {
  const args = readArgs(process.argv.slice(2));
  const prisma = new PrismaService();
  try {
    const companies = await prisma.company.findMany({ orderBy: { createdAt: 'asc' } });
    const company = args.company
      ? companies.find((c) => c.name === args.company)
      : companies.length === 1
        ? companies[0]
        : null;
    if (!company) {
      throw new Error(
        args.company
          ? `No company named "${args.company}".`
          : `Several companies exist — choose one with --company: ${companies.map((c) => `"${c.name}"`).join(', ')}`,
      );
    }
    console.log(
      `Library of "${company.name}" · ${args.resolution} images${args.dryRun ? ' · dry run' : ''}`,
    );

    const existing = await prisma.material.findMany({
      where: { companyId: company.id, source: { startsWith: 'ambientCG ' } },
      select: { source: true },
    });
    // IDs already in the library count toward each group's target; IDs picked by an earlier
    // group in this run are just skipped.
    const inLibrary = new Set(existing.map((m) => m.source.split(' ')[1]));
    const taken = new Set();
    const materials = new MaterialsService(prisma, new StorageService());
    let added = 0;
    let skipped = 0;

    for (const group of GROUPS) {
      const url = `${API}?type=material&q=${encodeURIComponent(group.q)}&sort=popular&limit=${group.count * 4}&include=title,dimensions,downloads`;
      const { assets } = await (await fetchOk(url)).json();
      let picked = 0;
      for (const asset of assets) {
        if (picked >= group.count) break;
        if (group.exclude?.test(asset.title)) continue;
        if (taken.has(asset.id)) continue;
        taken.add(asset.id);
        if (inLibrary.has(asset.id)) {
          picked++;
          skipped++;
          continue;
        }
        const download = asset.downloads?.find((d) => d.attributes === `${args.resolution}-JPG`);
        if (!download) continue;
        picked++;

        const widthMm = sizeMm(asset.dimensions?.width, group.sizeMm);
        const heightMm = sizeMm(asset.dimensions?.height, group.sizeMm);
        const label = `${asset.title} (${group.category.toLowerCase()}, ${widthMm} × ${heightMm} mm)`;
        if (args.dryRun) {
          console.log(`  would add ${label}`);
          continue;
        }

        const zip = new Uint8Array(await (await fetchOk(download.url)).arrayBuffer());
        const files = unzipSync(zip, {
          filter: (f) => /_(Color|NormalGL|Roughness)\.jpg$/i.test(f.name),
        });
        const find = (suffix) => {
          const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(suffix));
          return name ? { mimetype: 'image/jpeg', buffer: Buffer.from(files[name]) } : undefined;
        };
        const color = find('_color.jpg');
        if (!color) {
          console.log(`  skipped ${asset.title}: no colour image in the download`);
          continue;
        }

        await materials.create(
          company.id,
          {
            name: asset.title,
            category: group.category,
            color: '#ffffff',
            // With a roughness image, 1 means "use the image as it is".
            roughness: 1,
            metalness: group.category === 'METAL' ? 1 : 0,
            widthMm,
            heightMm,
            source: sourceFor(asset.id),
            license: 'CC0 1.0 (ambientCG)',
            archived: false,
            removeMaps: [],
          },
          { color, normal: find('_normalgl.jpg'), roughness: find('_roughness.jpg') },
        );
        added++;
        console.log(`  added ${label}`);
      }
    }
    console.log(
      args.dryRun
        ? 'Dry run finished.'
        : `Done: ${added} added, ${skipped} already in the library.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
