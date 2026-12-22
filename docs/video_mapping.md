# Video Mapping

Each case's default alg, orientation, group and video timestamps come from JPerm's video "[New] Rubik's Cube: All 57 OLL Algorithms & Finger Tricks" (https://www.youtube.com/watch?v=vU6HsK3hvQs). This doc explains how that data was gathered so it can be checked or redone.

## Sources

-   **Video description:** It lists all 57 algs by OLL number and the start of each chapter (All Edges Oriented, T Shapes, and so on). The chapters are the site's groups.
-   **Video frames:** Each case segment shows the case diagram, its OLL number and its alg in the top-left corner. The description has no per-case timestamps, so they come from the frames.
-   **JPerm's site:** https://jperm.net/algs/oll lists alternate algs and each case's probability. They were read from the page's data file as text, not run.
-   **Badmephisto's site:** His OLL page is offline, so the algs were read as text from the Wayback Machine's 2017 copy (http://web.archive.org/web/20170714134634/http://badmephisto.com:80/oll.php). His case numbers are his own learning order, so each alg was given the standard number of the case the simulator says it solves. His brackets and trigger parentheses are kept, and his comments were left out. Two algs on the page end rotated, so a final `x` was added to his algs for OLL 55 and OLL 9. These are in `scripts/data/badmephisto_algs.json`.

## Process

1.  The video was downloaded at 720p with `yt-dlp`.
2.  `ffmpeg` read the top-left corner of every frame at low resolution. A jump in that region marks a cut, which gave the start and end of each case's segment to within a frame. A segment ends at the next case, at the title card before the next group, or at the fade to the credits.
3.  A frame from each segment was cropped and read by hand, which gave the on-screen alg, written as shown with its trigger parentheses. These are in `scripts/data/video_segments.json`. The site shows these on-screen algs, and the build checks that each is the same moves as the description's alg.
4.  `npm run build:cases` (`scripts/build_cases.ts`) checks everything with the cube simulator and writes `src/data/cases.json`:
    -   The description algs define each case's number, by the pattern each one solves.
    -   Each segment's alg is matched to its case by the pattern it solves, and must expect the same orientation as the description's alg.
    -   Every JPerm alternate and Badmephisto alg must solve its numbered case.
    -   A case's group is the chapter its segment starts in, and its clip is its segment with the start rounded up and the end rounded down to whole seconds, so the clip shows only that case. A segment that ends just after a whole second loses that second too, since YouTube's player stops slightly late.
    -   `scripts/data/clip_exceptions.json` lists the cases where that rounding would cut off a turn, judged by eye from the frames at each clip's start and end. Those clips start a second earlier or end a second later, so they can briefly show the neighboring case or a title card. Tilting the cube to show the case does not count as a turn.

## Orientation

A case's default diagram is the pattern its video alg solves, in the exact orientation the alg expects. It is computed by running the alg backwards on a solved cube, so it always matches the alg. The diagrams in the video match these.
