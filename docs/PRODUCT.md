# Lov-it — Product Brief

_Approved 2026-11-30. Product name **Lov-it** since 2026-12-12 (client's brand kit "The Fit"; before: working name DreamStudio)._

## 1. What it is

A **web-based 3D presentation app** for an interior / cabinet design company. Today the company uses Vortek Spaces to present designs to its customers. Lov-it replaces that with the company's **own software** — its own name, code, design, and assets — running in a web browser.

## 2. Who uses it

- **Designers** at the company: import designs, set them up, present them, export images and videos.
- **Admins** at the company: manage users, the material and model libraries, and company branding.
- **The company's customers** see the results (live presentations, images, videos). They do not log in to the app in v1.

## 3. Workflow

1. The designer creates the design in **Cabinet Vision 2025** (their existing CAD software).
2. They export a **ZIP with the DAE file and its images folder**.
3. They upload the ZIP. The app **cleans and converts it automatically** (removes hidden manufacturing parts, converts inches to metres, merges parts for speed).
4. Materials are **matched to our library by name**. Unknown materials are picked once by a person, and the app **remembers that choice for future projects**.
5. The designer adds **furniture and decor** from our model library, and **false ceilings, windows and wall panels** from templates.
6. They set **lighting**: a mood (morning to night), light fixtures, LEDs under and inside the cabinets — or "light this room for me" — and switch and dim groups of lights.
7. They **present live** to the customer, changing materials and colours in real time.
8. They export **photoreal images** and **walkthrough videos** with the company's branding.
9. When the design changes in Cabinet Vision, they **re-import** it and their materials, furniture, and lights are kept.

## 4. First version (v1)

| #   | Feature                                                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Login with **admin** and **designer** roles                                                                                                                                                                                                                                                                                                                       |
| 2   | Projects list (customer name, status, dates)                                                                                                                                                                                                                                                                                                                      |
| 3   | Import a Cabinet Vision export (ZIP / .vok with textures, or 3D DXF) with automatic cleanup and conversion                                                                                                                                                                                                                                                        |
| 4   | 3D workspace (our own design): orbit, walk and top views, click a part or **Ctrl+click a whole cabinet**, groups (all base / wall units, doors, handles…), drag materials onto parts, undo / redo, **open and close doors**, present mode                                                                                                                         |
| 5   | Material library with **name and decor-code matching that remembers choices**; bulk import from supplier catalogues                                                                                                                                                                                                                                               |
| 6   | Furniture and decor: add (drag in), move, rotate, size, change its materials; add models from **3D Warehouse** (downloaded COLLADA) or GLB / OBJ / FBX files                                                                                                                                                                                                      |
| 6b  | Room templates: **false ceilings** (flat, border with cove light, tray, slats), **windows and glass doors** cut into walls with a **view outside**, **wall panels** (flat, fluted, slats, wainscoting) — placed anywhere, editable                                                                                                                                |
| 7   | Lighting: sun and time of day, environment, shadows; **one-click moods** (morning, day, evening, night); **switches and dimmers** per group, also while presenting; fixtures to place (downlights, spots, track, pendants, wall lights, lamps); **cabinet lighting in one click** (under / above wall units, toe-kick, inside cabinets); white or **colour LEDs** |
| 8   | **Photoreal image export** (HD / 2K / 4K) with the in-browser denoiser                                                                                                                                                                                                                                                                                            |
| 9   | **Walkthrough video export**: camera path, preview, MP4                                                                                                                                                                                                                                                                                                           |
| 10  | Company branding: logo watermark, video intro and outro                                                                                                                                                                                                                                                                                                           |
| 11  | Re-import an updated design while keeping materials, furniture, and lights                                                                                                                                                                                                                                                                                        |
| 12  | Admin screen to manage the material and model libraries                                                                                                                                                                                                                                                                                                           |

## 5. Phase 2 (after v1)

- **AI features** (plan approved 2026-12-08: [AI-PLAN.md](AI-PLAN.md)): AI material matching, AI design assistant ("make the cabinets dark walnut"), 4K AI upscaling, AI material creator, AI 3D model creator — in that order. The client agreed that their design data may be sent to the AI services; admins can switch AI off and set a monthly spending limit (Company page). **Built:** foundation (switch, limit, usage), **AI material matching** (Materials tool → Match with AI) the **design assistant** (Assistant tool: type a request, one Undo takes it back) and **4K upscaling** (Media → 4K on an image). Details in [TECH-STACK.md §9](TECH-STACK.md#9-ai--phase-2).
- Customer share links (customer views the 3D design on their own device).
- VR walkthroughs.
- Possibly selling the app to other design companies (not decided).

**Browser:** the live 3D view works in any modern browser. Photoreal images (and later videos) need **WebGPU** — current Chrome or Edge on the designers' computers.

## 6. Not included

- AI photo editing, homeowner app, white-label for brands (earlier ideas, dropped).
- DWG import. (3D DXF from Cabinet Vision **is** supported since Session 11 — with fewer details than the ZIP / .vok export: no textures, materials from layer names.)
- Anything copied from Vortek Spaces.

## 7. Libraries

We build **our own** libraries. No supplier materials for now.

| Library                                                            | Start with                                                                       | Grow with                                                                                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Materials** (wood, laminate, granite, tile, metal, glass, paint) | ~50–100 key materials from free commercial-use libraries (ambientCG, Poly Haven) | Purchased materials, the AI material creator (Phase 2), supplier materials if available later                                               |
| **3D models** (furniture, decor, plants, appliances, lamps)        | Free commercial-use models (Poly Haven and similar)                              | Purchased packs whose license allows **use in web apps**, 3D Warehouse models (used inside designs only), the AI 3D model creator (Phase 2) |
| **Outside views** (seen through windows)                           | 6 CC0 panoramas from Poly Haven (garden, city, sea, hills, evening, night)       | More panoramas; later perhaps the customer's own view                                                                                       |

**License rule:** every material and model records its **source and license** in the database.

## 8. Branding

The company's logo, colours, video intro / outro, and watermark are stored as **company settings**, not written into the code. This keeps the app reusable if it is ever sold to other companies.

## 9. Roadmap (solo developer, about 5 months for v1)

| Milestone                 | Work                                                                                                                 | Time      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------- |
| **M0 — Setup + learning** | Three.js basics, monorepo, accounts                                                                                  | 1–2 weeks |
| **M1 — Import**           | ZIP upload → cleanup → GLB → view in the browser; projects + database; login (admin / designer)                      | 3–4 weeks |
| **Hosting**               | Cloudflare R2 storage + online deployment (Cloudflare Pages, Railway, Neon) — before the client tests the app        | 1 week    |
| **M2 — Editor**           | Camera, select parts, change materials, undo / redo, save                                                            | 2–3 weeks |
| **M3 — Materials**        | Library, admin screen, name matching that remembers                                                                  | 2 weeks   |
| **M4 — Lighting**         | Sun, environment, ceiling lights, LED strips, shadows                                                                | 2 weeks   |
| **M5 — Furniture**        | Model library, place, move, rotate, snap                                                                             | 2 weeks   |
| **M6 — Photoreal images** | Path tracer + denoiser, resolutions, watermark                                                                       | 2 weeks   |
| **M7 — Videos**           | Camera path (saved views), preview, MP4, intro / outro; Quick (live view) and Photoreal looks; Company branding page | 2–3 weeks |
| **M8 — Sync + launch**    | Re-import keeps choices, production deploy, client testing                                                           | 2 weeks   |
| **Phase 2**               | AI features and other Phase 2 items                                                                                  | after v1  |

**Quality check after M1:** the client's real kitchen running in the browser, so problems are found early.

## 10. Risks

| Risk                                   | How we handle it                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| 3D is new to the developer             | Learning time in M0; step-by-step help                                          |
| Browser quality vs. desktop software   | Path tracer + denoiser, tested early on the real kitchen                        |
| Other projects are bigger or different | Test the importer on every new sample; keep samples as automatic tests          |
| Building the libraries takes time      | Start with ~100 key items; grow with AI tools in Phase 2                        |
| Asset licenses                         | Only free commercial-use or properly licensed assets; license recorded per item |

## 11. Open items

| Item                                                             | From               | When                |
| ---------------------------------------------------------------- | ------------------ | ------------------- |
| More sample projects                                             | Client             | Expected 2026-11-30 |
| Their most-used materials (to build first)                       | Client             | Before M3           |
| Company logo and brand colours                                   | Client             | Before M7           |
| ~~Final product name~~ — **Lov-it** (2026-12-12)                 | Developer / client | Done                |
| Trademark search for "Lov-it" + symbol (brand kit: not done yet) | Client             | Before launch       |
