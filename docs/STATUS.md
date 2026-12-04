# Project Status

**Last updated:** 2026-12-04 (Session 14)

## Where we are

**Phase:** v1 development (local) · **Built, waiting for the developer's check:** M2 Editor · M3 Materials · M4 Lighting · M5 Furniture · M7 Videos

| Milestone                 | Status                                                                                                                                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning                  | Done                                                                                                                                                                                                                             |
| M0 — Setup + learning     | Code setup done; Three.js learning continues                                                                                                                                                                                     |
| M1 — Import               | **Done locally** — import, projects, versions, login. R2 + deployment moved to Hosting                                                                                                                                           |
| **M2 — Editor**           | **In progress** — first version built (camera modes, select, materials, undo, autosave); developer to try it                                                                                                                     |
| **M3 — Materials**        | **Built** — library, Materials page, library in the editor, remembered choices, 25 starter CC0 materials. Client's real materials to add later                                                                                   |
| **M4 — Lighting**         | **Built** — environment presets, sun with shadows, ceiling lights, LED strips, exposure; brightness levels need tuning by eye                                                                                                    |
| **M5 — Furniture**        | **Built** — model library (Furniture page), 28 starter CC0 models, place by clicking, move / turn, duplicate, remove, saved per version                                                                                          |
| **M6 — Photoreal images** | **Works** (developer checked) — saved views, path tracer + denoiser (WebGPU), HD / 2K / 4K, room light, auto brightness, watermark, images saved per project                                                                     |
| **M7 — Videos**           | **Built** — camera path through saved views, preview, MP4 (H.264), intro / outro, logo; **Quick** (live view) and **Photoreal** (path traced) looks; Company settings page                                                       |
| **M8 — Sync + launch**    | **Re-import sync built** (materials matched part by part by ID or place + size; lighting, furniture, views copied; report; manual copy). Launch part = Hosting + client testing                                                  |
| **Hosting**               | **In progress** — Railway project `dreamstudio` (Singapore, https://dreamstudio.xenoware.in) builds from branch `railway-hosting`; server also serves the client; files on a Railway Volume. Waiting for the developer's secrets |
| Phase 2 — AI features     | After v1                                                                                                                                                                                                                         |

## What works today

- `pnpm dev` starts the client (http://localhost:5173) and the server (http://localhost:3000/api).
- **Login:** first run shows a one-time setup page (company name + first admin). Then sign-in with email + password; public sign-up is off. Every page and API route requires login.
- **Users (admins):** add people with a first password and a role — **admin** (also manages users) or **designer**. Everyone only sees their own company's data.
- **Projects:** projects list + "New project" (name, customer), saved in the Neon **dev** database.
- **Project page:** import a Cabinet Vision ZIP / .vok → converted in a worker thread (≈3 s) → shown in 3D. Re-imports become versions v1, v2, v3…; failed imports are kept with their error.
- Import report (size, parts, holes, textures) and **show/hide per part category** (walls, ceiling, drill holes…).
- **Editor (M2):**
  - **Orbit** mode (outside view) and **Walk** mode (eye height 1.6 m; drag to look, W A S D / arrows to move, Shift faster); **Reset view**.
  - **Click a part** to select it (blue tint); Shift+click adds more; Esc clears. Panel shows the part type and size in mm.
  - **Change material:** materials from the imported file, 12 colour presets, or any colour, each in Matte / Satin / Gloss. "Select all parts with this material", "Reset to the original material".
  - **Undo / redo** (buttons, Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z).
  - **Saved automatically** per version (≈1 s after a change); status shown in the toolbar.
- **Material library (M3):**
  - **Materials page** (everyone browses; admins add / edit / archive): name, category, real size of one image (mm), colour, roughness, metal, colour / normal / roughness images, **source + licence (required)**.
  - **Library in the editor:** search + category filter; library materials show at their **real size** (texture coordinates in metres, worked out in the browser — also for designs imported earlier).
  - **Remembered choices:** "Always use _X_ for _Cabinet Vision material Y_ — in every project"; shown as "Remembered choice", with "Forget".
  - **25 starter materials** (CC0, ambientCG) in the library for testing.
- **Lighting (M4)** — toolbar **Lighting** button opens the panel:
  - **Environment:** Studio / Daylight / Evening / Night + brightness.
  - **Sun:** on/off, time of day (sets height and warm/white colour), direction, strength; **shadows** on/off. **Exposure** slider.
  - **Ceiling lights:** "Add ceiling light" (room centre) or "Add lights across the ceiling" (grid, ~1.5 m apart). Brightness in **lumens**, beam angle, colour temperature (warm ↔ cool), position; drag the **arrows** in the 3D view (Orbit mode); click the glowing disc to select; Delete key removes.
  - **LED strips:** select wall cabinets → "Add LED strip under selected parts" (placed under each part, along its long side). Brightness in lm/m, length, turn, colour temperature.
  - Undo / redo and autosave include lighting; a slider drag is one undo step.
- **Furniture (M5):**
  - **Furniture page** (everyone browses; admins add / edit / archive): GLB file, preview image, name, category, **source + licence (required)**; size (W × H × D mm) is measured from the file.
  - **28 starter models** (CC0, Poly Haven) for testing: chairs, bar stool, sofas, tables, cabinets, bed, lamps, ceiling fan, plants, vases, books, kitchenware.
  - **In the editor:** toolbar **Furniture** button → library with search + categories → pick a model → **click where it should go** (on floors, counters and tables; clicking a wall puts it on the floor in front). Esc cancels.
  - Click placed furniture to select it (blue box). **Move** (drag over the floor) or **Turn** (15° steps) with the handle in Orbit mode; ⟲ / ⟳ 90°, exact angle, height above floor; **Duplicate** (Ctrl+D, placed beside it), **Remove** (Delete).
  - Undo / redo and autosave include furniture.
- **Photoreal images (M6):**
  - **Views** (toolbar): "Save current view", go to a view (switches Orbit / Walk and the ceiling), rename, delete. Saved per version, with undo.
  - **Photoreal image** button → window: view (current or saved), size **HD / 2K / 4K**, shape **wide / square / portrait**, quality **Draft / Standard / High** (64 / 256 / 1024 samples), JPEG or PNG, **remove noise**, **company name watermark**. Live progress with time left; Cancel.
  - Rendered on the designer's graphics chip (path tracing on **WebGPU**, then **Open Image Denoise**). Light helpers and selection colours are hidden; the live view pauses meanwhile.
  - **Download** right away; every image is also **saved to the project** — "Images and videos" list on the project page (open full size, download, delete).
  - **Room light** and **Auto brightness** (on by default) keep closed rooms from coming out dark.
- **Company page (admins):** company name, **brand colour**, **logo** (PNG / JPG / WebP), intro line and outro line, with a live preview of the video intro. Images and videos put the logo in the corner (company name when there is no logo).
- **Walkthrough videos (M7, Quick):** toolbar **Video** → choose saved views in order (at least two), seconds per move, size HD / 2K / 4K, shape wide / square / portrait, intro, outro, logo in the corner. **Preview** plays it in the window; **Make video** records every frame (30 per second) and saves an **MP4 (H.264)** — download it, and it is saved to the project's list.
- **COLLADA (client's standard export):** "Choose export folder (COLLADA)" uploads the folder Cabinet Vision wrote (the `.dae` + `images/`): the browser packs it into a ZIP with all textures. A loose `.dae` is accepted too (textures grey, with a warning). Checked with the sample kitchen: folder 12 / 12 textures, same 2318 parts and size as the `.vok`.
- **3D DXF import:** projects can be imported as a Cabinet Vision 3D DXF (in addition to ZIP / .vok). Parts come from the polyface meshes, materials from the layer names (e.g. `18mm - 6467 SF / 16mm MR / 6467 SF`); connectors (minifix, dowels) and "Ignore this plate" are hidden; hinges, banding, boards and walls are categories. No textures — decors come from the library by code. The gowtham DXF imports in about 2 s (1457 parts, 3.12 × 2.40 × 2.12 m).
- **Decor codes:** library materials have a **decor code** and **brand**; a part whose Cabinet Vision material or DXF layer contains the code (e.g. "6467 SF") shows that material automatically ("Matched by decor code" in the part panel). Remembered choices still win.
- **Catalogue import:** Materials page → **Add many from a catalogue**: pick many decor images; code and name come from the file names ("6467 SF - Walnut Natural.jpg"); brand, category, sheet size (1220 × 2440 mm), source and licence once for all; big images are shrunk to 2048 px; codes already in the library are skipped.
- **Re-import sync (M8):** importing a new version of a design carries the work of the newest earlier version over automatically — material choices follow their parts (matched by Cabinet Vision ID, or by type + place + size, or as moved parts), file materials are found again by name, lighting / furniture / views are copied. The project page shows "Carried over from vN: X of Y parts matched, new / removed parts". **Copy work** copies another version's work into the shown version (replaces its work).
  - **Look:** **Quick** (live view, about a minute) or **Photoreal** (every frame path traced + noise removal; frame quality Draft 16 / Standard 48 / High 128 samples; room light; auto brightness measured once on a test frame and kept for the whole video; about 1–5 s per frame). Preview always uses the quick look.
- Importer command line: `node packages/importer/dist/cli.js <file.vok>` → GLB + report.
- `pnpm build`, `pnpm typecheck`, and `pnpm test` (74 tests: 8 importer incl. sample kitchen + glTF validator, 66 client) pass.

## Next steps (in order)

- **Hosting (Session 14) — developer:**
  1. Neon: create a branch `staging` (schema only if offered); copy its **pooled** connection string.
  2. Railway → project `dreamstudio` → service → Variables: add `DATABASE_URL` (staging) and `BETTER_AUTH_SECRET` (new random, 32+ characters). Railway redeploys; migrations run before start.
  3. Cloudflare DNS for `xenoware.in` (DNS only / grey cloud): CNAME `dreamstudio` → `lplebn51.up.railway.app`; TXT `_railway-verify.dreamstudio` → the value shown in Railway (service → Settings → Networking). Delete the old `euc` CNAME.
  4. Open https://dreamstudio.xenoware.in (or the Railway address) → setup page (company + first admin).
  5. Starter materials / furniture: run the seed scripts once on Railway (`railway ssh`, then in `apps/server`: `node scripts/seed-ambientcg.mjs`, `node scripts/seed-polyhaven.mjs`) — or add the client's own.
  6. When happy: merge `railway-hosting` into `main` and switch the Railway branch to `main`.
  - **Sentry (Session 14):** code on branch `feat/sentry` (PR). Developer: create a Sentry **organization token** (Sentry → Settings → Auth Tokens) and add it in Railway as `SENTRY_AUTH_TOKEN` (source maps); merge the PR; deploy. `SENTRY_DSN` / `VITE_SENTRY_DSN` are already set in Railway. Verified locally: server and browser test errors arrived in Sentry with readable stack traces.
  - Note: some networks (e.g. the developer's current one) block outgoing port 5432, so the **local** server cannot reach Neon (sign-in / setup give 500, `/api/health` works). Use another network, or the Railway address.
  - Later: gzip responses (JS bundle ≈ 3 MB, ≈ 0.9 MB gzipped), R2 or a Railway Bucket for files, Cloudflare Pages + custom domain.

0. **Developer:** restart `pnpm dev` (new packages), then try M2–M6 in **Chrome or Edge**. Report what looks or feels wrong — especially **light brightness** (`LUMEN_SCALE` in `apps/client/src/features/editor/lighting.ts`), furniture placing, and **photoreal images**: does the first image finish, how long does HD / Standard take, does it look like the live view (brightness, colours, textures)?
   - **Try M7:** fill in the Company page (any logo for now), save 2–3 views, then toolbar **Video** → Preview → Make video (HD). Check: smooth movement, intro / outro, file plays in Windows and on a phone.
   - **Try Photoreal video:** Video → Look **Photoreal**, Draft, HD, 2–3 views with 2–3 s per move — note the time per frame and whether the picture flickers.
   - **Ask the client (Session 11):** (1) Can designers export **ZIP / .vok** (best) or is **DXF** their usual export? (2) Which brand / catalogue are decor codes **5375 TRC, 6467 SF, 2201 SF, 3041** from, and what do TRC / SF mean? (The Merino and Greenlam PDFs use other codes.) (3) Can they get **high-resolution decor images** (JPG, 2000 px+) named by code from their suppliers, with permission to use them in the app? (4) Which layers to hide (connectors, `Ignore_this_plate`, hinges?).
   - **Try DXF + decors:** import `dummy/gowtham dxf.dxf` into a project; on the Materials page add a decor with code `6467 SF` (any wood image) — the boards with that layer show it automatically.
   - **Try M8 sync:** in a project with saved work, import the same (or an updated) Cabinet Vision file again → the new version opens with your materials, lights, furniture and views, and "From earlier versions" shows what carried over. Older versions: use **Copy work**.
   - **Next: Hosting** (Cloudflare R2 storage, direct uploads, deployment on Cloudflare Pages + Railway + Neon staging) so the client can test online — the "launch" part of M8. Client logo and brand colours still to come (Company page).
   - **M5:** library has **28 free CC0 models from Poly Haven** for testing (`pnpm --filter @dreamstudio/server seed:furniture`; 1k textures, 52 MB on disk). Later: the client's own models (purchased packs whose licence allows web apps). Possible M5 follow-ups after feedback: snap against walls and cabinets, change a model's materials.
   - **M3:** library has **25 free CC0 materials from ambientCG** for testing (`pnpm --filter @dreamstudio/server seed:materials`; 1K images, 56 MB on disk). Later: add the client's real materials (supplier decors) on the Materials page. Real sizes come from ambientCG when known, else a default per category — check them on the Materials page.
   - Possible next M2 work after feedback: faster drawing (merge parts per material in the browser) if the view feels slow; walls you cannot walk through; rotate wood grain 90°.
   - Working plan: build and test everything **locally** (files on local disk, database = Neon **dev** branch).
   - **Hosting (postponed by the developer, 2026-11-30):** Cloudflare R2 storage + private test deployment (Cloudflare Pages + Railway + Neon staging branch). Do it before the client tests the app. Empty `R2_…` lines are ready in `apps/server/.env`.
1. **Developer (done — "everything works"):** imported the sample kitchen in the app. Still to look at closely:
   - Do hidden categories (drill holes, bores, dado grooves) look right to hide?
   - Do textures look right (wood grain direction, tile and paint scale)? Is glass see-through?
   - Large rectangular holes kept in `LU`, `RU`, `TO`, `DE` panels — real openings or not?
2. **Client:** more sample projects, plus **the same design exported twice** (after reopening Cabinet Vision) to test whether part IDs stay the same — needed for re-import sync.
3. **Client:** meaning of the category codes (`SL`, `FT`, `UB`, `TO`, `AS`, `RU`, `LU`, `DE`, `BT`, `BO`, `LF`, `RF`, `CT`, `S_DSLAB`, `S_DOOR`, `CHROME`).
4. **Developer:** update Node.js to the latest 24.x; first git commit; keep learning Three.js.

## UI redesign (Session 13, merged into `main`)

- Professional look: Inter font, icons, brand-coloured accent (from the Company page), new top bar (company logo / name, icon navigation, user avatar), split-screen sign-in, project cards with search, page headers and empty states on every library page, avatars and role badges on Users.
- **Dark editor**: dark sidebar with tabs (Design · Parts · Media · Info), floating icon toolbar (Orbit, Walk, start view, Views, undo / redo, Lighting, Furniture), accent **Photoreal image** button, Video, save status; dark side panels and dialogs.
- Checked with screenshots in headless Chrome (login, projects, materials, company, editor, lighting panel, photoreal dialog). Merged into `main` (`397be1a`) on 2026-11-30 for the client demo.

## Client files received (2026-11-30, in `dummy/` — git-ignored)

- **Project `gowtham dxf.dxf`** (20 MB): a **DXF**, not the ZIP / .vok the importer reads. 1671 polyface meshes, no units in the header (sizes fit **inches**, Z up: about 3.1 × 2.1 × 2.4 m — a furniture unit, no room), no materials or textures. **Layer names carry the board build-up and decor codes**, e.g. `18mm - 6467 SF / 16mm MR / 6467 SF`, `27mm - 5375 TRC / 25mm MR / 5375 TRC`, banding `0.8 X 22mm - 3041`; hardware layers (minifix, dowels, Sensys hinge) and `Ignore_this_plate`.
- **Catalogues** (9 PDFs, 160 MB): Greenlam (Greenply) Edition 2023-25 and 8 Merino catalogues (Laminates Play, FABWood, MR+, Feather Touch, Grande, Acrolam, Senses, Sampada). Merino codes are **5 digits + finish** (e.g. `44722 FT`); the DXF codes (`5375 TRC`, `6467 SF`, `2201 SF`, `3041`) and the first kitchen's (`8355 Sf`) are **4 digits** and do not appear in these catalogues. Usable pictures: about 55 full-sheet decor scans at 600 × 1200 px (Merino); most other swatches are small chips (under 500 px; Greenlam mostly under 200 px) — too small for close-up renders. Decor codes sit in the page text next to the pictures, not in the pictures' data.

## Waiting on

| Item                                      | From               | Needed by |
| ----------------------------------------- | ------------------ | --------- |
| More sample projects                      | Client             | M1        |
| Same design exported twice (part-ID test) | Client             | M1 / M8   |
| Meaning of category codes                 | Client             | M2        |
| Most-used materials                       | Client             | M3        |
| Company logo and brand colours            | Client             | M7        |
| Final product name                        | Developer / client | Launch    |

## Known issues and warnings

- Imports are stored on the local disk (`apps/server/.data/`) — fine locally; must move to R2 before hosting (Railway servers do not keep files). Conversion runs in a worker thread; the upload request waits for it (≈3 s).
- The GLB still includes hidden manufacturing parts (for visual checking) — switch off once the rules are confirmed.
- Part IDs may change between exports (they look like memory addresses). Re-import sync does not depend on them: parts are also matched by type + place + size (±1.5 mm), and moved parts by type + size + material. The client's double-export test will show how often IDs match.
- Client bundle is ~1.2 MB because of Three.js → split into smaller chunks later.
- Users cannot change their own password yet, and there is no "forgot password" (needs email sending) — admins set first passwords. Add later.
- Production login across two domains (Cloudflare Pages + Railway) needs same-site cookies: plan is to route `/api` through the client's domain (proxy) in the test deployment.
- Two people editing the same version at once: the last save wins.
- Walk mode has no walls yet (you can walk through them).
- Real-size texture coordinates use a box projection: upright faces have "up" as texture up; on horizontal faces (countertops, shelves) the grain direction cannot be chosen yet. Curved parts (handles) may show seams.
- Texture images are stored as uploaded (no resizing yet) — keep them ≤ 2048 px for speed.
- Library materials are stored on the local disk (`apps/server/.data/materials/`) until Hosting (R2).
- Furniture files are on the local disk too (`apps/server/.data/furniture/`) until Hosting (R2).
- Rendered images and videos are on the local disk too (`apps/server/.data/renders/`, logos in `.data/company/`) until Hosting (R2).
- Video uploads (up to 300 MB) pass through the server's memory; with Hosting they should go straight to R2 (signed upload URL).
- Quick videos use the first view's ceiling setting for the whole video; the camera may pass through walls if two views are on different sides of one (add a view in between). Videos have no sound. The project list opens a video in a new tab (seeking may not work until files come from R2).
- **Photoreal images:** the developer's first try (2026-11-30) showed WebGPU works on their computer but stopped at the environment step (a library helper needs a shader piece removed in Three.js 0.187) — replaced with our own converter; next try is the real test. Images need WebGPU (Chrome / Edge); other browsers show a message.
- Photoreal images are physically lit: a closed room (walk view, ceiling shown) only gets light through openings. **Room light** + **Auto brightness** (on by default) keep images from coming out dark; their strength (`ROOM_LIGHT_RADIANCE` in `renderLighting.ts`) still needs tuning by eye. Real interiors also need enough ceiling lights.
- Photoreal images: very bright small lights may leave a few bright dots at Draft quality. Glass and hidden parts follow the live view's visibility settings.
- Furniture does not snap to walls or cabinets yet and can overlap them; the move handle works in Orbit mode only (in Walk mode use the panel).
- Furniture keeps the materials of its model file (cannot be changed yet). Poly Haven's starter models are mostly classic / rustic in style — the client's own models come later.
- Re-import sync copies furniture, lights and views as they are (room coordinates): if the room itself moved or changed size a lot, check their positions. Parts that changed size count as new parts (original material).
- **Lighting is real-time only** (no light bouncing between surfaces): rooms are lit by the environment preset; exact light and shadows come with photoreal images (M6). Only the sun casts shadows (ceiling lights and LED strips do not, for speed). LED strips light through cabinets above them (area lights have no shadows).
- Brightness of ceiling lights and LED strips uses a scale factor (`LUMEN_SCALE = 0.04`) chosen without seeing the result — may need adjusting by eye.
- Light helpers (glowing discs / bars) are visible in the live view; they are hidden in photoreal images.
- Imports uploaded before the database (in `apps/server/.data/imports/`) are not in any project — safe to delete.
- Node 24.13 → `@nestjs/schematics` engine warning. Fix: update Node.
- Git: first commit `560212e` (2026-11-30, before the client demo) on `main`, local only — no GitHub backup yet.

## Accounts

| Account                | Status                                         | Needed for                            |
| ---------------------- | ---------------------------------------------- | ------------------------------------- |
| Railway Hobby          | Developer has it                               | Server (Hosting phase)                |
| Neon                   | Developer has it, connected (dev branch + MCP) | Database                              |
| Cloudflare (R2, Pages) | Developer has it                               | File storage + client (Hosting phase) |
| GitHub                 | Not created / unknown                          | Code backup                           |
| Anthropic, fal.ai      | Not needed yet                                 | Phase 2 (AI)                          |
