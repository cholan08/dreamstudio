# Session Log

Short record of each session: **what was created** and **important decisions**. Newest at the bottom.
Current state and next steps: [STATUS.md](STATUS.md).

---

## Session 1 — 2026-11-27 to 2026-11-28

**Created:** nothing in the project (planning only).

**Decisions**

- First product idea (AI photo editing app) — **replaced in Session 2**.
- Kept for the final plan: TypeScript, PostgreSQL, monorepo, NestJS.

---

## Session 2 — 2026-11-29

**Created**

- `samples/cabinet-vision-kitchen-01/` — the client's first sample project (DAE, DXF, VOK), analysed

**Decisions**

- Product: a **web-based 3D presentation app** for the client's design company (their own replacement for Vortek Spaces).
- Client's CAD software: **Cabinet Vision 2025**. Import format: **ZIP with DAE + images** (a VOK file is the same ZIP). DXF and DWG not supported.
- Stack: React + Vite, Three.js + React Three Fiber, NestJS, PostgreSQL (Neon) + Prisma, Cloudflare R2 + Pages, Railway.
- No VR for now. Our own material and model libraries, with licenses recorded.
- AI features moved to Phase 2 (after v1).

---

## Session 3 — 2026-11-30

**Created**

- Project docs: `CLAUDE.md`, `README.md`, and `docs/` (PRODUCT, TECH-STACK, STATUS, SESSION-LOG, HOW-WE-BUILD)
- **M0 monorepo**, running with `pnpm dev`:
  - `apps/client` — React + Three.js, test 3D scene + server check
  - `apps/server` — NestJS, `GET /api/health`
  - `packages/shared` — shared types + validation
  - `packages/importer` — empty, built in M1
- Git repository (no commits yet); `.gitignore` keeps `samples/` and `.env` out
- **M1 started** — Cabinet Vision import working end to end (local storage):
  - `packages/importer` — Cabinet Vision ZIP / .vok → GLB (metres, one node per part, meshopt-compressed) + import report; command-line tool; 8 tests
  - `apps/server` — `POST /api/imports`, `GET /api/imports/:id/report`, `GET /api/imports/:id/model.glb`; files in `apps/server/.data/`
  - `apps/client` — import button, import report, 3D viewer with show/hide per part category
  - `packages/shared` — import report schema shared by importer, server, and client
  - Sample kitchen: 2 s, 871 visible parts, 5.50 × 2.72 × 5.00 m, 3.4 MB, valid glTF
- Neon MCP server connected to Claude Code (`.mcp.json`, OAuth); safety rules in `CLAUDE.md`
- Imports convert in a Node worker thread (`ImportConverterService`, max 2 at once, 5-minute limit) — server stays responsive
- **Database:** Prisma 7 + Neon dev branch; first migration (`Company`, `Project`, `Import`); `prisma.config.ts` derives Neon's direct address for migrations
- **Projects:** API (`GET/POST /api/projects`, `GET /api/projects/:id`, `POST /api/projects/:id/imports`) and client pages (projects list, project page with versions) using React Router + TanStack Query
- **Login:** Better Auth (email + password, cookie sessions, admin plugin with roles admin / designer, public sign-up off); tables `user`, `session`, `account`, `verification`; global `AuthGuard` (`@Public`, `@AdminOnly`, `@CurrentUser`); `/api/setup` (first admin, once), `/api/users` (admins), `/api/me`; client pages Login, Setup, Users + top bar with sign-out

**Decisions**

- TypeScript 6 (the NestJS 12 build tool needs it).
- "DreamStudio" is a working name only (already used by another company's product).
- Import rules: hide drill holes / bores / dado grooves; fill face holes ≤ 50 mm; keep edge banding.
- GLB keeps one node per part (needed for editing); meshopt compression.
- Temporary in M1: local disk storage and import inside the request (R2 + worker later).
- Develop locally; database = Neon **dev** branch (also during local development).
- Worker threads instead of Redis + BullMQ. Login moved from M8 into M1. Private test deployment at the end of M1.
- Re-imports become numbered versions; failed imports are kept with their error.
- A user's company and role are written only by our server (not editable through Better Auth); admins create users, no public sign-up.
- R2 storage and the test deployment are postponed to a separate **Hosting** step (before the client tests the app); development continues locally with M2.

---

## Session 4 — 2026-11-30

**Created**

- **M2 editor, first version** (`apps/client/src/features/editor/`): Orbit + Walk camera modes, click / Shift+click selection with blue highlight, part panel (type, size in mm), material picker (file materials, colour presets, custom colour, Matte / Satin / Gloss), "select all with this material", reset to original, undo / redo with shortcuts, toolbar with save status
- Zustand editor store; automatic saving (`useSceneAutosave`) with save on version switch and a leave-page warning
- `Scene` table (one per import version) + `GET/PUT /api/imports/:id/scene`; shared `sceneDataSchema` (versioned JSON)
- Vitest in the client: tests for the editor store and 3D material logic (22 after M3 work)
- Starter library: `apps/server/scripts/seed-ambientcg.mjs` (`seed:materials`) — 25 CC0 materials from the ambientCG API (wood, floors, marble, onyx, travertine, concrete, tiles, metal, fabric, plaster), source + licence recorded; re-running adds nothing
- **M3 material library:** `Material` + `MaterialAlias` tables; `/api/materials` (list; admins add / edit / archive with colour, normal, roughness images; images served at `/api/materials/:id/maps/:kind`) and `/api/material-aliases` (remember / forget); client Materials page, Library section in the editor, remembered choices; real-size texture coordinates (UV set 1, metres) added in the browser

**Decisions**

- Editor choices are saved **per version**, keyed by Cabinet Vision node ID; carrying them to a new version waits for the part-ID test (M8).
- Until the M3 library: materials from the imported file + plain colours with three finishes.
- Selection shows as a tinted copy of the material (shared materials stay untouched).
- Walk mode uses drag-to-look (no mouse capture), so clicking still selects parts.
- Library is per company; materials are archived, never deleted (saved designs keep them).
- Remembered choices match the **Cabinet Vision material name** (stable across projects), not its ID.
- Real-size texture coordinates are computed in the browser (works for already imported designs; no importer change).

---

## Session 5 — 2026-11-30

**Created**

- **M4 lighting** (`apps/client/src/features/editor/`): `SceneLights` (environment presets, sun with shadows fitted to the room, ceiling downlights as spotlights, LED strips as area lights, drag arrows for the selected light), `LightingPanel` (environment, sun, shadows, exposure, add ceiling light / grid / LED strips under selected parts, per-light settings), `lighting.ts` (colour temperature, sun path, lumens → light strength, placement helpers)
- Shared `lightingSchema` (in `SceneData`, optional → old scenes stay valid) + `DEFAULT_LIGHTING`
- Editor store: undo / redo snapshots now hold materials **and** lighting; slider drags merge into one undo step; light selection; side panel switch
- Seeder fix: re-running fills each group up to its target instead of adding more
- Tests: 46 in total (lighting maths, placement, lighting undo)

**Decisions**

- Lights use real units (lumens, kelvin) for designers, converted with one scale factor to our relative scene brightness.
- Only the sun casts shadows in the live view; exact lighting is the job of photoreal images (M6).
- Lighting is saved per version together with the materials (same autosave).

---

## Session 6 — 2026-11-30

**Created**

- **M5 furniture library:** `FurnitureModel` table (migration `furniture`); `/api/furniture` (list; admins add / edit / archive with a GLB and a preview image; files served at `/api/furniture/:id/file` and `/thumbnail`); size measured from the GLB with glTF-Transform (meshopt files too); shared `furniture.ts` schemas
- Starter set: `apps/server/scripts/seed-polyhaven.mjs` (`seed:furniture`) — 28 CC0 models from the Poly Haven API, glTF packed into one GLB, preview images, source + licence recorded; weathered / outdoor collections skipped; re-running adds nothing
- Client **Furniture page** (browse, add, edit) + nav link
- **Editor:** Furniture panel (search, categories, placed list, selected object settings), click-to-place (`placementPoint`), `PlacedFurniture` (each model loads on its own, shadows, selection box), move / turn handle with 15° snap, duplicate (Ctrl+D), remove (Delete), Esc cancels placing
- Shared `placedObjectSchema`; `SceneData.furniture` (optional → old scenes stay valid); undo snapshots and autosave include furniture
- Tests: 60 in total (placement maths, furniture undo / duplicate / selection)

**Decisions**

- Furniture models are GLB files in a per-company library; archived, never deleted.
- Placed furniture is saved in the scene of the version, with the same undo and autosave as materials and lights.
- Placing is click-based: on up-facing surfaces (floor, counter, table), otherwise on the floor in front of the clicked wall.
- Selecting a part while the Furniture panel is open switches to the part's settings.

---

## Session 7 — 2026-11-30

**Created**

- **M6 photoreal images** (`apps/client/src/features/render/`): `PhotorealEngine` (three-gpu-pathtracer 0.0.28 on WebGPU + Open Image Denoise via `oidn-webgpu` 0.6.0; studio environment captured from the live renderer; temporary tangents), `RenderDialog` (view, size, shape, quality, file type, noise removal, watermark; progress with time left; download), `RendersPanel` ("Images" on the project page), output helpers (watermark, thumbnail, file names)
- Denoiser network `apps/client/public/denoiser/rt_hdr_alb_nrm.tza` (Apache 2.0, licence next to it)
- **Saved camera views:** `cameraViewSchema` + `SceneData.views`; Views menu in the toolbar; camera bridge (`cameraBridge.ts`) so the Render window reads the live camera and scene without three.js objects in the store; going to a view switches Orbit / Walk
- Editor store: views in undo snapshots, camera requests, `rendering` flag (live view paused, light helpers and handles hidden, selection cleared)
- Server: `Render` table (migration `renders`); `GET /api/projects/:id/renders`, `POST /api/imports/:id/renders` (image + thumbnail + settings), `GET /api/renders/:id/file` (`?download=1`), `/thumbnail`, `DELETE`; shared `renders.ts` (sizes, shapes, quality, settings)
- Render window loaded on demand (own chunk); tests: 76 in total
- After the first real image (correct but dark — a closed room lit only by 2 downlights): **Room light** (soft invisible panel under a visible ceiling, only in photoreal images, `ROOM_LIGHT_RADIANCE`) and **Auto brightness** (exposure raised up to ×16 while rendering, never lowered), both on by default; settings record them
- Fix after the first browser try: own environment converter (`environmentCapture.ts`) — the path tracer library's WebGL converter needs a shader piece removed in Three.js 0.187

**Decisions**

- Photoreal images use **WebGPU** (path tracer + denoiser); the live view stays on WebGL2. Needs current Chrome / Edge. (Changes the earlier "WebGL2 everywhere" decision — to confirm with the developer.)
- Denoiser: Open Image Denoise with albedo + normal guides, run after the last sample.
- Images are rendered on the designer's computer, downloaded, and saved per version on the server.
- Quality presets: Draft 64, Standard 256, High 1024 samples per pixel; sizes by short side (HD 1080, 2K 1440, 4K 2160).
- Watermark = company name text from company data (logo later).

---

## Session 8 — 2026-11-30

**Created**

- Developer confirmed photoreal images work (M6), including room light and auto brightness.
- **Company branding:** `Company` fields brandColor, logoKey, introText, outroText (migration `branding`); `GET/PUT /api/company` (admins edit; logo PNG / JPG / WebP, checked by its first bytes), `GET /api/company/logo`; client **Company** page (admins) with a live intro preview; watermark uses the logo when there is one
- **M7 Quick videos** (`apps/client/src/features/video/`): `cameraPath.ts` (Catmull-Rom path through saved views, holds, eased; timeline with intro / outro cards and fades), `titleCard.ts` (brand colour, logo, texts), `QuickVideoRenderer` (second WebGL renderer, own studio light, frames into a 2D canvas, mediabunny 1.66.0 `CanvasSource` → MP4 H.264, preview at real speed, cancel), `VideoDialog` (views in order, seconds per move, size, shape, intro / outro / logo, preview, progress with time left, download)
- Server: videos stored as `Render` type `VIDEO` (`POST /api/imports/:id/videos`, MP4 checked by its `ftyp` box, up to 300 MB); shared `videoSettingsSchema`, render records carry `type`
- Shared dialog controls (`render/controls.tsx`); toolbar **Video** button; project list shows images and videos
- Tests: 90 in total (camera path, timeline, title card, auto brightness)

**Decisions**

- Videos come in two looks: **Quick** (live view) now, **Photoreal** (path traced) next.
- Camera path = saved views in order; branding settings built now with placeholders until the client's logo arrives.
- MP4 via mediabunny (mp4-muxer is deprecated); H.264 at 30 frames per second.

---

## Session 9 — 2026-11-30

**Created**

- **M7 Photoreal videos:** video engine split into `VideoComposer` (timeline, cards, logo, preview, MP4) and room renderers — `QuickRoomRenderer` (WebGL) and `PhotorealRoomRenderer` (`photorealRoom.ts`: image engine per frame, frame quality Draft 16 / Standard 48 / High 128 samples, noise removal, room light, brightness from one test frame)
- `PhotorealEngine.renderOnce` / `cancel` (one picture as a promise; cancel rejects it); auto brightness measures more often at low sample counts
- Video window: Look Quick / Photoreal, frame quality, noise removal, room light, auto brightness, WebGPU check, time estimate; time left measured from recorded frames; late renderers from a closed run are thrown away
- Shared `videoSettingsSchema`: optional photoreal fields (frame samples, denoise, room light, auto brightness, exposure)

**Decisions**

- Photoreal video keeps the same noise pattern and one exposure for all frames (no flicker / pumping).
- The video preview always uses the quick look.

---

## Session 10 — 2026-11-30

**Created**

- **M8 re-import sync:** `packages/importer/src/sync.ts` — `readPartIndex` (part boxes + material names from a GLB), `matchParts` (same ID + size → same type + place + size → moved), `carryOverScene` (materials follow parts, file materials by name, lighting / furniture / views copied); 8 tests incl. a GLB round trip
- Server: `ImportSyncService` — runs after every new version converts (from the newest earlier version with saved work; never fails the import) and `POST /api/imports/:id/carry-over` (manual copy); `Import.sync` column (migration `import_sync`); shared `importSyncSchema`, `carryOverRequestSchema`; import summaries carry `sync`
- Client: "From earlier versions" panel (`SyncPanel`) — what carried over, and **Copy work** from another version (reloads the editor)
- Checked end to end with the sample kitchen re-imported: all 2318 parts and every choice carried over; with every ID changed (simulated) all parts still matched by place
- Tests: 98 in total

**Decisions**

- Sync does not wait for the client's ID test: place + size matching works either way.
- File materials are matched by name between versions.

---

## Session 11 — 2026-11-30

**Created**

- Analysed the client's test files (`dummy/`, git-ignored): a Cabinet Vision **3D DXF** project and 9 supplier catalogues (Merino, Greenlam). Findings in STATUS.
- **DXF import** (`packages/importer/src/dxf.ts`, `convertCabinetVisionDxf`): polyface meshes → parts, layers → materials and categories, units from the header or inches, placeholder vertices skipped; shared pipeline (node `part` override, material `label`); server accepts `.dxf` and converts it in the worker; 7 tests incl. the kitchen DXF (same placement as its .vok, valid GLB)
- **Decor codes:** `Material.code` + `brand` (migration `material_code`); shared `extractDecorCodes`, `normalizeDecorCode`, `matchDecorCode`; editor store `combinedAliases` (remembered choices + code matches); part panel shows "Matched by decor code"; Materials page and library picker show / search code and brand
- **Catalogue import:** Materials page → "Add many from a catalogue" (`BulkMaterialImport`, `parseDecorFileName`, `shrinkImage`)
- Tests: 114 in total

**Decisions**

- Cabinet Vision 3D DXF is supported as a second import format (ZIP / .vok stays the best); DWG is not.
- Decors are matched by supplier code found in material / layer names; remembered choices win.
- Supplier decor images come as image files named by code (not extracted from PDF catalogues).

---

## Session 12 — 2026-11-30 (demo day)

**Created**

- First git commit `560212e` (snapshot before the client demo; client files, `.data/` and `.env` excluded)
- **COLLADA folder upload:** "Choose export folder (COLLADA)" in the import panel — the browser zips the `.dae` + images (`exportFolder.ts`, fflate) and uploads it; server also accepts a loose `.dae` (worker format `dae`, textures grey with a clear warning); 3 tests; checked end to end with the sample kitchen (folder, loose `.dae`, `.vok`)

**Decisions**

- The client confirmed **COLLADA** as their standard export; it is the main import format (folder or ZIP, with textures).

---

## Session 13 — 2026-11-30 (demo day)

**Created**

- Branch `redesign` (from `main` at `62c2d6b`): full UI / UX redesign
- Design foundation: Inter font, lucide icons, theme tokens in `index.css` (accent from the brand colour, card / pop shadows, focus rings, file pickers, slim scrollbars), `.theme-dark` scope for the editor, `lib/brandTheme.ts` (accent, readable text colour by contrast, lighter accent on dark), shared UI components (`components/ui.tsx`)
- Screens: top bar, sign-in / setup, projects (cards, search, new project panel), materials, furniture, users, company, project editor (sidebar tabs, icon toolbar with container-query labels, dark panels and dialogs)
- Tests: 120 in total

**Decisions**

- Dark editor, light pages; accent = the company's brand colour (blue until one is chosen).
- Own small component set on Tailwind instead of adding shadcn/ui (fewer dependencies, same look everywhere).
- Redesign stays on a branch until the developer approves it; `main` keeps the demo version.

---

## Session 14 — 2026-12-04 (hosting on Railway)

**Created**

- Branch `railway-hosting`: the server can serve the built client (`SERVE_CLIENT=true` in `main.ts`: hashed assets cached for a year, `index.html` for page addresses, `/api` and missing files → 404); `apps/server/.env.example` restored with `STORAGE_DIR` and `SERVE_CLIENT`
- Railway project **dreamstudio** (service `dreamstudio`, Singapore, branch `railway-hosting`): build `pnpm run build`, pre-deploy migrations, start `node apps/server/dist/main.js`, health check `/api/health`, volume `/data`, address https://dreamstudio-production.up.railway.app; first build passed

**Decisions**

- For client testing, one Railway service serves app + API on one address (login cookie stays first-party); Cloudflare Pages later.
- Files on a Railway Volume for now; R2 (or a Railway Bucket) later. Files do not go into Neon.
- Railway region Singapore (next to Neon); settings in the dashboard (`railway.json` is deprecated).
- Database for testing: a separate Neon `staging` branch; secrets are set by the developer in Railway.
- Custom domain **dreamstudio.xenoware.in** (Cloudflare DNS, DNS only); `CLIENT_ORIGIN` accepts several addresses
- Better Auth reads the client IP from `X-Real-IP` (Railway proxy) — before, all visitors shared one sign-in rate limit
- **Sentry:** projects `dreamstudio-server` + `dreamstudio-frontend` (org `xenoware`, EU); `instrument.ts` in server and client, global filter, React Router tracing, React 19 error hooks, source maps (server: Node source maps; client: Vite plugin, hidden + deleted); test errors from both apps confirmed in Sentry

**Decisions (continued)**

- Sentry with privacy-first settings: no user / IP, cookies, headers, bodies, query values, database data or local variables; no Session Replay. Traces 10 % in production.
- Neon: production uses its own empty database; local development uses a separate branch (copy of the test data).

---

## Session 14 (continued) — 2026-12-04 (hosting finished)

**Created**

- Railway redeployed from `main` (`9cea5cd`, PR #4): browser source maps now upload to Sentry (confirmed in the build log)
- SSH key `dreamstudio-dev-laptop` registered with Railway (for `railway ssh`)
- Hosted starter libraries: 25 ambientCG materials + 28 Poly Haven furniture models (seed scripts run on Railway)
- Local: switched to `main`; stray npm `package-lock.json` removed

**Decisions**

- Railway builds from `main`; changes go in through pull requests.
- Seed scripts run with `railway ssh` from a network that allows outgoing port 22.

---

## Session 15 — 2026-12-05 (new workspace + client feedback)

**Created**

- Local `main` fast-forwarded to GitHub (Session 14); work on branch `workspace-v2`
- **Workspace** (`features/editor/workspace/`): top bar (version switcher, undo / redo, save, Present, Video, Photoreal), tool rail (active tool marked, keys 1–7), tool drawers, floating inspector, camera dock (Orbit, Walk, Top, start view, zoom) with an instruction line, Keys window, present mode; the app top bar is hidden in the editor; crash page for routes
- Editor store: one `SceneWork` (assignments, lighting, furniture, views, ceilings, windows, wall panels, outside view) as the undo / save unit; one `selectedItem` for furniture, lights, ceilings, windows and panels; `placing`; tools; open doors (live only)
- **Cabinets and doors** (`units.ts`): units two assemblies below the wall assembly, types from part names (`Base`, `Upper`…), hidden detail ignored; door groups (panel + banding + handle) with hinge / flap / drawer from the handle position (`Doors.tsx`); Ctrl+click whole cabinet, Ctrl+A, Select groups, "only doors / body / handles"
- **Moving:** world-axis move / turn handle for every item, also in Walk mode (`ItemMover`); drag furniture across the floor; zoom to the mouse pointer; wheel steps in Walk
- **Drag and drop** from drawers into the 3D view (materials onto parts, models, ceilings, windows, panels)
- **Room additions** (`RoomAdditions.tsx`): false ceilings (flat, border + cove light, tray, slats; `ceilings.ts`), windows cut into walls with three-bvh-csg (`wallCuts.ts`, `windows.ts`), wall panels (flat, fluted, slats, wainscot; `wallPanels.ts`), outside view sphere with 6 CC0 Poly Haven panoramas (`public/outside/`); room inside size from the walls (`roomInterior`), floor top (`floorTop`)
- **Furniture:** size %, per-material looks (`PlacedObject.scale`, `materials`); **Add model** dialog with 3D Warehouse steps; browser conversion of COLLADA / glTF / OBJ / FBX to GLB with unit fix, thumbnail, name and category guess (`modelConvert.ts`)
- **Import (#18):** drop or choose the export folder; only used pictures packed; missing pictures listed before upload; choose among several `.dae`; loose `.dae` warning; upload progress (XHR); import notice over the 3D view; importer 0.2.0: BMP / TGA → PNG, unreadable formats named, fallback colour from Cabinet Vision's emission colour
- Shared: `room.ts` (surface, ceiling, window, wall panel, outside view schemas); scene data and re-import sync carry them; sync reports ceilings / windows / panels
- Tests: 154 (125 client, 29 importer); browser check in headless Chrome with a temporary test company (deleted)

**Decisions**

- Workspace layout: tool rail + drawer + floating inspector (developer's choice); our own design, not like Vortek.
- Ctrl+click selects the whole cabinet; Shift+click adds single parts.
- View outside: one panorama around the room (not one picture per window), as a glowing sphere so photoreal images get daylight.
- 3D Warehouse: drop-in import (download "Collada File" there, drop it here, source + licence recorded) — no in-app search (no public API; terms forbid copying from the site without Trimble's written permission).
- Window openings cut with **three-bvh-csg** (MIT, same author as three-mesh-bvh); only `WALL` parts are cut.
- Furniture from other formats is converted to GLB in the browser (server unchanged, still GLB only).
- Doors open live only, not saved; hinge side from the handle.
- Wall panels added to the "Walls" tool together with windows and the view outside (client item #9).

**Fix after the developer's check (same session)**

- The instruction line at the bottom was hard to read: inside the dark editor `white` is the dark panel colour, so its "white" text was dark grey. Now a solid panel with a bold "what to do now" sentence and clear key caps (`currentHint`, tested); present mode's bar, switch knobs and badges use the new always-light colour `on-dark`.

**Lighting (same session, developer's request: moods, cabinet lighting, fixtures, switches)**

- Shared `lighting.ts`: new light types **track**, **pendant** (dome / globe / cone / drum), **wall** (up-down / sconce), **lamp** (floor / table); downlight `style` (round / square / surface); LED `kind` (under / top / inside / toe) and `color`; `switches` per group (on + dimmer) and `mood`; cove light `color`; outside view `dayScene`. All optional — older scenes stay valid (`schemaVersion` 1).
- **Moods** (`lightingMoods.ts`): Morning, Day, Evening, Night set sky, sun, exposure, which groups are on and how bright, and the view outside (evening / night panoramas, back to the chosen daytime one).
- **Switches** (`lightGroups.ts`, `workspace/LightSwitches.tsx`): Ceiling lights, Pendants, Cove lights, Wall lights, Lamps, Under / Above wall units, Inside cabinets, Toe-kick — on / off + dimmer, in the Lighting drawer and in Present mode (new **Lights** panel).
- **Fixtures** (`lightFixtures.ts`, `SceneLights.tsx`): round / square downlight, surface spot, track spots, pendant, wall light, floor lamp, table lamp — click or drag in; ceiling ones hang under a false ceiling where there is one (`mountHeightAt`). Inspector per type (`workspace/LightInspector.tsx`): style, size, height, shade colour, beam, brightness, warm / neutral / cool, **colour LEDs**.
- **Cabinet lighting in one click** (`cabinetLighting.ts`): LED under / above wall units, toe-kick under base units, inside selected cabinets; **Light this room for me** = downlights about 1.5 m apart + under-cabinet + toe-kick LEDs + cove lights on.
- `roomLightMask.ts`: live-view lights no longer shine through the walls onto what is outside (e.g. the floor slab's edge).
- Placing: a click on a wall now puts ceiling lights, lamps and furniture on the wall's **room side** (before, clicking a wall from outside put furniture outside the room).
- Tests: 193 (164 client, 29 importer); checked in headless Chrome with a temporary test company (deleted).

**Decisions (lighting)**

- Switches work per **group** (like a room's wall switches), not per light. A manual change ends the mood; adding a light to a switched-off group switches it on.
- Moods change sky, sun, exposure, switches and the view outside — never the lights themselves.
- Opaque pendant shades (dome, cone) send their light down (spot light); drum and globe shades glow all round (point light).
- Live-view lights are limited to inside the walls' outer faces — only on sides that have walls, so open plans stay open. Done with a small addition to three.js 0.187's lighting shader chunks; a test fails if a three.js update moves them (the addition is then skipped). Photoreal images trace real shadows and need no limit.

**Fix: striped false ceilings (same session, developer's screenshot)**

- Cause: a border and a tray ceiling both filled the room at the same place; their bottoms were at the same height, so the 3D view drew flickering stripes (z-fighting).
- A ceiling template clicked on a ceiling that is already there now **changes** that ceiling (`ceilingToChange`, `withTemplate` in `ceilings.ts`), as one undo step. The inspector's template switch uses the same rule: the template's own drop and border; place, size, turn, a chosen finish and the cove on / off stay.
- A new board ceiling fills only the **free part** of the room (`freeArea`), so two ceilings can sit side by side (e.g. a tray over the table, a flat ceiling over the kitchen).
- Ceilings that still overlap (older scenes, moved or resized) hang 2 mm lower and narrower per layer (`ceilingLayers`, `CEILING_LAYER_M`): no stripes in the live view or in photoreal images.
- Tests: 198 (169 client, 29 importer); checked in headless Chrome with a temporary test company (deleted): the stripes before, solid after; template change; flat ceiling beside a narrowed tray.

**Decision**

- False ceilings never stack on top of each other; slats may hang under a board ceiling (they are a feature, not an area).

**Git (2026-12-06)**

- Session 15 committed on branch `workspace-v2` and pushed; pull request to `main` not created (`gh` has read-only access) — the developer opens it, and merges after the browser check.

## 2026-12-07 — Railway MCP server

**Created**

- Railway CLI 5.77.3 installed; `railway` server added to `.mcp.json`; `list_variables` blocked in the local Claude settings.

**Decisions**

- Use the CLI's local server (`railway mcp local`), not the hosted one at mcp.railway.com: it has service settings, scaling and logs.
- Variable values are never read through Claude (they hold secrets).

**Deploy (same day)**

- PR #5 (Session 15 + Railway MCP) merged into `main` and deployed to Railway (`b17c252`); the live site serves the new workspace.
- Found why merges did not deploy: the Railway GitHub App is not installed on the repo (auto-deploy status `NO_INSTALLATION`). Service source set to `cholan08/dreamstudio` @ `main`; auto-deploy waits for the developer to install the app.

## 2026-12-08 — Phase 2 AI plan

**Created**

- `docs/AI-PLAN.md`: what is still open in v1, and the Phase 2 AI plan (not built yet).

**Decisions**

- Build all four AI features, one step at a time: foundation → material matching → design assistant → 4K upscaling → creators for admins (photo → material, photo → 3D model).
- The client has agreed that their design data may be sent to the AI services (Anthropic, fal.ai). A company "AI features" switch stays (on by default).
- Monthly spending limit per company; every AI call recorded with its cost (no prompts or file names stored).
- Design assistant = a panel in the tool rail; one structured-output call per message, applied as one undo step.
- AI only suggests: nothing changes a design without the designer's click (assistant: one Undo).
- Upscaling uses a non-generative upscaler only.

## 2026-12-08 — Phase 2 AI, Step 0: foundation

**Created** (branch `feat/ai-foundation`)

- Database (migration `ai_foundation`, applied on the Neon dev branch): `Company.aiEnabled` (default on), `Company.aiMonthlyLimitUsd` (default $20), table `AiUsage` (feature, provider, model, tokens, cost, status, duration — no prompts, replies or file names).
- Server module `apps/server/src/ai/`: `AiBudgetService` (switch, monthly limit, usage records and summary), `AnthropicService.structured()` (one Claude call with structured output, refusal fallbacks, cost per attempt, clear errors), pure `pricing.ts`, `budget.ts`, `claude-response.ts`; routes `GET /api/ai/status`, `PUT /api/ai/settings` (admins), `GET /api/ai/usage?month=` (admins).
- `packages/shared/src/ai.ts` (schemas, feature labels). Client: `api/ai.ts`, `features/ai/availability.ts` (when AI buttons show / are disabled), **AI features** card on the Company page.
- `@anthropic-ai/sdk` 1.17.0 in the server; Vitest added to the server (`apps/server/test/`). `.env.example`: `ANTHROPIC_API_KEY`, `FAL_KEY`.
- Tests: 219 (16 server, 174 client, 29 importer). Checked with a temporary test company on a built server (deleted): status / settings / usage routes, admin-only rules, limit 0 → paused, switch off, the Claude path (off → 403, limit → 429, no key → 503, rejected key → 503 + failed use recorded at $0), Company page as admin and designer in headless Chrome.

**Decisions**

- The fal.ai client is added in Step C (first use), not now.
- Monthly period = calendar month in India time; the limit is soft.
- Claude answers are read with `create` + our own zod check (not `parse`), so usage is recorded even for refused or broken answers.
- AI calls only through the server `ai` module; CLAUDE.md rules updated (client agreed to AI use of their live data; `samples/` still never leaves the computer).

## 2026-12-08 — Phase 2 AI, Step A: material matching

**Created** (branch `feat/ai-foundation`)

- `packages/importer`: `readDesignMaterials(glb)` — the design's materials (name, colour, texture picture) from a stored GLB.
- Server `apps/server/src/ai-materials/`: `GET` / `POST /api/imports/:importId/ai/material-suggestions`; pure `material-match.ts` (library text with refs, one entry per material name, skip remembered / decor-code matches, batches of ≤ 40, picture limits, answer schema and mapping, library hash). Migration `ai_material_suggestions` (`Import.materialSuggestions`), applied on the dev branch.
- Client: Materials tool → "From this design" → **Match with AI** → `AiMaterialMatchDialog` (suggestion per material with confidence and reason; Accept / pick another / Skip; Accept all "Same decor"; out-of-date note). `features/ai/materialMatch.ts` (rows, tested); `api/ai.ts` hooks.
- Tests: 233 (25 server, 178 client, 30 importer). Checked with a temporary test company and a synthetic DXF design uploaded through the real import (deleted afterwards): routes (none yet, no key → 503, bad id, other company's id), the full flow with a stand-in for Claude (1 call, decor-code material skipped, 3 sent, answer stored), out-of-date after a library change, and the dialog in headless Chrome (rows, Accept → Remembered, the 3D view shows the material). Not yet run with the real Claude (no API key).

**Decisions**

- One suggestion per material **name** (remembered choices are per name); materials that already match are skipped unless "Also check materials that already have a match".
- Accepting uses the existing remembered-choice route; AI never changes a design by itself.

**Found (not fixed, existed before)**

- Every project load logs "removeChild … not a child of this node": the drei `<Html>` loading overlay inside the Canvas's Suspense fallback is unmounted mid-render. Harmless; would reach Sentry.

## 2026-12-08 — Grok test mode (local only)

**Created**

- `apps/server/src/ai/grok-test.ts`: with `AI_TEST_PROVIDER=grok` + `XAI_API_KEY`, the Claude features call xAI's Responses API (`grok-4.7`; `instructions`, `input_text` / `input_image`, `text.format` json_schema, `reasoning.effort`, `store: false`); cost from xAI's `cost_in_nano_usd`, else $2 / $0.50 / $6 per million tokens; usage recorded with provider `xai`. AI status gets `testMode`; the Company page and the Match window show "Test mode". Tests: 7 more server tests (32 server in total).

**Decisions**

- Everything stays set up for Claude; Grok is only for local testing until the developer has a Claude key. Off on Railway / in production, and only with test designs (the client agreed to Anthropic and fal.ai, not xAI).

## 2026-12-08 — docs brought up to date

**Created**

- Local `main` fast-forwarded to GitHub (`b17c252`, PR #5); the hosting notes kept only on this computer merged into the docs (Session 14 continued entry, STATUS, CLAUDE.md).

**Decisions**

- AI work (Step 0 + Step A on `feat/ai-foundation`) exists only on the developer's other computer; it is pushed from there before work continues here.

## 2026-12-08 — AI work committed, ready to merge

**Created**

- Commit on `feat/ai-foundation`: Phase 2 AI Step 0 (foundation), Step A (material matching) and the Grok test mode, with their docs. Typecheck and all 240 tests pass (32 server, 178 client, 30 importer).
- GitHub `main` (PR #6, notes from the other computer) merged into the branch; doc conflicts resolved, keeping both sides.

**Decisions**

- The AI work goes into `main` through a pull request, like all changes.

## 2026-12-09 — AI work deployed

**Created**

- PR #7 (`feat/ai-foundation`) merged into `main`; Railway redeployed by hand (`railway redeploy --from-source -y`, commit `1ad1335`). Migrations `ai_foundation` and `ai_material_suggestions` applied on the Railway database; app started, `/api/health` 200.
- This folder is now linked to the Railway service (`railway link`, project / service `dreamstudio`, environment `production`).

**Decisions**

- Merges still do not deploy by themselves (Railway GitHub App not installed); deploy by hand after each merge.

## 2026-12-09 — Phase 2 AI, Step B: design assistant

**Created** (branch `feat/ai-assistant`)

- Shared: assistant schemas in `packages/shared/src/ai.ts` (targets = Select-tool group ids, 10 actions, flat command, room summary, request / response).
- Server `apps/server/src/ai-assistant/`: `POST /api/ai/assistant` — one structured Claude call per message (instructions + material library `M#` + furniture library `F#`, cached; room summary, last 6 turns, message); `toCommands` turns refs into IDs and drops unusable commands.
- Client: **Assistant** tool (key 8, hidden while AI is off) with chat, example requests, done / skipped list per answer and an Undo button; `sceneSummary.ts`, `assistantRunner.ts`, `assistantChat.ts`; store action `applyBatch` (many actions = one undo step); `ceilingForRoom` moved out of `EditorCanvas.tsx`; new `freeFloorSpot`.
- Tests: 258 (41 server, 187 client, 30 importer). Route checked on a built server (port 3100): registered, needs login. Not yet run with the real Claude (no API key).

**Decisions**

- One structured call, commands run in the browser (no server tool loop).
- The schema sent to Claude has no number / length limits; the server checks and clamps instead.
- Windows and wall panels are not done by the assistant (they need a wall click); it points to the Walls tool.
- Furniture from the assistant goes on the free floor spot nearest the middle of the room; the designer moves it.

## 2026-12-09 — Phase 2 AI, Step C: 4K upscaling

**Created** (branch `feat/ai-upscale`)

- Database: table `AiJob` (+ enum `AiJobStatus`), migration `ai_jobs` applied on the Neon dev branch.
- Server: `ai/fal.service.ts` (`@fal-ai/client` 1.11.0; upload with 1-hour lifetime, queue submit / status / result, clear errors); module `ai-jobs/` — `POST /api/renders/:id/upscale`, `GET /api/ai/jobs?feature=`; pure rules in `jobs.ts`; `RendersService.readImage` / `storeDerived`.
- Shared: `upscaleTarget`, `upscaleCostUsd`, `UPSCALE_ENDPOINT`, `aiJobSchema`; `renderSettings.upscaledFrom`.
- Client: **4K** button on image tiles (Media panel), confirm with size and price, "Upscaling to 4K…" overlay, error line, "4K · AI" badge; `useAiJobs` (polls while a job runs), `useStartUpscale`.
- Tests: 266 (49 server, 187 client, 30 importer). Routes checked on a built server (port 3100). Not yet run with a real fal key.

**Decisions**

- Upscaler: fal `topaz/upscale/image/precision`, model CGI, face enhancement off ($0.08 per 4K image).
- Images and results live on fal's storage for 1 hour only.
- No webhooks: the server checks fal while the browser polls; the result is saved once.
- The watermark is upscaled with the image (no clean copy is kept).

## 2026-12-10 — Project to-do list

**Created**

- `docs/TODO.md`: one checklist from today to a finished product (unblock, v1 checks, AI checks, client inputs, real content, production readiness, client testing + launch, small improvements, Step D, other Phase 2), with an owner per item.

**Decisions**

- `docs/TODO.md` is the master to-do list; STATUS keeps the details of each item.
- PR #10 (Step C 4K upscaling) is merged into `main`; deploy still to be started by hand.

## 2026-12-10 — View outside only through windows

**Created**

- Each window draws an invisible opening mask that marks the stencil buffer; the outside panorama is drawn only there (`RoomAdditions.tsx`). Stencil switched on in the live Canvas and the Quick video renderer; `PhotorealEngine` hides `liveOnly` meshes while capturing.

**Decisions**

- The garden / city / sea panorama no longer replaces the whole background in Orbit; it shows through windows only. Photoreal still traces the full sphere (it lights the room through the windows).

## 2026-12-10 — Cloudflare R2 storage

**Created**

- `apps/server/src/storage/`: `DiskStorage` (disk / Railway Volume) and `R2Storage` (Cloudflare R2, `@aws-sdk/client-s3` 3.1176.0) behind the same `StorageService`; `byte-range.ts`; `checkKey`.
- `GET /api/renders/:id/file` answers byte ranges (206) — videos can be skipped forward / back.
- `apps/server/scripts/copy-to-r2.mjs`: copies the volume's files to R2 (count first, `--yes` to copy, skips files already there).
- Tests: `apps/server/test/storage.test.ts` (12).

**Decisions**

- Anthropic key, fal.ai and R2 (10 GB) are ready. Work goes straight to `main` (developer's choice); push only tested work.
- R2 is switched on only by `STORAGE_DRIVER=r2`, so files can be copied before the switch.
- Two buckets: `dreamstudio-dev` (local) and `dreamstudio-prod` (Railway), location Asia-Pacific, one token per bucket.
- The browser still reads files through the API (login checked); direct uploads to R2 come later.
- Deployed 2026-12-10 (commits `f28cb14`, `310c36e`, `b2634be`; includes Step C 4K upscaling). Live site still uses the volume (`Files: disk (/data)`); no pending migrations.

## 2026-12-11 — Live site switched to R2

**Created**

- Railway variables (set by the developer): `R2_*` for bucket `dreamstudio-prod`, `ANTHROPIC_API_KEY`, `FAL_KEY`, then `STORAGE_DRIVER=r2`.
- 153 files (265.8 MB) copied from the volume to R2 with `copy-to-r2.mjs`; a second run after the switch found all 153 already there.
- New SSH key `dreamstudio-laptop-2` (`~/.ssh/id_ed25519`) registered with Railway — the old key's private half was no longer on the laptop.

**Decisions**

- Switch order: variables with `STORAGE_DRIVER=disk` → deploy → copy → `STORAGE_DRIVER=r2` → deploy → copy again. No file was ever missing on the live site.
- The Railway Volume stays mounted as a backup for a few days, then it can be removed.

## 2026-12-11 — Photoreal colours like the live view

**Created**

- `render/whiteBalance.ts` (CPU ACES copy, colour averages, `whiteBalanceStep`) and `render/whiteBalanceNode.ts` (gains multiplied into the path tracer's output material before tone mapping); tests `whiteBalance.test.ts` (incl. guards for three's ACES constants and the tracer's output material) and `whiteBalanceNode.test.ts`.
- `PhotorealEngine.setScene` measures the live view's colours from the render camera; the render loop steps the gains with the auto-brightness probe. Option **"Colours like the live view"** (default on) in the Photoreal image and Video windows; videos keep the gains from the test frame.

**Decisions**

- Target = the live view's average colour (not neutral grey), so intended moods stay; red / blue stay within ½–2× of green; brightness unchanged (auto brightness does that).
- Deployed 2026-12-11 (`5226375`); the live Photoreal window shows the option. The live site already sends gzip (main JS 2.6 MB → 0.8 MB), so no compression work is needed.

## 2026-12-11 — Production security

**Created**

- `apps/server/src/common/security.ts` (headers, cross-site check, closed admin paths, client address, hosting check) and `common/rate-limit.ts` (`@nestjs/throttler` 6.8.0, per-user tracker, limits); wired in `main.ts` (`protect`), `AuthModule` (guard after `AuthGuard`), `AppModule`; `@Throttle` on imports, images, videos, AI routes, setup, user changes; health not limited.
- Better Auth: explicit 7-day sessions with daily extension, rate limit always on, 128-character password limit, clear message for removed access.
- Users: `PUT /api/users/:id/password`, `PUT /api/users/:id/access`, `active` in the list; `AuthGuard` refuses removed users. Client: "Change my password" window (key button), Users page buttons.
- Tests: `apps/server/test/security.test.ts` (13). Live check against the local server: 47 checks with temporary companies (deleted); screens checked in headless Chrome.

**Decisions**

- No JWT / refresh tokens: server sessions in an httpOnly cookie stay (can be ended at once).
- Better Auth's `/api/auth/admin/*` web endpoints closed for good (they span all companies).
- Rate limits count per signed-in user, otherwise per address.
- Library notices (cross-spawn, effect, minimatch) not reachable by users; fixed versions too new — recheck after 2026-12-14.
- Deployed 2026-12-11 (`b3961f0`). Live check: security headers incl. HSTS, `/api/auth/admin/*` 404, cross-site change 403, sign-in limit 429 on the 4th try, no hosting-settings warnings at start, new screens in the live code.

## 2026-12-11 — User guide and loading error

**Created**

- Fix: the "Loading the 3D model" box is drawn over the canvas (`EditorCanvas.tsx`; `loadProgress.ts` has a `loading` flag set by an invisible Suspense fallback). The old drei `<Html>` fallback logged a "removeChild" error on every project load. Checked in headless Chrome with a made-up DXF in a temporary company: old code 2 errors, new code 0.
- User guide for designers and admins, published as a web page: https://claude.ai/artifact/2XsvTJGx8HJTyhoRbh3wmA (three screenshots of a made-up "Demo kitchen"; temporary company deleted).

**Decisions**

- The guide is a shareable page (no document connector here); the developer shares it or prints it to PDF. Screenshots only from made-up designs.
- This network often drops the connection to the Neon dev database ("Can't reach database server"); scripts retry. Not seen on Railway.
- Deployed 2026-12-11 (`cd9d70c`, `2a6e718`): clean start (files on R2), new loading box in the live code.

## 2026-12-12 — Rebrand to Lov-it

**Created**

- Product name **Lov-it** in the UI (tab title, sign-in / setup, top bar); `components/LovitLogo.tsx` (primary / symbol / wordmark, light / dark colourways, jointless symbol under 32 px) with the brand kit's exact SVG paths (checked by script).
- `apps/client/public/`: `favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest`; `index.html` links them, `theme-color` Blueprint Navy.
- Theme (`index.css`): Manrope (`@fontsource-variable/manrope` 5.3.2, replaces Inter), accent Blueprint Navy `#1E4089` (dark editor `#6B83BA` + Night text), navy-tinted neutral scale, Paper page ground, Night-navy editor, `brand-*` colours. Sign-in panel on Night with a drafting grid; project cards flat Mist.
- Removed `lib/brandTheme.ts` (+ test): the UI no longer follows the company's brand colour. Company page wording: the colour is for videos.
- Brand kit folder `Lov-it-final-navy/` git-ignored. Docs: CLAUDE.md, README, PRODUCT, TECH-STACK (decisions), STATUS.

**Decisions**

- Rename only what users see; internal names (packages, repo, Railway, R2, Sentry, domain, browser-storage keys) keep `dreamstudio`.
- The app's look is the fixed Lov-it identity; company branding (logo, name, colour) stays data and appears beside it and in the company's images / videos.
- Signal Coral only inside the logo (brand rule); danger stays red.

## 2026-12-16 — Photoreal images match the live view

**Created**

- `apps/client/src/features/render/tracerFixes.ts` (+ `tracerFixes.test.ts`, `three-gpu-pathtracer-atlas.d.ts`) — two fixes for three-gpu-pathtracer 0.0.28:
  - `installAtlasUvFix`: the tracer copies every texture into one atlas on a quad that only has UV set 0, but read each texture's own UV set. Library materials use UV set 1, so wood, tiles and stone (and their normal / roughness maps) came out as **one flat colour**. The copy now uses UV set 0; shading still uses UV set 1.
  - `giveOwnIndexes`: parts of the same shape share one index in our GLB files; each search tree the tracer builds sorts the index in place, so earlier trees broke and **faces went missing** (e.g. a worktop's top). Every geometry now gets its own index first.
- `photoreal.ts`: uses both fixes; after capturing, removes every tangent that was not there before (the tracer left zero tangents on live meshes without UV set 0).
- Tests: 202 client (7 new). Type-check and client build pass. Checked in headless Chrome on the real GPU (WebGPU) with a temporary company, a made-up DXF kitchen and three made-up textured materials (deleted): live view and photoreal image show the same materials, sizes and faces.

**Decisions**

- Fix the library bugs in our own code with a guard test (like the white balance and the room light mask), not by patching the package.
- Headless Chrome with `--enable-unsafe-webgpu` on a `localhost` page gets the real graphics chip, so photoreal images can now be checked automatically.

## 2026-12-16 — Photoreal lighting like the live view

**Created**

- `apps/client/src/features/render/captureRules.ts` (+ test) — live-view rules the path tracer now follows while it captures the scene:
  - `letFixturesPassLight`: fixture parts don't block light (`visibleToShadowRays = false`). Before, pendant lights sat inside their bulb / globe and came out almost dark; lamps and sconces lit only up and down.
  - `hideOutsideViewWhenOutdoors`: the view-outside sphere is kept only when the camera is inside the walls with a ceiling overhead. Before, Orbit images showed the outside picture as the whole background.
- Cove lights of false ceilings: the glowing LED bar is live-only (`userData.liveOnly`); it boxed in the cove's light, so coves came out black.
- Auto brightness now aims at the **live view's brightness** (`logAverageToneMapped` of the live frame the white balance already renders) and may darken too (down to 1/8 of the designer's exposure). Before, it could only brighten, and lamp-lit rooms came out washed out (light bouncing between white walls). Dialog: "lighter or darker until it matches the live view"; the result says "darkened ×N".
- Tests: 211 client. Checked in headless Chrome on the real GPU with a temporary company and a made-up room (cove ceiling, downlight, dome + globe pendants, floor lamp, sconce, window with view outside; deleted): every light group now lights the room as in the live view; Night image darkened ×4.4 to match; Orbit image has the plain background.

**Decisions**

- Photoreal images follow the live view's rules where they differ from physics: fixtures cast no shadows, the outside view shows only through openings, brightness matches the live view. Lights inside closed cabinets stay inside in photoreal images (correct; the live view leaks them).
- Quick videos already match the live view (same renderer settings); not changed.
- Deployed 2026-12-16: `92c94cb` + `7fb36e8` pushed to `main`; Railway did not start a deploy by itself, so it was started by hand (`railway redeploy -s dreamstudio --from-source -y`) — SUCCESS. Live site checked: health OK, served code has both fixes.

## 2026-12-16 — Faster photoreal images; 4K with AI in the Photoreal window

**Created**

- Quality levels (`packages/shared/src/renders.ts`): **Fast 64** (new default; key `draft` kept for saved images), **Standard 128**, **High 512** (were Draft 64 / Standard 256 / High 1024). Settings remembered before this move from Standard to Fast once (`render/renderForm.ts`, settings version 2).
- **Use it now** while rendering (`PhotorealEngine.finishNow`): stops adding samples, removes the noise and saves (at least 16 samples per pixel; the saved settings record the samples used).
- Graphics chip ready sooner: the tracer's programs compile in the background (`asyncCompile`), and `PhotorealEngine.warmUp` compiles them on a tiny practice scene (`render/warmUpScene.ts`) 0.3 s after the window opens. New tracer fix `installTextureSlotPadding` (`tracerFixes.ts`): the tracer wrote the scene's number of textures into its programs, so every room compiled them again; the per-texture list is now padded to 256 entries.
- **Make 4K with AI** next to **Download HD** after an HD / 2K image (`render/UpscaleOffer.tsx`; the Media panel's 4K job; then Download 4K / Open 4K).
- Photoreal window: one engine shared by the warm-up and the images; Cancel during the warm-up works; a cancelled render stops at its next step.
- Tests: 216 client, 74 server, 30 importer; type-check and client build pass. Measured in headless Chrome on the real GPU (RTX 3050 Ti): HD Fast of the sample kitchen about 22 s inside / 9 s outside (Standard before: about 1.5 min / 37 s); real 4K Fast about 1.5 min / 27 s; after the warm-up the first sample comes in 0.1 s (before: 4–8 s with the page frozen). The window was checked end to end with a temporary company and a made-up room (deleted).

**Decisions**

- Fast (64 samples + noise removal) is the default for showing customers: in tests it looked like 256.
- AI 4K stays non-generative. An AI that paints the image from the 3D view is not used: it changes the design.

## 2026-12-16 — Day images came out black under a Ceiling-tool ceiling

**Created**

- `render/renderLighting.ts`: the room light (soft panel standing in for the live view's sky light) now also goes under **false ceilings from the Ceiling tool**, not only under the design's own ceiling parts (category CEIL); boards only, not the cove's live-only strip. Before, a room closed by a Ceiling-tool ceiling on the **Day** mood (all lamps off) came out black in Walk view, even brightened ×16.
- Tests: 3 new (`renderLighting.test.ts`). Checked in headless Chrome on the real GPU with a temporary company and a made-up room (deleted): without a window black → daylight (brightened ×1.8; brightness like the live view); with a window ×16 and about 4× darker than the live view → like the live view (×1.9).

## 2026-12-17 — Sharper AI 4K images

**Created**

- Photoreal window → **Make 4K with AI** now sends the image **without the logo** as lossless PNG plus the **logo layer at 4K** (`renderOutput.ts` `logoLayer`, `copyCanvas`; `UpscaleOffer` `cleanCopy`; `useStartUpscale` sends multipart).
- Server: `POST /api/renders/:id/upscale` takes optional `source` / `overlay` PNG files (sizes checked); fal returns **PNG**; `ai-jobs/upscale-image.ts` (`finishUpscaledImage`, `pngSize`, with **sharp** 0.35.6) fits the exact size, lays the logo on, and encodes once (JPEG q92 4:4:4 or PNG). The logo layer is stored at `ai-jobs/<uuid>/overlay.png` until the job ends.
- Tests: 3 new server tests (77 server, 219 client, 30 importer); type-check and client build pass. Checked with a temporary company (deleted): wrong files are refused with clear messages; the real Photoreal window sends the clean PNG + logo layer. Run through fal with the new key (see Decisions).

**Decisions**

- The final 4K file is encoded by us, not by fal (fal's JPEG has no quality setting).
- Upscaler model **High Fidelity V2**, noise smoothing off (`denoise: 0`): side-by-side test on a made-up kitchen against a real 4K render (CGI JPEG = today, CGI PNG, High Fidelity V2, Standard V2; about $0.32) — High Fidelity came closest and sharpest; Standard V2 invented detail. Full run in the app afterwards: 28 s, 3840 × 2160 JPEG 4:4:4, sharp logo (about $0.08).

## 2026-12-17 — Light editor

**Created**

- `components/editorTheme.ts`: editor look light (default) or dark, remembered in the browser (`dreamstudio.editorTheme`); `AppLayout` adds `.theme-dark` only for dark; sun / moon button in `EditorTopBar` next to Undo / Redo.
- Checked in the real app with a temporary company and a made-up room (deleted): workspace, drawers and the Photoreal window read well in light; switching back and forth works and is remembered.

**Decisions**

- Light is the default: same look as the other Lov-it pages and the brand (Paper, white, navy). Dark stays one click away.

## 2026-12-17 — Deployed

- Pushed `335eb9a`, `428c690`, `afda609`, `e06fd40` to `main`; deploy started by hand (`railway redeploy -s dreamstudio --from-source -y`) — SUCCESS. Live site checked: health OK, server starts with sharp, served code has Use it now, Make 4K with AI and the light editor.

## 2026-12-17 — Better-looking imported furniture

**Created**

- `features/furniture/litMaterials.ts`: `toLitMaterial` (Phong / Lambert / unlit Basic → lit `MeshStandardMaterial`; textures, colours, glow, sides and transparency kept), `phongRoughness` (roughness from the file's highlight size and strength), `PLAIN_ROUGHNESS` 0.7, `GLASS_ROUGHNESS` 0.08, cached `litVersion`, `sharpenTextures` (anisotropy 8).
- `modelConvert.ts` `prepareForRooms` before export: lit materials, drawn edge lines left out, creased normals (30°) where a part has none; shared materials and geometry stay shared.
- `PlacedFurniture.tsx`: furniture imported before is fixed while loading (unlit parts lit, edge lines left out); sharper textures for all furniture.
- Tests: 10 new (229 client). Checked with a made-up COLLADA side table through the real importer (before / after picture) and in the real editor with an old-style model (temporary company, deleted): lit, no lines, per-part colours work, dark in Night mood, photoreal image fine.

**Decisions**

- No metal guessing from old-style files (a wrong guess looks worse); designers can give a part a library metal.
- Furniture imported before keeps its matte look until it is imported again; unlit parts and edge lines are fixed without that.
- Deployed 2026-12-17: `c9e8ad7` pushed to `main`, deploy started by hand (`railway redeploy -s dreamstudio --from-source -y`) — SUCCESS. Live site checked: health OK, served code has the furniture fix.
