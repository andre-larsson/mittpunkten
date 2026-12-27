# AGENTS.md instructions for mittpunkten

<INSTRUCTIONS>
- Primary goal: Mittpunkten, a walking prototype for a horror game set in Eslöv in 1998, published at https://a403.space/mittpunkten/ and linked from the root site.
- Repository: project GitHub Pages site (Vite and three.js, no framework, `base: "./"`, so the build works under any path). The build is one classic script, a leftover from when the game was also a Claude artifact; GitHub Pages does not need it.
- Build: `npm run build` (makes the map, then the page, output in `dist/`).
- Lint: `npm run lint`.
- Preview/dev: `npm run dev`; `npm run preview` serves the build.
- Tests: `npm test` checks the map pack that `npm run map` or `npm run build` wrote. `npm run shots` takes pictures of the build in headless Chrome.
- Sources: `src/` is the page, `tools/build-map.mjs` makes the map from `data/raw` and `data/years`. `README.md` says what each file does.
- Generated files, not to be edited by hand: `public/map/eslov.bin`, `public/map/plan.json`, `public/map/confidence.json` and `public/map/places.json` (`npm run map`, not in git), `public/map/photo-*.jpg` and `photos.json` (`npm run photos`, in git, because the photos they come from are not).
- Data: only sources whose licence allows it. See "What not to use" in `README.md`.
- Names: before adding a name to the game, ask first and suggest a list of options (André, 2026-12-27: "Before adding names, ask first, and suggest list of options").
- Git: commit straight to `main` after each change and push it, once lint, build and tests pass (André, 2026-12-27: "push by default"). A push updates the live site. Do not create a branch unless the user asks for one.
- Deploy: `.github/workflows/pages.yml` lints, builds, tests and deploys `dist/` on push to `main`.
</INSTRUCTIONS>
