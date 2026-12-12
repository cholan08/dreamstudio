# Lov-it

Web-based 3D presentation app for an interior / cabinet design company. Product name **Lov-it** since 2026-12-12; code, packages and hosting still use the old working name `dreamstudio`.

- What we're building: [docs/PRODUCT.md](docs/PRODUCT.md)
- How it's built: [docs/TECH-STACK.md](docs/TECH-STACK.md)

## Requirements

- Node.js 24 (24.15 or newer recommended)
- pnpm 12 — install once with `npm install -g pnpm@12`

## Run it

1. Create `apps/server/.env` from `apps/server/.env.example`: the Neon **dev** branch connection string in `DATABASE_URL`, and a random `BETTER_AUTH_SECRET` (command in the file).
2. Then:

```bash
pnpm install     # install dependencies (first time, and after pulling changes)
pnpm --filter @dreamstudio/server db:deploy   # create the database tables (first time / new migrations)
pnpm dev         # start everything
```

Then open **http://localhost:5173**. The server runs at http://localhost:3000/api.

The very first time, the app asks for the company name and creates the first **admin** account. Admins add other people on the **Users** page.

Stop with `Ctrl + C`.

## Other commands

| Command          | What it does                    |
| ---------------- | ------------------------------- |
| `pnpm build`     | Build all apps and packages     |
| `pnpm typecheck` | Check all TypeScript for errors |
| `pnpm test`      | Run the tests                   |
| `pnpm format`    | Format all code with Prettier   |

Convert a Cabinet Vision file without the app (after `pnpm build`):

```bash
node packages/importer/dist/cli.js samples/<folder>/<file>.vok
```

## Folders

| Folder              | What it is                                          |
| ------------------- | --------------------------------------------------- |
| `apps/client`       | React + Three.js app (what designers use)           |
| `apps/server`       | NestJS API (and the background worker from M1)      |
| `packages/shared`   | Types and validation used by client and server      |
| `packages/importer` | Cabinet Vision → 3D converter (built in M1)         |
| `docs/`             | Product and technical decisions                     |
| `samples/`          | Client sample files — confidential, never committed |
