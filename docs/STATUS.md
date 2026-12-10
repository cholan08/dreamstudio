# Project Status

**Last updated:** 2026-12-10 (master to-do list: [TODO.md](TODO.md))

## Where we are

**Phase:** v1 development · **online for testing** at https://dreamstudio.xenoware.in · **Built, waiting for the developer's check:** M2 Editor · M3 Materials · M4 Lighting · M5 Furniture · M7 Videos · **Session 15: new 3D workspace + the client's feedback list** (merged into `main`, PR #5, 2026-12-07; deployed)

| Milestone                 | Status                                                                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning                  | Done                                                                                                                                                                                                                                                        |
| M0 — Setup + learning     | Code setup done; Three.js learning continues                                                                                                                                                                                                                |
| M1 — Import               | **Done locally** — import, projects, versions, login. R2 + deployment moved to Hosting                                                                                                                                                                      |
| **M2 — Editor**           | **In progress** — first version built (camera modes, select, materials, undo, autosave); developer to try it                                                                                                                                                |
| **M3 — Materials**        | **Built** — library, Materials page, library in the editor, remembered choices, 25 starter CC0 materials. Client's real materials to add later                                                                                                              |
| **M4 — Lighting**         | **Built** — environment presets, sun with shadows, ceiling lights, LED strips, exposure. **Session 15:** moods, switches + dimmers, 8 fixtures, cabinet lighting in one click, colour LEDs; brightness needs tuning by eye                                  |
| **M5 — Furniture**        | **Built** — model library (Furniture page), 28 starter CC0 models, place by clicking, move / turn, duplicate, remove, saved per version                                                                                                                     |
| **M6 — Photoreal images** | **Works** (developer checked) — saved views, path tracer + denoiser (WebGPU), HD / 2K / 4K, room light, auto brightness, watermark, images saved per project                                                                                                |
| **M7 — Videos**           | **Built** — camera path through saved views, preview, MP4 (H.264), intro / outro, logo; **Quick** (live view) and **Photoreal** (path traced) looks; Company settings page                                                                                  |
| **M8 — Sync + launch**    | **Re-import sync built** (materials matched part by part by ID or place + size; lighting, furniture, views copied; report; manual copy). Launch part = Hosting + client testing                                                                             |
| **Hosting**               | **Live** — https://dreamstudio.xenoware.in, Railway (Singapore) builds `main`; server also serves the client; files on a Railway Volume; Sentry on (with browser source maps); starter materials + furniture added                                          |
| **Client feedback (S15)** | **Built**, merged into `main` (PR #5) and deployed — new workspace, whole-cabinet selection, doors open / close, false ceilings, windows + outside view, wall panels, furniture editing, 3D Warehouse import, COLLADA import fixes                          |
| **Phase 2 — AI features** | **Step 0 + A built**, merged (PR #7) and deployed 2026-12-09 — AI switch, monthly limit, usage; Match with AI. **Step B design assistant** merged (PR #9) and deployed. **Step C 4K upscaling** merged (PR #10), deploy pending. Needs `ANTHROPIC_API_KEY`, `FAL_KEY` |

## What works today

### New in Session 15 (merged into `main`) — from the client's feedback list

- **Workspace** (our own design): top bar (back, project, **version switcher**, undo / redo, save status, **Present**, Video, Photoreal image) · **tool rail** on the left, the active tool marked in the accent colour (Select, Materials, Furniture, Ceiling, Walls, Lighting, Views, Media, Project; keys 1–7) · the tool's **drawer** beside it (click the tool again to fold it away) · **inspector** on the right for whatever is selected · **camera dock** at the bottom (Orbit, Walk, **Top**, start view, zoom − / +) with a **line of instructions** for the current situation · **Keys** window (all shortcuts, also `?`).
- **Selecting:** click = one part · **Ctrl+click = the whole cabinet** · Shift+click = add / remove · **Ctrl+A** = everything visible. Select drawer: **Base units, Wall units, base / wall doors, base / wall bodies, Handles, Countertops, Appliances, Walls, Floor**. Inspector of a cabinet: "Only doors / body / handles" chips. Sample kitchen: 25 units found (10 base, 9 wall, 4 appliances, 2 countertops).
- **Doors open / close** (with their handles): double-click a door, **O**, the inspector button, or Open all / Close all. Hinge side from the handle; a handle at the bottom middle of a wall cabinet = flap; at the top middle of a low front = drawer. 38 doors in the sample kitchen. Live only (not saved), but photoreal images and videos show them as they are.
- **Materials drawer:** library (search name, decor code, brand), the design's own materials, colours — **click** to give the selection a material, or **drag** onto any part.
- **Furniture:** drag a model from the drawer into the room (or click, then click); **drag a selected piece straight across the floor**; move handle with all arrows (red / blue = floor, green = up), also in **Walk** mode; **size %**; **change each material of the model** (colour or library material); Delete / Duplicate buttons on the inspector and in the "In this room" list.
- **Add a 3D model (admins), incl. 3D Warehouse:** Furniture drawer or Furniture page → **Add model** → "3D Warehouse" (steps + link: download **Collada File**, paste the page address, drop the ZIP) or "A file" (GLB, glTF, COLLADA .dae / .zip, OBJ + MTL, FBX). Converted to GLB **in the browser**, size corrected (inches / centimetres), preview picture made, name and category guessed; source + licence filled in for 3D Warehouse. SketchUp `.skp` cannot be read (download COLLADA instead).
- **False ceilings (Ceiling tool):** templates **Flat**, **Border with cove light**, **Two-step tray**, **Wooden slats** → click in the room (or drag in). Board ceilings fill the room **between the walls** — or only its free part when another ceiling covers the rest; a template clicked **on a ceiling** changes that ceiling (never two on top of each other — that drew flickering stripes, fixed 2026-12-05); inspector: template, width, depth, drop, border / slat width, gap, **Fit to room**, finish (colour or library material), **cove light** (on / off, lm/m, colour temperature). From outside (Orbit) they show see-through while being edited; in Walk they are solid.
- **Walls tool:** **windows** (Casement, Sliding, Picture window, French door) → click a wall: the **opening is cut into the wall** (three-bvh-csg), frame, panes, glass, inside sill; slide along the wall / up and down; width, height, height above floor, panes, frame finish, Turn around. **Wall panels** (Flat, Fluted, Wooden slats, Wainscoting) → click a wall; width, height, height above floor, finish; Ctrl+D copies one along the wall. **View outside:** Garden, City, Sea, Hills, Evening, Night (CC0 panoramas from Poly Haven in `apps/client/public/outside/`), turn, brightness — a glowing sphere around the room, so it also lights photoreal images. The first window switches it on (Garden).
- **Present mode** (P): full screen, only the room; saved views as buttons, Walk in / Outside view, Open / Close doors, **Lights** (moods + switches + dimmers, live in front of the customer), Exit (Esc).
- **Lighting tool** (redone, later in Session 15):
  - **Mood** — one click: **Morning**, **Day** (sun, lights off), **Evening** (sunset, warm lights on, ceiling at 60 %), **Night** (dark sky, every light on). Sets sky, sun, exposure, switches and the view outside (evening / night panoramas; the chosen daytime one comes back).
  - **Switches** — one per group: Ceiling lights, Pendants, Cove lights, Wall lights, Lamps, Under wall units, Above wall units, Inside cabinets, Toe-kick; on / off + dimmer. Saved with the version.
  - **Add a light** — Round / Square downlight, Surface spot, Track spots, Pendant, Wall light, Floor lamp, Table lamp: click in the room or drag in. Ceiling lights go under a false ceiling where there is one; a click on a wall puts them just inside it. Wall lights go on the clicked wall at that height.
  - **Cabinet lighting** — **Light this room for me** (downlights about 1.5 m apart, LED under every wall unit, toe-kick LED under every base unit, cove lights on), or one kind at a time: Under / Above wall units, Toe-kick, Inside selected cabinets (Ctrl+click them first).
  - **Inspector** for a light: style (pendant dome / globe / cone / drum, wall up-down / sconce, floor / table lamp, LED under / above / inside / toe-kick), size, height, shade colour, track length / spots / aim, beam, brightness, its group's switch, **Warm / Neutral / Cool** or a **colour LED** (8 colours or any). Cove lights of false ceilings get colours too.
  - Live-view lights no longer shine through walls onto the outside (e.g. the floor's edge). Opaque pendant shades light downward only.
  - Checked in headless Chrome (test company deleted): Light this room for me (9 downlights, 9 under-cabinet, 10 toe-kick strips in the sample kitchen), Night / Evening, switches and dimmers (also in Present mode), pendant, track, wall light, floor lamp, blue LED.
- **Zoom:** scroll zooms **towards the mouse pointer** (Orbit); in Walk the wheel steps forward / back; − / + buttons.
- **Loading:** progress bar while the 3D model downloads; import shows **Read → Pack → Upload % → Convert**.
- **COLLADA import (#18):** the export folder can be **dropped** onto the import panel (or chosen); only the pictures the design uses are packed; **missing pictures are listed before upload**; several `.dae` in a folder → choose one; a loose `.dae` gets a clear warning ("Choose the folder" / "Import without pictures"). Server: **BMP and TGA** textures are converted to PNG; unreadable ones (TIFF, GIF) are named in a warning; a missing texture shows the material's stored colour where Cabinet Vision gives one. After an import with problems, a **notice** appears over the 3D view (not only in the report).
- Re-import sync also copies **ceilings, windows, wall panels and the view outside** (shown in "From earlier versions").
- Checked end to end in headless Chrome with a temporary test company (deleted afterwards): import, Ctrl+click, doors, ceiling (Orbit + Walk, cove light), window cut + garden view, 3D Warehouse-style COLLADA table (inches, Z up, texture) → library → placed → dragged → material changed, base-unit doors recoloured, loose `.dae` warning + notice, re-import sync, present mode, shortcuts, wall panel.
- Tests: **198** (169 client, 29 importer); type-check and client build pass.

### Before Session 15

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
- **COLLADA (client's standard export):** "Choose export folder (COLLADA)" uploads the folder Cabinet Vision wrote (the `.dae` + `images/`): the browser packs it into a ZIP with all textures. A loose `.dae` is accepted too (no textures, with a warning — improved in Session 15). Checked with the sample kitchen: folder 12 / 12 textures, same 2318 parts and size as the `.vok`.
- **3D DXF import:** projects can be imported as a Cabinet Vision 3D DXF (in addition to ZIP / .vok). Parts come from the polyface meshes, materials from the layer names (e.g. `18mm - 6467 SF / 16mm MR / 6467 SF`); connectors (minifix, dowels) and "Ignore this plate" are hidden; hinges, banding, boards and walls are categories. No textures — decors come from the library by code. The gowtham DXF imports in about 2 s (1457 parts, 3.12 × 2.40 × 2.12 m).
- **Decor codes:** library materials have a **decor code** and **brand**; a part whose Cabinet Vision material or DXF layer contains the code (e.g. "6467 SF") shows that material automatically ("Matched by decor code" in the part panel). Remembered choices still win.
- **Catalogue import:** Materials page → **Add many from a catalogue**: pick many decor images; code and name come from the file names ("6467 SF - Walnut Natural.jpg"); brand, category, sheet size (1220 × 2440 mm), source and licence once for all; big images are shrunk to 2048 px; codes already in the library are skipped.
- **Re-import sync (M8):** importing a new version of a design carries the work of the newest earlier version over automatically — material choices follow their parts (matched by Cabinet Vision ID, or by type + place + size, or as moved parts), file materials are found again by name, lighting / furniture / views are copied. The project page shows "Carried over from vN: X of Y parts matched, new / removed parts". **Copy work** copies another version's work into the shown version (replaces its work).
  - **Look:** **Quick** (live view, about a minute) or **Photoreal** (every frame path traced + noise removal; frame quality Draft 16 / Standard 48 / High 128 samples; room light; auto brightness measured once on a test frame and kept for the whole video; about 1–5 s per frame). Preview always uses the quick look.
- Importer command line: `node packages/importer/dist/cli.js <file.vok>` → GLB + report.
- `pnpm build`, `pnpm typecheck`, and `pnpm test` (74 tests: 8 importer incl. sample kitchen + glTF validator, 66 client) pass.

## Next steps (in order)

- **Master checklist for finishing the project: [TODO.md](TODO.md)** (2026-12-10). The items below give the details.

- **Grok test mode (2026-12-08, local only):** until there is a Claude key, the developer can test AI features with Grok: add `AI_TEST_PROVIDER=grok`, `XAI_API_KEY=…` (and optionally `XAI_MODEL=grok-4.7`) to `apps/server/.env`, restart `pnpm dev`. The Company page and the Match window then say "Test mode". **Only with test designs — not the client's projects** (the client agreed to Anthropic / fal.ai, not xAI). Ignored on Railway.
- **Phase 2 AI — Step C 4K upscaling built (2026-12-09), merged into `main` (PR #10); deploy by hand until the Railway GitHub App is installed:** project → **Media** → hover an HD / 2K image → **4K**: confirms the size and price (about **$0.08**), then fal.ai's Topaz "precision" upscaler (non-generative, CGI model, face enhancement off) makes a 3840 × 2160 copy; the tile shows "Upscaling to 4K…" and the new image appears with a "4K · AI" badge (the original stays; the watermark is upscaled with it). Images go to fal only for this and are deleted there after 1 hour. Migration `ai_jobs` applied on the dev branch (staging gets it on deploy). **Not yet tried with a real fal key.** **fal account (2026-12-09):** $10 credit bought, but fal locked the new account ("locked by fal", manual lock) — emailed support@fal.ai, waiting. If fal will not unlock, ask for a refund; another upscaler needs the client's OK first (they agreed to Anthropic + fal.ai only). **Developer:** create a fal.ai account (fal.ai → Keys), put `FAL_KEY` in `apps/server/.env` (and later Railway), restart `pnpm dev`, upscale one HD image; check the result, the time it took, and the cost on the Company page. Next: **Step D creators** (material / 3D model from a photo).
- **Phase 2 AI — Step B design assistant built (2026-12-09), merged (PR #9) and deployed:** project → **Assistant** tool (key 8; hidden while AI is off) → type e.g. "make the base unit doors dark walnut", "evening mood, pendants at 40 %", "LED under the wall units", "add a plant". Claude answers with a short reply and commands (materials / colours of cabinet groups or the selection, moods, switches, light layout, cabinet LEDs, false ceilings, view outside, furniture on a free floor spot); they run as **one undo step** (Undo button on the answer). Each result shows done / skipped with a reason. **Not yet tried with the real Claude** (no API key) — checked with tests and a route check. **Developer:** with `ANTHROPIC_API_KEY` set, try ~10 requests on a test design; note the answer time (effort is `medium`; `low` may be fast enough) and the cost on the Company page. Next: **Step C 4K upscaling** (needs a fal.ai account).
- **Phase 2 AI — Step A material matching built (2026-12-08, same branch, not merged):** project → **Materials** tool → "From this design" → **Match with AI**: Claude suggests a library material for every design material without a match yet (name + texture picture; decor-code matches and remembered choices are skipped). Each row: Accept (= remembered choice, in every project), pick another, or Skip; "Accept all Same decor". Suggestions are stored per version and marked out of date when the library changes. Migration `ai_material_suggestions` applied on the dev branch. **Not yet tried with the real Claude** (no API key yet) — checked with a stand-in. **Developer:** add `ANTHROPIC_API_KEY` to `apps/server/.env`, restart `pnpm dev`, open a project → Materials → Match with AI → Find matches; check the suggestions and the cost on the Company page. Next: **Step B design assistant**.
- **Phase 2 AI — Step 0 foundation built (2026-12-08, branch `feat/ai-foundation`, not merged):** Company page → **AI features** card (on / off, monthly limit in US $, this month's use per feature + latest uses; designers see the use, only admins change it). Server: `apps/server/src/ai/` (switch + limit checks, usage records, Claude client). Database migration `ai_foundation` applied on the Neon **dev** branch (staging / production get it on deploy). **Developer:** (1) restart `pnpm dev` (new packages `@anthropic-ai/sdk`, `vitest`); (2) create an Anthropic Console account + API key and put it in `apps/server/.env` and Railway as `ANTHROPIC_API_KEY` (never in the chat); (3) look at the Company page. Next: **Step A material matching**.
- **Phase 2 AI — plan approved (2026-12-08):** [AI-PLAN.md](AI-PLAN.md). Order: Step 0 foundation (company AI switch, monthly limit, usage records) → A material matching → B design assistant → C 4K upscaling → D creators for admins. Starts when the developer says so. Before Step 0: the developer creates an Anthropic Console account (API key) and, before Step C, a fal.ai account; keys go into Railway variables `ANTHROPIC_API_KEY`, `FAL_KEY`. AI-PLAN.md Part 1 also lists everything still open in v1.
- **Session 15 — developer:**
  1. **Restart `pnpm dev`** — new packages (`@sentry/*` from GitHub's `main`, `three-bvh-csg`). Local `main` was fast-forwarded to GitHub (Session 14 work) before this session.
  2. Try the new workspace (on `main`, also live) in Chrome / Edge with the client's real kitchen: Ctrl+click a cabinet, Select groups, doors (hinge sides right?), ceiling templates in Walk mode, a window and a wall panel, the view outside, Add model → 3D Warehouse (a real download), Present mode.
  3. **Photoreal image + video** with a window, a false ceiling and the view outside (not testable in headless Chrome — no WebGPU): does the outside view light the room, is the glass right, does the cove light glow?
  4. **Lighting:** Lighting tool → **Light this room for me**, then each mood, the switches / dimmers, a pendant over the island, a wall light, a colour LED; Present → **Lights**. Then a **Night photoreal image**: are the downlights, pendants and LED strips about as bright as in the live view? If not, tune `LUMEN_SCALE` (`apps/client/src/features/editor/lighting.ts`).
  5. **#18:** ask the client for **the COLLADA export folder that "did not read correctly"** (copy it into `samples/`). The sample kitchen reads correctly; the "raw" look comes from importing the `.dae` without its images folder — now warned before and after upload.
  6. ~~Open the pull request~~ — done: PR #5 merged into `main` on 2026-12-07; Railway deployed it (deploy succeeded 21:22, site answers).
- **Hosting — done (Sessions 14–15):** PRs #1–#5 merged into `main`; Railway builds `main`; secrets, DNS, setup page and Sentry (incl. browser source maps) are done. Merges do **not** deploy by themselves until the developer installs the **Railway GitHub App** on `cholan08/dreamstudio` (as `cholan08`: https://github.com/apps/railway-app; status was `NO_INSTALLATION` on 2026-12-07) — until then deploy by hand with `railway redeploy --from-source -y`.
  - **Starter libraries seeded on Railway:** 25 materials (ambientCG) + 28 furniture models (Poly Haven), about 110 MB on the volume (4.6 GB). Seeds ran with `railway ssh` (CLI 5.x: needs the registered SSH key `dreamstudio-dev-laptop` and **outgoing port 22** — worked over the mobile hotspot). The client's own materials / models come later.
  - Note: some networks block outgoing ports **5432 and 22**: the **local** server cannot reach Neon (sign-in / setup give 500, `/api/health` works) and `railway ssh` times out. Use another network, or the Railway address.
  - Next code work (suggested): gzip responses (JS bundle ≈ 3 MB, ≈ 0.9 MB gzipped); "change my password" for users. Later: R2 or a Railway Bucket for files, Cloudflare Pages.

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
- Every project load logs one browser error ("removeChild … not a child of this node"): the "Loading the 3D model" overlay (`LoadingModel` in `EditorCanvas.tsx`, a drei `<Html>` in the Suspense fallback) is unmounted mid-render. Harmless, but it would reach Sentry — fix: draw that overlay outside the Canvas.
- AI monthly limit is soft: a call already running when the limit is reached still finishes (a month can end a few cents above the limit). Claude prices are in a table in `apps/server/src/ai/pricing.ts` — update it if Anthropic changes prices.
- Railway: merges into `main` do not deploy automatically until the Railway GitHub App is installed on the repo — start deploys by hand until then.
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
- Furniture does not snap to walls or cabinets yet and can overlap them. Poly Haven's starter models are mostly classic / rustic in style — the client's own models come later.
- **Cabinets and doors are found from Cabinet Vision's names and assembly nesting** (Room → Wall → run → cabinet; `_Door_Door_`, `_Widget_` for handles). Checked on the sample kitchen only; other exports (islands, tall units, drawers) may group differently — then Ctrl+click picks a smaller or bigger group, and a door may hinge on the wrong side. DXF imports have no cabinets / doors (no assemblies).
- Doors open in the live view only (not saved with the version); photoreal images and videos show them as they are at that moment.
- Windows cut only parts of category `WALL`; a window placed over a Cabinet Vision cabinet does not cut it. The opening's sides use the wall's material. Very complex wall shapes might cut slowly.
- Wall panels stand 1 mm in front of the wall; they do not cut around windows or sockets (place several panels instead).
- False ceilings follow the ceiling's visibility: hidden in Orbit unless being edited (then see-through).
- The view outside is a panorama on a large sphere around the room. Since 2026-12-10 the live view and Quick videos show it **only through windows** (stencil mask); the normal background stays elsewhere. Photoreal images taken from outside the room (Orbit) still show it as the background. Pictures are 3072 × 1536 (soft when a window fills a 4K image).
- 3D Warehouse: no search inside the app (no public API; the terms forbid copying from the site without Trimble's written permission). Models may be used in our designs, images and videos, not passed on as model files. SketchUp `.skp` files cannot be read in the browser — download "Collada File".
- Model import converts in the browser: very large models (hundreds of MB) may take long or run out of memory; Draco-compressed glTF is not supported.
- Development only: editing `packages/shared` while the editor is open can reset the editor store through hot reload ("Saving failed", importId null) — reload the page.
- Re-import sync copies furniture, lights and views as they are (room coordinates): if the room itself moved or changed size a lot, check their positions. Parts that changed size count as new parts (original material).
- **Lighting is real-time only** (no light bouncing between surfaces): rooms are lit by the environment preset; exact light and shadows come with photoreal images (M6). Only the sun casts shadows (fixtures and LED strips do not, for speed): lights stop at the walls' outer faces, but inside the room they still shine through cabinets and shelves (e.g. LED strips light through the cabinet above them).
- Light switches work per group (all ceiling lights together, all toe-kicks together…), not per single light — remove or dim a single light in its inspector instead.
- "Light this room for me" lights the whole room between the walls; for L-shaped or open-plan rooms check the downlight grid and delete or move lights outside the real ceiling.
- The live view lights limit depends on three.js's lighting shader code (`roomLightMask.ts`): after a three.js update, `roomLightMask.test.ts` says whether it still fits (if not, lights simply shine through walls again).
- Brightness of ceiling lights and LED strips uses a scale factor (`LUMEN_SCALE = 0.04`) chosen without seeing the result — may need adjusting by eye.
- LED bars are visible in the live view and hidden in photoreal images; downlight trims, tracks, pendants, wall lights and lamps are real fixtures and show in images too.
- Imports uploaded before the database (in `apps/server/.data/imports/`) are not in any project — safe to delete.
- Node 24.13 → `@nestjs/schematics` engine warning. Fix: update Node.
- Git: GitHub repository `cholan08/dreamstudio` (origin). Since 2026-12-10 work goes **straight to `main`** (developer's choice; pull requests no longer needed). Railway builds `main`, so push only tested work; risky features are switched on by settings (e.g. R2 by the `R2_*` variables).

## Accounts

| Account                | Status                                         | Needed for                            |
| ---------------------- | ---------------------------------------------- | ------------------------------------- |
| Railway Hobby          | Developer has it, MCP added                    | Server (Hosting phase)                |
| Neon                   | Developer has it, connected (dev branch + MCP) | Database                              |
| Cloudflare (R2, Pages) | Developer has it; **R2 bought (10 GB), 2026-12-10** | File storage + client (Hosting phase) |
| GitHub                 | Developer has it (`cholan08/dreamstudio`)      | Code backup, pull requests            |
| Sentry                 | Developer has it (org `xenoware`)              | Error monitoring                      |
| Anthropic              | **API key ready** (local `.env`), 2026-12-10   | Phase 2 AI — Steps A, B               |
| fal.ai                 | **Account unlocked**, 2026-12-10               | Phase 2 AI — Step C (4K), Step D      |
