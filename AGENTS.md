# OLL Trainer

A static site for learning and drilling the 57 OLL cases, built around JPerm's OLL video. Read `docs/requirements.md` for what the site does and `docs/design.md` for how it works.

## Commands

-   `npm run dev`: start the dev server at http://localhost:5173.
-   `npm test`: run the Vitest tests.
-   `npm run typecheck`: typecheck with `tsc`.
-   `npm run build`: typecheck and build to `dist/`.
-   `npm run deploy`: manually build and deploy to the Cloudflare Workers project `oll-trainer`. Pushes to `main` deploy automatically, so this is rarely needed.
-   `npm run build:cases`: rebuild `src/data/cases.json` from `scripts/data/`. See `docs/video_mapping.md`.

## Deployment

Every push to `main` goes live through Cloudflare Workers Builds, which runs `npm test && npm run build` and then `npx wrangler deploy`. A failing test or build blocks the deploy. Other branches are not built. The build settings live in the Cloudflare dashboard under the Worker's Settings > Builds, not in this repo.

## Conventions

-   TypeScript with no UI framework. Pages build DOM with the `h()` helper in `src/ui/dom.ts` and re-render on store changes. Re-renders go through `updateChildren()`, which uses morphdom to keep existing elements, so buttons can show their pressed state.
-   Imports use `.ts` extensions so scripts can run under Node's type stripping.
-   `src/data/cases.json` is generated. Edit `scripts/data/` and rerun `npm run build:cases` instead of editing it.
-   Any change to the simulator, alg checks or setups must keep `npm test` passing. The tests check every video alg and every JPerm alternate.
-   Saved data must stay loadable: add new fields with defaults in `withDefaults()` in `src/state/store.ts`.
