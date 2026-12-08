# Phase 2 AI plan (+ what is still left of v1)

_Approved by the developer 2026-12-08. Building starts when the developer says so; one step at a time (0 → A → B → C → D)._

**Progress:** Step 0 foundation — built 2026-12-08 · Step A material matching — built 2026-12-08 (waiting for a real-key check) · Steps B, C, D — not started.

## Context

v1 (M0–M8 + Session 15 client feedback) is built and live for testing at https://dreamstudio.xenoware.in. The developer now wants the **Phase 2 AI features** from `docs/TECH-STACK.md` §9 / `docs/PRODUCT.md` §5, and a clear list of what is still open. Building starts when the developer says so.

Decisions already made (2026-12-07):

- Build **all four** AI features, in this order, each shipped and checked before the next: **A material matching → B design assistant → C 4K upscaling → D creators for admins**.
- **The client has agreed** that their design data may be sent to the AI services. Still build a company **"AI features" switch** (admin can turn it off).
- **Monthly spending cap per company**: every AI call is recorded with its cost; the Company page shows this month's use and an admin-set limit; over the limit, AI buttons pause.

---

## Part 1 — What is still left (the "balance")

### v1 — still open (M8 "launch" + checks)

| Item                                                                                                                                                                                         | Who            | Notes                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------- |
| Browser checks of M2–M7 + Session 15 (doors, ceilings, windows, lighting moods, Present)                                                                                                     | Developer      | STATUS "Next steps"                               |
| Photoreal image + video **with windows, false ceilings, new fixtures**                                                                                                                       | Developer      | Never tested (no WebGPU in headless Chrome)       |
| Light brightness tuning (`LUMEN_SCALE`, `ROOM_LIGHT_RADIANCE`)                                                                                                                               | Developer + us | By eye on a Night image                           |
| Railway **GitHub App** install → auto-deploy from `main`                                                                                                                                     | Developer      | Then we turn auto-deploy on                       |
| Starter **materials + furniture on the live site** (seed scripts)                                                                                                                            | Us, with OK    | Live libraries may be empty                       |
| `SENTRY_AUTH_TOKEN` in Railway (if not added)                                                                                                                                                | Developer      | Readable browser stack traces                     |
| **File storage → Cloudflare R2** (or Railway Bucket) + direct uploads                                                                                                                        | Us             | Before real daily use; Volume is fine for testing |
| Production setup: separate production database branch (now Neon `staging`)                                                                                                                   | Us + developer | Before the client uses it for real customers      |
| Client testing period + fixes from their designers                                                                                                                                           | Client + us    | M8                                                |
| Client inputs: failed COLLADA folder (#18), same design exported twice, more samples, decor-code brand, high-res decor images, category codes, logo + colours, product name, designer emails | Client         | See STATUS "Waiting on"                           |

### v1 — known gaps (small follow-ups, any time)

Change own password / "forgot password" (needs email sending) · walls you cannot walk through in Walk mode · furniture snapping to walls / cabinets · wood-grain direction on countertops / shelves · resize texture images on upload · gzip responses + split the client bundle · two people editing one version (last save wins).

### Phase 2 — besides AI

Customer **share links** (customer views the 3D design on their own device) · **VR walkthroughs** · possibly serving other design companies (not decided).

---

## Part 2 — Phase 2 AI plan

**Principles:** AI only _suggests_ — nothing changes a design without the designer's click (or, for the assistant, one Undo restores everything). All AI calls go through the server (keys never in the browser). Image work stays in the browser (no native image library on Railway — decisions log). Error messages and logs never contain client data (Sentry rules).

**Services:** Claude API via `@anthropic-ai/sdk`, model `claude-opus-5-5` (thinking always on → set `output_config.effort`, never `thinking: disabled`; forced `tool_choice` returns 400 → use structured outputs `client.beta.messages.parse` + `zodOutputFormat`; server-side refusal fallbacks `betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'`; prompt caching on the library blocks). fal.ai via `@fal-ai/client` for images and 3D. Exact fal endpoints, prices and licences are confirmed at the start of steps C and D.

### Step 0 — Foundation (one PR)

- **Prisma** (migration `ai_foundation`, `apps/server/prisma/schema.prisma`):
  - `Company.aiEnabled` (default **true**, since the client agreed) and `Company.aiMonthlyLimitUsd` (Decimal, default 20).
  - New `AiUsage`: companyId, userId?, feature (MATERIAL_MATCH / ASSISTANT / UPSCALE / MATERIAL_FROM_PHOTO / MODEL_FROM_PHOTO), provider, model, input / output / cache-read / cache-write tokens, units, costUsd, status (ok / refused / error), durationMs, refId?, createdAt; index `[companyId, createdAt]`. **No prompts, replies or file names stored.**
- **Server module `apps/server/src/ai/`** (follow the `furniture` controller + service pattern, `@CurrentUser()` companyId on every query):
  - `pricing.ts` (pure): Claude cost from `response.usage` ($4 in / $20 out / $0.20 cache read / $5 cache write per 1M; each fallback attempt in `usage.iterations` priced by its own model); fal fixed price table per endpoint.
  - `budget.ts` (pure): month window (**calendar month, India time**), `checkBudget({enabled, limit, used, estimate})` → ok / disabled / limit.
  - `ai-budget.service.ts`: `usedThisMonth`, `assertCanSpend` (403 "AI features are turned off" / 429 "This month's AI limit is reached"), `record`.
  - `anthropic.service.ts`: `structured<T>({feature, system, content, schema, effort, refId})` — records usage always (refusals too); refusal → 422 generic message (log only the category); SDK errors mapped by class (rate limit → 503 "AI service busy").
  - `fal.service.ts`: upload, submit, status, result, download (size cap).
  - `ai.controller.ts`: `GET /api/ai/status` (enabled, keys configured, used, limit, paused), `PUT /api/ai/settings` (`@AdminOnly`, `ZodValidationPipe`), `GET /api/ai/usage?month=`.
  - Env: `ANTHROPIC_API_KEY`, `FAL_KEY` in `.env.example` (names only) and Railway variables (set by the developer).
- **Shared** `packages/shared/src/ai.ts` (export from `index.ts` with `.js` ending): feature, status, settings, usage schemas; later steps add theirs here.
- **Client:** `src/api/ai.ts` (`useAiStatus`, `useSaveAiSettings`, `useAiUsage`); `features/ai/AiSettingsCard.tsx` on `features/company/CompanyPage.tsx` (switch, monthly limit, usage bar + table per feature, "Paused — limit reached"); AI buttons hidden when off, disabled with a reason when paused or a key is missing.
- **Server tests:** add Vitest to `apps/server` (`test/` folder like `packages/importer`), pure functions only.
- **Check:** tests for pricing (fallback iterations, unknown model) and budget (month edges, estimate over limit); test company with limit 0 → paused + 429.

### Step A — AI material matching

- **Read the design's materials on the server:** new `readMaterialImages(glb)` in `packages/importer/src/materials.ts` (NodeIO + MeshoptDecoder, like `readPartIndex` in `src/sync.ts`) → `{cvMaterialId, name, image?}`; textures are small (136–880 px) so sent as they are; pure `imageSize(bytes)` skips anything over 1568 px / 3.5 MB (then name + colour only). DXF → names only.
- **Endpoints** (import must be the company's and READY): `GET /api/imports/:id/ai/material-suggestions` (stored result, `stale` if the library changed) and `POST …` (runs AI; `{ all?: boolean }`). Result stored in new `Import.materialSuggestions Json?`.
- **What is sent:** only materials without a remembered choice or decor-code match (server runs `matchDecorCode` from `packages/shared/src/decor-codes.ts`), up to 40 per call. `system` = instructions + library as text (short refs `M1…`, name, code, brand, category, colour, roughness/metalness) with `cache_control`. Output: `{ suggestions: [{ sourceRef, materialRef | null, confidence: high/medium/low, reason }] }`; refs mapped back, unknown ones dropped. About $0.10–0.15 per run for the sample kitchen.
- **UI:** "Match with AI" in `features/editor/workspace/MaterialsDrawer.tsx` ("From this design") → `features/ai/AiMaterialMatchDialog.tsx`: each row = design swatch → suggested library swatch, confidence, reason; **Accept** (uses existing `useSaveAlias` → remembered in every project), **Pick another**, **Skip**; **Accept all high**. `combinedAliases` order stays: remembered → decor code.
- **Later, only if needed:** small library previews (`Material.previewKey`, made in the browser) if similar decors get mixed up.
- **Check:** tests for `imageSize`, `readMaterialImages` (document built in the test like `sync.test.ts`), stable library block, ref mapping. Manual on a **synthetic COLLADA ZIP** (invented names + CC0 textures, made by a script — never `samples/`): suggestions shown, Accept changes the 3D view in another project too, second run shows cache reads, AiUsage rows match the Anthropic Console.

### Step B — Design assistant ("Assistant" tool in the tool rail)

- **One structured-output call per message** (no tool loop): the browser owns the editor state and undo, so Claude just returns `{ reply, commands[] (≤20) }`.
- **Endpoint** `POST /api/ai/assistant` `{ importId, message (≤1000 chars), recent (≤6 earlier turns as plain text), scene }`. `system` = instructions + command list + material library (`M#`) + furniture library (`F#`, name, category, size), cached.
- **Commands** (shared zod schema; `target` = a `selectionGroups` id or `selection`): `material`, `colour` (+ finish), `resetMaterial`, `mood`, `switch` (on, dim %), `lightRoom`, `cabinetLights {kind}`, `ceiling {template}`, `outsideView {scene}`, `placeFurniture {modelId}`. Windows / wall panels need a wall click → the reply explains and points to the Walls tool.
- **Client:**
  - `features/ai/sceneSummary.ts` (pure): room size, units by type, groups (id, label, part count, current material), selection, mood, switches, lights per group, ceilings, outside view, furniture names.
  - New store action **`applyBatch(fn)`** in `features/editor/editorStore.ts`: remembers the work once, stops `commit()` from pushing per action, pushes one undo step at the end (restores on error).
  - `features/ai/assistantRunner.ts`: validates each command again, then runs existing actions — `assign`, `applyMood`, `setSwitch`, `replaceLights(autoLighting(…), {coveOn, allOn})`, `addLights(cabinetStrips(…))`, `setOutsideView`, `placeObject`. New pure helpers: `ceilingForRoom` (moved out of `EditorCanvas.tsx` 338–371 and reused there) and `freeFloorSpot` (free place on the floor away from cabinets).
  - New tool `assistant` in `workspace/tools.ts` (key 8, hidden when AI is off) + `workspace/AssistantDrawer.tsx`: chat, example requests, "Thinking…", per answer the reply + list of changes made / skipped + **Undo**.
- **Check:** store tests (`editorStore.test.ts` style): mixed commands → one `undo()` restores all; unknown group / material skipped; `freeFloorSpot` avoids cabinets; `ceilingForRoom` changes instead of stacking. Manual: ~10 scripted requests on the synthetic design; one undo per message; response time at `medium` vs `low` effort.

### Step C — 4K upscaling (adds the shared job pattern)

- **Jobs:** new `AiJob` table (feature, status QUEUED / RUNNING / DONE / FAILED, fal request id, input, result, error). The browser polls `GET /api/ai/jobs/:id` every 3 s (React Query); the server checks fal's queue at most every 2 s and finishes the job once (conditional update): fetch result, store files, record usage. Time limit 15 min (upscale) / 30 min (3D). No webhooks (local dev has no public address).
- **Upscale:** `POST /api/renders/:id/upscale` (images under 4K) → factor = 2160 ÷ short side → fal **non-generative** upscaler (`topaz/upscale/image/precision`, alternative Bria "exact") — never a "creative" one (§9: no realism enhancement). Result saved as a new Render via a new `RendersService.storeDerived()` (`apps/server/src/renders/renders.service.ts`; export the service), reusing the thumbnail; `renderSettingsSchema` (`packages/shared/src/renders.ts`) gets `upscaledFrom`.
- **Watermark:** the saved image already has it (no clean copy exists), so it is upscaled with the image. A clean master can be added later if wanted.
- **UI:** "4K" button on image tiles in `features/render/RendersPanel.tsx`, confirm with estimated cost, "Upscaling…" tile until done.
- **Check:** HD image → 3840 × 2160 render appears with thumbnail; AiUsage row; failed job shows a clear message.

### Step D — Creators for admins (same job pattern)

- **D1 Material from a photo:** `POST /api/ai/material-from-photo` (`@AdminOnly`, photo ≤ 15 MB) → `fal-ai/patina/material/extract` (seamless basecolor / normal / roughness). Maps kept with the job; `MaterialFromPhotoDialog.tsx` on the Materials page shows a preview, then the normal material form (source "AI from photo (fal.ai PATINA)", licence + "we own this photo" tick, real size, default 600 mm); saving uses the existing `useSaveMaterial`, then the job files are deleted.
- **D2 3D model from a photo:** `POST /api/ai/model-from-photo` → fal image-to-3D (Hunyuan3D v3, TRELLIS 2 or Meshy — default chosen after comparing 3 photos each) → GLB → existing browser path `convertModel` in `features/furniture/modelConvert.ts` (new "real height in mm" option, since AI models have no real size) → preview, thumbnail, `useSaveFurniture`. A third tab in `ModelImportDialog.tsx`.
- **Check:** CC0 / own photos only; normal-map direction right in the live view; GLB loads; source + licence recorded.

### Docs per step (CLAUDE.md rule)

- **CLAUDE.md:** replace "No AI API features in v1" with the new rule (AI only through the server `ai` module, behind the company switch and monthly limit, every call recorded). Reword the data rule: `samples/` and `.data/` still **never** go to any outside service during development; live client data goes to Anthropic / fal.ai only through the AI features (client agreed, 2026-12-07). Add Claude API gotchas (effort, no forced tool use, refusals, fallbacks) and the job pattern.
- **TECH-STACK:** §1 principle 4, §2 AI row, §5 new tables, §8 Railway variables, §9 rewritten as built (what data goes where, costs), §10 decisions (single structured call, polling jobs, non-generative upscaler, image work in the browser, monthly cap). **PRODUCT §5**, **STATUS**, **SESSION-LOG** after each step.

## Verification (every step)

1. `pnpm typecheck` and `pnpm test` (new server tests + client store tests).
2. A temporary test company + `…@example.test` admin (script on `dist/`), deleted afterwards — never the developer's account; synthetic / CC0 inputs only.
3. AiUsage rows checked against the Anthropic Console / fal dashboard; an over-limit test (limit 0 → buttons paused, 429).
4. Before each merge: the developer tries it in Chrome / Edge on the real kitchen.

## Open points (decided by default — can change)

- Month for the cap = calendar month in India time.
- Upscaled images keep the watermark.
- Confirm at build time: `beta.messages.parse` + `zodOutputFormat` together with `fallbacks` (else `create` + JSON schema + zod check); structured outputs accept only simple schemas (commands may need one flat object).
- fal endpoint IDs, prices, licences (Hunyuan3D has territory limits) checked before steps C / D.
- Privacy note for the docs: fal upload links are reachable by anyone with the link; Anthropic and fal keep data for a limited time.

## Critical files

`apps/server/prisma/schema.prisma` · new `apps/server/src/ai/*` · `packages/shared/src/ai.ts` (+ `renders.ts`) · `packages/importer/src/materials.ts` · `apps/client/src/features/editor/editorStore.ts` · `features/editor/workspace/{MaterialsDrawer,tools}.tsx` · new `apps/client/src/features/ai/*` · `features/company/CompanyPage.tsx` · `apps/server/src/renders/renders.service.ts` · `features/render/RendersPanel.tsx` · `features/furniture/modelConvert.ts`
