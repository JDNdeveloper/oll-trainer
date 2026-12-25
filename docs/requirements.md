# OLL Trainer Requirements

A static site for learning and drilling the 57 OLL cases. It is inspired by https://jperm.net/algs/oll and built around JPerm's video "[New] Rubik's Cube: All 57 OLL Algorithms & Finger Tricks" (https://www.youtube.com/watch?v=vU6HsK3hvQs).

## Case data

-   The site includes all 57 OLL cases.
-   Cases are grouped and ordered the same way as the video's chapters (All Edges Oriented, All Corners Oriented, T Shapes, and so on, roughly easiest to hardest).
-   Each case has a per-case video timestamp, a default alg, and a default orientation. These come from the video, which is mapped frame by frame.
-   Each case shows a top-down diagram with side stickers. Yellow is the top color.

## Alg page

-   The alg page lists every case by group with its diagram, its alg, its status, and a video button. The video opens in a large overlay that starts at that case's timestamp, with a button that replays the clip from that timestamp, and Escape closes it. You can learn every case from this page alone.
-   Each group on the alg page can be collapsed. The unlearned, learning and finished counts at the top are filter toggles, all on by default, that hide cases with the statuses turned off. The sort, filters and collapsed groups are remembered in this browser but are not part of export or import.
-   **Status:** All cases start as unlearned. Clicking a case's diagram cycles its status: unlearned, then learning (yellow), then finished (green), then back to unlearned. If the filters hide the new status, the case stays listed for 5 seconds, dimmed and labeled with a countdown ("Hiding in 5..."), before it is hidden. A case whose countdown ends while an alg is being edited is hidden once the editor closes. Changing the status again restarts the countdown, or cancels it if the filters show that status.
-   **Trigger parentheses:** Algs are shown with their triggers in parentheses, as the video, JPerm's site and Badmephisto write them. A custom alg keeps whatever parentheses or brackets you type.
-   **Custom alg:** Each case defaults to the video's alg. You can type any alg instead.
    -   Parsing is generous: it accepts any letter case, extra or missing spaces, brackets, `'` or `’` for prime, `2'`, and so on.
    -   After entry, the alg is simulated to check that it solves the case (ignoring top-layer rotation). An alg that fails is still saved but shown in red.
    -   The alg box wraps onto more lines so the whole alg is always visible.
    -   The editor lists the video's alg, JPerm's alternates and Badmephisto's algs to pick from, each with a small diagram showing how the cube is held for it. Each is labeled with one source in a colored pill: "JPerm video", "JPerm site" or "Badmephisto". An alg from more than one source gets the first of these that has it.
    -   Each case's card shows its status and its alg's source pill beside the case number. If the cards are too narrow to fit the longest combination on one row, the status is hidden on every card, since the border color also shows it.
    -   While the editor is open, the case's diagram turns to match the alg picked or typed, and canceling turns it back.
    -   A leading `y` rotation is dropped from picked and saved algs, and the diagram turns to match, so the alg starts with its first turn.
-   **Custom orientation:** Each case's diagram can be turned so it matches how you hold the cube before the alg. Turning it adds a U turn to the start of the alg, so the alg always matches the diagram. The default orientation matches the video's alg. Every diagram, alg, and setup sequence on the site uses the custom orientation.
-   **Stats:** Each case shows its best time, its ao12 (average of the last 12 solves, dropping the best and worst), and its solve count. The list can be sorted by slowest.
-   **Odds:** The bottom right of each case's card shows how often the case comes up in real solves, such as "1 in 54".

## Trainer page

### Case selection

-   By default, the trainer drills the learning cases.
-   You can turn on any combination of the three statuses (unlearned, learning, finished).
-   You can also drill specific groups, and choose exactly which cases in each group to include.
-   Cases are chosen at random from the selected set. The weighting defaults to rotation (every selected case comes up once, in random order, before any repeats), and can be switched to equal (every case is equally likely each time) or realistic (each case weighted by how often it occurs in real solves). The weighting control is on the trainer page as well as the settings page.

### Setup sequence

Each attempt shows the case diagram and a setup sequence that creates the case from a solved top layer. There are two setup modes:

1.  **Shortest:** The shortest move sequence that creates the case's pattern while keeping F2L solved. The inverse of the alg is acceptable when nothing shorter exists.
2.  **OLL alg:** Another OLL case's alg that, applied to a solved top, produces the target pattern. You practice two algs in one attempt. The trainer shows both the setup alg and the case it solves.
    -   The setup uses the custom algs and orientations.
    -   Top-layer rotation is ignored when matching. The setup is never padded with extra U moves. If the result needs a U, U', or U2 to match the diagram, you do that yourself.
    -   If several algs match, an alg for a learning or finished case is preferred.
    -   If no single alg matches, the trainer chains two OLL algs. If no pair matches either, it falls back to the shortest setup.

### Solve flow

-   The alg and the video stay hidden until the solve is finished.
-   You can reveal the alg and video without solving, with a button or keyboard shortcut, to make learning easier.
-   **Timer:** On desktop, tapping Space starts the timer by default, and a setting (off by default) instead requires holding it for at least 0.6 seconds and then releasing. On phones and tablets, starting always requires holding the timer for at least 0.6 seconds and then releasing, and there is no setting for it. A single tap stops the timer. After a solve ends, whether stopped or failed, the timer starts again the same way, with no separate reset, to redo the same case. Letting go of a hold early keeps the time that was showing. On desktop, clicking the timer does nothing.
-   **Failing a solve:** Escape or the Fail button ends a running solve early as a failure. The Fail button takes the Success button's place while the timer runs, at exactly the same size, so nothing on the page moves. The alg and video appear as after any solve, but the time cannot be saved, so Success is unavailable. You start the timer again to redo the case or move to another attempt. The trainer stays on the failed attempt even when stopping the timer is set to go to the next case. Fail also stays available during the 1-second pause before the next case: it removes the time just saved, brings back any earlier time that it replaced, and stays on the case.
-   After a solve, the trainer shows the alg and the video, which starts at the case's timestamp. One button opens the video in the large overlay, and another plays the clip from the case's timestamp. That button says "Start clip" until the clip first plays, then "Replay clip". On phones, these buttons and the overlay's replay button show only their icons.
-   By default, stopping the timer saves the time, shows it for 1 second, and then goes to the next case. Space does nothing during that pause, and Next or Enter skips the rest of it, even when only one case is selected. With this setting turned off, the trainer never moves on by itself. You mark the solve as a success (button or shortcut) to save the time and move on, or start the timer again to redo the same case. Starting again discards a time that has not been saved. Redoing an earlier attempt that has a saved time keeps that time until a new one is saved in its place. When no solve is running, Escape resets the timer and hides the answer, but never deletes a saved time.
-   **History:** Left and Right arrow keys move to the previous and next attempts. Going back always returns to the exact earlier case and setup, so you can redo a solve you did wrong. Going forward through the history replays the same cases before any new random case is generated. When only one case is selected, Next does nothing at the end of the history (except to skip the pause after a solve), since a new attempt would look the same. Success still saves the time and starts a new attempt of that case.
-   **Status:** A selector under the trainer buttons shows the current case's status and changes it. Changing it only affects which cases come up next: the current case and every attempt in the history stay, even if the new status takes the case out of the practice pool.
-   **Alg and orientation:** Buttons under the case's diagram turn it, and clicking the alg shown with the answer opens the same editor as the alg page. The alg's source pill is at the top right of the answer. Both save the change for the whole site and keep the current attempt's setup. They are unavailable while the timer runs, and the diagram cannot be turned while the editor is open.
-   **History strip:** A strip above the case shows the last 5 attempts (3 on phones) as small, dimmed diagrams with their saved times. Clicking one goes back to it.

### Keyboard shortcuts

Hints in the interface show letter keys in lowercase. They are hidden on phones and tablets, where there is usually no keyboard, but the shortcuts still work there.

| Key         | Action                                   |
| ----------- | ---------------------------------------- |
| Space       | Start or stop the timer                  |
| Enter       | Mark the solve a success and move on     |
| H           | Reveal or hide the alg and video         |
| S           | Cycle the current case's status          |
| Left, Right | Previous or next attempt                 |
| C           | Start or replay the open video's clip    |
| Escape      | End a running solve as a failure. Otherwise reset the timer, keeping any saved time. If the video overlay or alg editor is open, only close it, and during a hold, only cancel the hold |

## Data and settings

-   All data is kept in localStorage: statuses, custom algs, orientations, solve times, trainer selections, and settings.
-   A settings page holds all settings.
-   **Export and import:** All data can be exported to and imported from a JSON file. Each export and import lets you choose any combination of three parts: settings, case data (statuses, custom algs, orientations), and solve times.

## Platform

-   The site must work well on phones (touch timer, responsive layout, video embeds sized for small screens).
-   The site can be installed on a phone's home screen and opens there without any browser UI (`public/manifest.webmanifest`).
-   The site works offline after the first online visit, except for the videos. While offline, "Video unavailable offline" shows in place of each video, and the video comes back when the connection does.
-   A new version downloads in the background and is used the next time the site loads. It never reloads an open page.
-   Stack: Vite with TypeScript, deployed as static assets to a Cloudflare Workers project named `oll-trainer`.

## Meta

-   The repo has a README, an AGENTS.md (with CLAUDE.md symlinked to it), and design docs in `docs/`.
-   A local dev server runs the site during development.
