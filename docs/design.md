# Design

Requirements: `docs/requirements.md`

The site is a static Vite and TypeScript app with no framework and no backend. All data lives in the browser's localStorage, and Cloudflare serves the built files.

## Layout

| Path | Contents |
| --- | --- |
| `src/cube/` | The cube simulator, move notation, and OLL patterns. |
| `src/data/` | The 57 cases (`cases.json`, generated) and lookups over them. |
| `src/logic/` | Alg checks, setup sequences, stats, and the current alg for each case. |
| `src/state/store.ts` | Saved data, export, import and reset. |
| `src/pages/` | The Algs, Train and Settings pages. |
| `src/ui/` | DOM helpers, case diagrams, the alg and orientation controls, and video embeds. |
| `scripts/` | The script that builds `cases.json`, and its inputs. |
| `tests/` | Vitest tests for the simulator and setups. |

## Cube simulator

Each of the 54 stickers has a 3D position, a facing direction and a color. A move rotates every sticker in its layers by 90 degrees about one axis. This one rule covers face turns, wide turns, slices and rotations, so no move needs special handling.

After an alg runs, the cube is turned back so its centers are in place, since wide and slice moves can leave it rotated. A state's OLL pattern is the 21 top-layer stickers (9 on top and 12 on the sides), stored as a 5x5 grid string. Two patterns are the same case when one is a U turn of the other, so cases are matched by the smallest string among the four turns.

## Algs and orientation

The alg defines the orientation. A case's diagram is always the pattern its alg solves, found by running the alg backwards on a solved cube. Turning the diagram adds a U turn to the start of the alg (merging with one already there), which keeps the alg and the diagram in step everywhere without storing a separate rotation.

A leading `y` rotation is dropped when an alg is picked or saved. Since the diagram comes from the alg, it turns to show the case the way the cube is held after the rotation, and no separate step is needed to keep them in step.

A custom alg is checked when entered. A failing alg is saved and shown in red with the reason (it does not parse, it breaks F2L, or it solves another case). Setups and diagrams fall back to the video's alg until it is fixed.

## Setup sequences

Both modes ignore how the top layer ends up turned and never add U turns.

-   **Shortest:** The candidates are every alg the site knows (the video's, JPerm's alternates, Badmephisto's algs and the person's custom algs), run both backwards and forwards. The shortest candidate that creates the case wins, with the case's own alg winning ties. A true shortest search would need a large search table, and this candidate list already includes short setups such as another case's 6-move alg.
-   **OLL alg:** A table records which case each person's alg creates from a solved top, alone and followed by each other alg (57 × 57 runs). It is rebuilt only when an alg changes, and built in the background when the Train page opens. The trainer picks a single alg if one exists, then a pair, and falls back to the shortest setup. Algs for learning and finished cases are preferred, and ties are broken at random. With the default algs, 32 cases have a single-alg setup and the other 25 have a pair.

## Trainer history

Each attempt stores its case and its setup when it is created, so going back shows exactly the same attempt. Going forward replays later attempts before a new one is made. Saving a time on an attempt that already has one replaces it, which lets a person go back and redo a bad solve. Switching setup modes rebuilds the setup of every attempt without a saved time. So does changing an alg or orientation, except that a change made on the Train page keeps the current attempt's setup. That setup still creates the case, and the person may already have done it on their cube.

The rotation weighting works out which cases are left in the current round by replaying the history, so it needs no state of its own. A case counts once it has been shown, even if it was skipped. The history is not saved, so reloading the page starts a new round.

## Saved data

localStorage holds one JSON object with three parts: settings (including trainer selections), case data (statuses and custom algs) and solve times. Export, import and reset each work on any combination of the parts. Loading fills in defaults for anything missing, so older or partial exports still load.

## Video

Embeds use youtube-nocookie.com with `start` and `end` set to the case's segment. The Algs page loads a video only when its button is pressed, since 57 embeds at once would be slow.

Videos open in a large overlay, since the small embeds are mostly covered by YouTube's controls. Clicking the video moves keyboard focus into YouTube's iframe, where key presses never reach the page, so the overlay takes focus back after each click to keep Escape working. The Train page does the same for its small embed to keep Space on the timer.

The Train page keeps its layout elements between renders and replaces the video's iframe only when the case changes. Rebuilding the iframe on every timer press would reload the video and make it flash.

Replaying a clip seeks the loaded player with YouTube's postMessage API instead of loading a new iframe. If the player has not answered yet, a replay falls back to loading a new iframe.

While the browser reports that it is offline, each embed holds a message instead of the iframe. The `online` and `offline` events swap the two in place, without a page render, so a running solve or an open alg editor is not disturbed. A device connected to a network with no internet access still counts as online, so the embed shows the browser's own error there.

## Offline use

`vite-plugin-pwa` generates a service worker at build time (configured in `vite.config.ts`). It saves every built file on the first visit and serves the site from that copy. After a deploy, the first load still shows the old version while the new one downloads, and the next load shows the new one. The service worker takes over without a reload. This is safe because the site is a single script with nothing loaded later, so an open page never needs files from its old version. The dev server has no service worker. Use `npm run build` and `npm run preview` to test offline use.
