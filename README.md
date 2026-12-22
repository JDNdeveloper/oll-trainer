# OLL Trainer

A practice site for the 57 OLL cases of the 3x3 Rubik's Cube, built around JPerm's video "[New] Rubik's Cube: All 57 OLL Algorithms & Finger Tricks".

-   **Algs page:** every case grouped as in the video, with its alg and a video embed that starts at that case. Click a diagram to mark a case as learning or finished. Click an alg to replace it with your own, which is checked as you type. Turn a diagram to match how you hold the cube, and the alg changes to match.
-   **Train page:** shows a case and a setup sequence to create it from a solved top layer. The setup is either the shortest known sequence or another case's OLL alg, so you practice two algs at once. Time the solve, mark it a success, and go back to any earlier attempt to redo it. The alg and video stay hidden until the solve is done (or you press H).
-   **Settings page:** timer and trainer settings, plus export, import and reset of any part of your data.

Data stays in your browser's localStorage.

## Development

```
npm install
npm run dev
```

Pushes to `main` deploy automatically to Cloudflare.

See `AGENTS.md` for all commands and `docs/` for the requirements and design.
