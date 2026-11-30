# How We Build DreamStudio

How this project is being made, from scratch: the process we follow, every step so far, and how to recreate the setup.

## 1. The process

```
Understand the goal → Research → Study real files → Define the product
→ Choose the technology → Write the rules → Set up the project
→ Build milestone by milestone → Test with real files → Document every session
```

Each step is confirmed with the developer before the next one starts.

## 2. Steps so far

### Step 1 — Understand the goal (Sessions 1–2)

- First request: "interior photo editing software". We planned an AI photo editing app.
- Then the real goal came out: **our own version of the 3D presentation software (Vortek Spaces) the client already uses.**
- **Lesson:** confirm the real goal and the real user before planning. The first plan was for the wrong product.

### Step 2 — Research the reference product (Session 2)

- Read vortekspaces.com to understand what the client uses today: CAD import → materials → accessories → lighting → images / videos / VR → branding.
- **Rule:** we learn what it does, but copy nothing (no name, design, code, file formats, or assets).

### Step 3 — Study the client's real files (Session 2)

- Analysed `samples/cabinet-vision-kitchen-01` with small scripts: file headers, part counts, materials, textures, units.
- Results decided the import format (DAE + images ZIP) and the import rules. Details: [TECH-STACK.md §6](TECH-STACK.md#6-cabinet-vision-import-pipeline).
- **Lesson:** real files beat guesses. Every new sample from the client gets the same analysis.

### Step 4 — Define the product (Sessions 2–3)

- Wrote who uses it, the workflow, v1 features, Phase 2, and what is not included.
- Result: [PRODUCT.md](PRODUCT.md).

### Step 5 — Choose the technology (Sessions 1–3)

- Every choice is justified by a product need, not by popularity or familiarity.
- Rejected options and reasons are kept in [TECH-STACK.md §10](TECH-STACK.md#10-decisions-log).

### Step 6 — Write the project rules (Session 3)

- [CLAUDE.md](../CLAUDE.md) holds the rules Claude follows in every session: stack, folders, import facts, confidentiality, secrets, licensing, documentation.

### Step 7 — Set up the project, M0 (Session 3)

- Created the monorepo and verified that everything builds and runs. See section 3.

### Step 8 — Build the importer first, M1 (Session 3)

- Started with the hardest, riskiest part: turning the client's real Cabinet Vision file into a fast 3D model.
- Studied the file's structure first (scripts), then wrote the importer, then tested it with the real sample and the official glTF validator.
- Only then added the server upload route and the viewer.
- **Lesson:** build the risky part first, and test it against real client files with automatic checks.

## 3. Recreate the setup from scratch

### Tools

1. **Node.js 24** (24.15 or newer) from nodejs.org.
2. **git**.
3. **pnpm 12**: `npm install -g pnpm@12`

### Get it running

```bash
pnpm install
pnpm dev        # client http://localhost:5173 · server http://localhost:3000/api
```

### What each setup file does

| File                             | Purpose                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `package.json` (root)            | Workspace scripts (`dev`, `build`, `typecheck`, `format`), pins pnpm 12 and Node 24                                                |
| `pnpm-workspace.yaml`            | Tells pnpm the packages live in `apps/*` and `packages/*`                                                                          |
| `turbo.json`                     | Runs tasks in the right order: builds `packages/*` before the apps use them                                                        |
| `tsconfig.base.json`             | TypeScript settings shared by every package                                                                                        |
| `.prettierrc`, `.prettierignore` | Code formatting style                                                                                                              |
| `.gitignore`                     | Keeps `node_modules`, build output, `.env` secrets, and `samples/` out of git                                                      |
| `.gitattributes`                 | Same line endings on Windows and Linux servers                                                                                     |
| `packages/shared`                | Types + zod validation used by client and server (ESM, builds to `dist/`)                                                          |
| `packages/importer`              | Cabinet Vision → GLB converter (built in M1)                                                                                       |
| `apps/server`                    | NestJS API — `src/main.ts` starts it; `prisma/schema.prisma` is the database schema; `prisma.config.ts` holds the database address |
| `apps/client`                    | React + Vite + Three.js — `src/router.tsx` lists the pages; `src/features/viewer/ModelViewer.tsx` is the 3D view                   |
| `apps/server/.env`               | Local secrets (`DATABASE_URL`) — git-ignored; see `.env.example`                                                                   |

### How the pieces connect

- The client calls `/api/...`. In development, Vite forwards those calls to the server on port 3000.
- Both sides import `@dreamstudio/shared`, so they agree on data shapes (example: the health response).
- `pnpm dev` = Turbo builds the shared packages, then runs the client, the server, and the package watchers together.

## 4. How each milestone is built

1. **Start:** read [STATUS.md](STATUS.md) and the docs.
2. **Plan:** break the milestone into small steps; confirm anything significant with the developer.
3. **Build:** one small step at a time.
4. **Test:** `pnpm build`, `pnpm typecheck`, run the app, and test with the client's real sample files.
5. **Document:** update [STATUS.md](STATUS.md), add a [SESSION-LOG.md](SESSION-LOG.md) entry, and update [TECH-STACK.md](TECH-STACK.md) if a decision changed.
6. **Commit:** when the developer says so.

## 5. Working with Claude

| When               | What to say / what happens                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Start of a session | "Read docs/STATUS.md and continue."                                                                                        |
| During a session   | Decisions are explained simply and confirmed before building.                                                              |
| End of a session   | Claude updates STATUS.md and SESSION-LOG.md. If a session ends suddenly, start the next one with "update the session log". |

## 6. Where information lives

| File                               | Contains                               |
| ---------------------------------- | -------------------------------------- |
| [CLAUDE.md](../CLAUDE.md)          | Rules for every session                |
| [PRODUCT.md](PRODUCT.md)           | What we build and why                  |
| [TECH-STACK.md](TECH-STACK.md)     | How we build it, and the decisions log |
| [STATUS.md](STATUS.md)             | Where we are right now                 |
| [SESSION-LOG.md](SESSION-LOG.md)   | What happened in every session         |
| [HOW-WE-BUILD.md](HOW-WE-BUILD.md) | This file: the process and setup       |
| [README.md](../README.md)          | Quick start: how to run the project    |
