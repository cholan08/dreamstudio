# Project To-Do List

**Created:** 2026-12-10 · One list from today to a finished product. Tick items as they are done (`[x]`).

**Who:** **You** = the developer · **Client** = the design company · **Code** = coding work (we build it together)

**Done so far:** M0–M8, Session 15 client feedback, hosting (live at https://dreamstudio.xenoware.in), AI Steps 0, A, B, C (all merged into `main`).

---

## 1. Unblock now (accounts, keys, deploy)

- [x] **You:** create an Anthropic Console account + API key → `ANTHROPIC_API_KEY` in `apps/server/.env` (done 2026-12-10)
- [ ] **You:** `ANTHROPIC_API_KEY` in Railway too (never in the chat)
- [ ] **You:** remove the Grok test lines (`AI_TEST_PROVIDER`, `XAI_API_KEY`, `XAI_MODEL`) from `apps/server/.env` — while `AI_TEST_PROVIDER` is set, the local app still uses Grok, not Claude
- [x] **You:** get the fal.ai account unlocked (done 2026-12-10)
- [ ] **You:** `FAL_KEY` in `apps/server/.env` and Railway
- [x] **You:** buy Cloudflare R2 (10 GB, 2026-12-10)
- [x] **You:** R2 buckets `dreamstudio-dev` + `dreamstudio-prod` (location Asia-Pacific) and one API token per bucket (Object Read & Write) → `R2_*` lines in `apps/server/.env` (dev bucket) and Railway (prod bucket)
- [ ] **You:** install the **Railway GitHub App** on `cholan08/dreamstudio` (https://github.com/apps/railway-app) so merges deploy by themselves
- [x] **You / Code:** deploy PR #10 (4K upscaling) — deployed 2026-12-10 with R2 code + outside view — `railway redeploy --from-source -y` until auto-deploy works
- [ ] **You:** update Node.js to the latest 24.x (24.15+)
- [ ] **Code:** delete merged branches (local + GitHub): `feat/ai-foundation`, `feat/ai-assistant`, `feat/ai-upscale`, `workspace-v2`, `redesign`, `railway-hosting`, `feat/sentry`, `fix/*`, `docs/*`

## 2. Check v1 in the browser (Chrome / Edge, the client's real kitchen)

- [ ] **You:** M2 Editor — orbit, walk, top view, select, materials, undo / redo, autosave
- [ ] **You:** M3 Materials — library, real texture size, remembered choices, decor-code matching, catalogue import
- [ ] **You:** M4 Lighting — "Light this room for me", each mood, switches + dimmers, pendant, wall light, colour LED
- [ ] **You:** M5 Furniture — place, drag, turn, size, change materials, 3D Warehouse import (a real download)
- [ ] **You:** Session 15 — Ctrl+click cabinets, groups, doors (hinge sides right?), ceilings in Walk mode, window + wall panel, view outside, Present mode
- [ ] **You:** photoreal image **with a window, a false ceiling and the view outside** (never tested — needs WebGPU)
- [ ] **You:** view outside now shows **only through windows** (2026-12-10) — check in Orbit / Walk; take one photoreal image from Orbit (outside the room): if the garden background looks wrong there, hide the outside view for images taken from outside (small change)
- [ ] **You:** **Night** photoreal image — are lights as bright as in the live view?
- [x] **Code:** photoreal much more yellow than the live view → "Colours like the live view" white balance (2026-12-11)
- [ ] **You:** render the same HD view again on the live site after the deploy — colours now like the live view?
- [ ] **You + Code:** tune `LUMEN_SCALE` (`lighting.ts`) and `ROOM_LIGHT_RADIANCE` (`renderLighting.ts`) by eye
- [ ] **You:** M7 Videos — Quick + Photoreal video, intro / outro, plays in Windows and on a phone
- [ ] **You:** M8 re-import — import the same design again → work carried over; Copy work
- [ ] **You:** DXF import (`gowtham dxf.dxf`) + a `6467 SF` decor in the library
- [ ] **You:** look at hidden categories (drill holes, bores, dado) and the large holes in `LU`, `RU`, `TO`, `DE` panels
- [ ] **Code:** fix everything you report from these checks

## 3. Check the AI features with real keys (test designs only)

- [ ] **You:** Step A — Materials → Match with AI → Find matches; check suggestions + cost on the Company page
- [ ] **You:** Step B — Assistant (key 8): ~10 requests; note answer time (`medium` vs `low` effort) and cost
- [ ] **You:** Step C — Media → 4K on an HD image; check result, time, cost
- [ ] **You:** compare AiUsage costs with the Anthropic Console / fal dashboard
- [ ] **Code:** fixes from these checks; tune effort per feature
- [ ] **Code:** remove the **Grok test mode** (`src/ai/grok-test.ts`) once the Claude key works

## 4. From the client

- [ ] The COLLADA export folder that "did not read correctly" (#18) → copy into `samples/`
- [ ] More sample projects (islands, tall units, drawers — to test cabinet / door detection)
- [ ] The **same design exported twice** (do part IDs stay the same?)
- [ ] Usual export: ZIP / .vok or DXF?
- [ ] Brand / catalogue of decor codes `5375 TRC`, `6467 SF`, `2201 SF`, `3041`; meaning of TRC / SF
- [ ] **High-resolution decor images** (2000 px+, named by code) with permission to use them
- [ ] Their most-used materials (to add first)
- [ ] Which DXF layers to hide (connectors, `Ignore_this_plate`, hinges?)
- [ ] Meaning of category codes (`SL`, `FT`, `UB`, `TO`, `AS`, `RU`, `LU`, `DE`, `BT`, `BO`, `LF`, `RF`, `CT`, `S_DSLAB`, `S_DOOR`, `CHROME`)
- [ ] Company logo + brand colours (Company page)
- [ ] Designer names + emails (for user accounts)
- [ ] **Final product name** (You + Client) → rename in the app, domain, docs

## 5. Use the client's real content

- [ ] **Code / You:** add the client's real materials (catalogue import with decor codes)
- [ ] **You:** buy or choose furniture / appliance / decor models whose licence allows web apps; add them (source + licence)
- [ ] **Code:** decide what to do with the CC0 starter libraries (keep, or archive the ones that do not fit)
- [ ] **Code:** switch off hidden manufacturing parts in the GLB once the hide rules are confirmed (section 2)

## 6. Production readiness (before real daily use)

- [x] **Code:** file storage → **Cloudflare R2** behind `STORAGE_DRIVER=r2` + copy script + video byte ranges (2026-12-10)
- [x] **You:** R2 buckets + tokens; dev values in `apps/server/.env` — real bucket checked with made-up files (2026-12-10)
- [x] **You + Code:** switch Railway to R2 (2026-12-11: prod variables, 153 files copied, `STORAGE_DRIVER=r2`)
- [ ] **You:** open a project on the live site (3D model, image, video — skip around); after a few days without problems, remove the Railway Volume
- [ ] **Code:** direct uploads to R2 (signed upload URL — big videos / imports not through server memory)
- [ ] **Code + You:** separate **production database** branch in Neon (now `staging`); backups / restore tested
- [x] **Code:** "Change my password" for users; admins: New password + Remove / give back access (2026-12-11)
- [x] **Code:** production security — API rate limits per user, security headers, cross-site check, Better Auth admin endpoints closed, hosting settings check (2026-12-11)
- [ ] **Code:** recheck `pnpm audit --prod` after 2026-12-14 (cross-spawn / minimatch fixes then two weeks old; effect with a Prisma update)
- [ ] **Code:** full Content-Security-Policy for scripts (test with WebGPU, workers, Sentry first)
- [ ] **Code:** "Forgot password" (needs email sending — choose a mail service)
- [x] gzip — already on: the live site sends main JS gzipped (2.6 MB → 0.8 MB, checked 2026-12-11)
- [ ] **Code:** split the client bundle (main JS 2.6 MB) — only if first load feels slow
- [ ] **Code:** resize texture images on upload (≤ 2048 px)
- [x] **Code:** fix the "removeChild" browser error on every project load (2026-12-11)
- [ ] **Code:** check Sentry for open issues and fix them
- [ ] **Code:** fill in the clean live site: client company, users, real libraries (no test data)
- [x] **Code:** update STATUS "Known issues" about file storage (2026-12-11)

## 7. Client testing and launch (M8)

- [x] **Code:** short user guide for designers (2026-12-11): https://claude.ai/artifact/2XsvTJGx8HJTyhoRbh3wmA
- [ ] **You:** read the guide, then share it with the client (Share menu) or print it to PDF
- [ ] **You:** give the client accounts; one live demo / training session
- [ ] **Client:** test period with real projects (1–2 weeks)
- [ ] **Code:** fix everything from their feedback
- [ ] **You + Client:** sign-off → v1 done

## 8. Small v1 improvements (any time, by priority after feedback)

- [ ] Walls you cannot walk through in Walk mode
- [ ] Furniture snaps to walls and cabinets
- [ ] Wood-grain direction on countertops / shelves (rotate 90°)
- [ ] Faster drawing for big designs (merge parts per material)
- [ ] Two people editing one version (warn instead of "last save wins")
- [ ] Saving door open / closed state with the version
- [ ] Windows that also cut cabinets; wall panels that cut around windows
- [ ] Videos: per-view ceiling setting, sound / music

## 9. Phase 2 AI — Step D creators (admins)

- [ ] **Code:** check fal endpoints, prices and licences for D1 / D2
- [ ] **Code:** D1 **material from a photo** (fal PATINA → colour / normal / roughness maps → Materials form)
- [ ] **You:** check D1 (normal-map direction right in the live view)
- [ ] **Code:** compare 3 image-to-3D models (Hunyuan3D, TRELLIS, Meshy) on 3 photos; pick one
- [ ] **Code:** D2 **3D model from a photo** (→ GLB → real height → Furniture library)
- [ ] **You:** check D2; merge + deploy
- [ ] **Code:** update docs (TECH-STACK §9, PRODUCT §5, AI-PLAN progress)

## 10. Phase 2 — other (after v1, decide later)

- [ ] Customer **share links** (customer views the 3D design on their own device)
- [ ] **VR walkthroughs**
- [ ] Decide: sell the app to other design companies? (multi-company is already in the data model; branding is data)
