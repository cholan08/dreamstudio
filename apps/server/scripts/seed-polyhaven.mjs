/**
 * Fills a company's furniture library with a starter set of free 3D models from Poly Haven
 * (https://polyhaven.com — all assets are CC0: commercial use allowed, no credit needed).
 *
 * Development tool. Run from apps/server after `pnpm build`:
 *   node scripts/seed-polyhaven.mjs [--company "Company name"] [--dry-run]
 *
 * Safe to run again: models already added (same Poly Haven ID) are skipped and count toward
 * each group's target. Downloads the 1k glTF (model + textures) and packs it into one GLB.
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const require = createRequire(import.meta.url);
if (existsSync('.env')) process.loadEnvFile('.env');
const { PrismaService } = require(path.resolve('dist/prisma/prisma.service.js'));
const { StorageService } = require(path.resolve('dist/storage/storage.service.js'));
const { FurnitureService } = require(path.resolve('dist/furniture/furniture.service.js'));

const API = 'https://api.polyhaven.com';
const USER_AGENT = 'DreamStudio furniture seeder (development script)';
/** Skip very heavy models — they would load slowly in the editor. */
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
/** Weathered / outdoor collections that do not fit a kitchen or living room. */
const EXCLUDED_CATEGORIES = new Set([
  'industrial',
  'rigged',
  'collection: the_shed',
  'collection: hidden_alley',
  'collection: smugglers_cove',
  'collection: project_lighthouse',
]);

/**
 * Poly Haven category → our category. Names in `prefer` come first (kitchen / living-room
 * pieces), then the most downloaded models; names matching `exclude` are skipped.
 */
const GROUPS = [
  {
    q: 'seating',
    count: 6,
    category: 'SEATING',
    prefer: ['Bar Chair Round 01', 'Dining Chair 02', 'Wooden Stool 02'],
    exclude: /outdoor|picnic|school|barber|street/i,
  },
  {
    q: 'table',
    count: 4,
    category: 'TABLE',
    prefer: ['Coffee Table Round 01', 'Modern Coffee Table 01'],
    exclude: /picnic/i,
  },
  { q: 'shelves', count: 2, category: 'STORAGE' },
  { q: 'bed', count: 1, category: 'BED' },
  {
    q: 'lighting',
    count: 3,
    category: 'LIGHTING',
    prefer: ['Modern Ceiling Lamp 01', 'Hanging Industrial Lamp'],
    exclude: /lantern|street/i,
  },
  {
    q: 'appliances',
    count: 2,
    category: 'APPLIANCE',
    prefer: ['Electric Stove', 'Ceiling Fan'],
  },
  { q: 'potted plants', count: 3, category: 'PLANT' },
  { q: 'vases', count: 3, category: 'DECOR' },
  { q: 'books', count: 1, category: 'DECOR' },
  { q: 'dishes', count: 3, category: 'KITCHENWARE' },
];

function readArgs(argv) {
  const args = { company: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--company') args.company = argv[++i] ?? null;
    else if (argv[i] === '--dry-run') args.dryRun = true;
  }
  return args;
}

async function fetchOk(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return response;
}

const fetchBytes = async (url) => new Uint8Array(await (await fetchOk(url)).arrayBuffer());
const sourceFor = (id) => `Poly Haven ${id} — https://polyhaven.com/a/${id}`;

/** Downloads the 1k glTF with its .bin and textures and packs everything into one GLB. */
async function downloadGlb(io, gltf) {
  const json = await (await fetchOk(gltf.url)).json();
  const resources = {};
  for (const [relPath, file] of Object.entries(gltf.include ?? {})) {
    resources[relPath] = await fetchBytes(file.url);
  }
  const document = await io.readJSON({ json, resources });
  return Buffer.from(await io.writeBinary(document));
}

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
    console.log(`Furniture library of "${company.name}"${args.dryRun ? ' · dry run' : ''}`);

    const existing = await prisma.furnitureModel.findMany({
      where: { companyId: company.id, source: { startsWith: 'Poly Haven ' } },
      select: { source: true },
    });
    const inLibrary = new Set(existing.map((m) => m.source.split(' ')[2]));
    const taken = new Set();
    const furniture = new FurnitureService(prisma, new StorageService());
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    let added = 0;
    let skipped = 0;

    for (const group of GROUPS) {
      const url = `${API}/assets?type=models&categories=${encodeURIComponent(group.q)}`;
      const assets = Object.entries(await (await fetchOk(url)).json())
        .map(([id, asset]) => ({ id, ...asset }))
        .filter((asset) => !asset.categories?.some((c) => EXCLUDED_CATEGORIES.has(c)))
        .filter((asset) => !group.exclude?.test(asset.name))
        .sort((a, b) => {
          const rank = (asset) => {
            const index = group.prefer?.indexOf(asset.name) ?? -1;
            return index === -1 ? Infinity : index;
          };
          return rank(a) - rank(b) || (b.download_count ?? 0) - (a.download_count ?? 0);
        });
      let picked = 0;
      for (const asset of assets) {
        if (picked >= group.count) break;
        if (taken.has(asset.id)) continue;
        taken.add(asset.id);
        if (inLibrary.has(asset.id)) {
          picked++;
          skipped++;
          continue;
        }
        const files = await (await fetchOk(`${API}/files/${asset.id}`)).json();
        const gltf = files.gltf?.['1k']?.gltf;
        if (!gltf) continue;
        const bytes =
          (gltf.size ?? 0) +
          Object.values(gltf.include ?? {}).reduce((sum, file) => sum + (file.size ?? 0), 0);
        if (bytes > MAX_DOWNLOAD_BYTES) continue;
        picked++;

        const label = `${asset.name} (${group.category.toLowerCase()}, ${(bytes / 1024 / 1024).toFixed(1)} MB)`;
        if (args.dryRun) {
          console.log(`  would add ${label}`);
          continue;
        }
        const glb = await downloadGlb(io, gltf);
        let thumbnail;
        if (asset.thumbnail_url) {
          const response = await fetchOk(asset.thumbnail_url);
          const type = (response.headers.get('content-type') ?? '').split(';')[0];
          if (['image/webp', 'image/png', 'image/jpeg'].includes(type)) {
            thumbnail = { mimetype: type, buffer: Buffer.from(await response.arrayBuffer()) };
          }
        }
        await furniture.create(
          company.id,
          {
            name: asset.name,
            category: group.category,
            source: sourceFor(asset.id),
            license: 'CC0 (Poly Haven)',
            archived: false,
          },
          { mimetype: 'model/gltf-binary', buffer: glb },
          thumbnail,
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
