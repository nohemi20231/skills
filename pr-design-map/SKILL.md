---
name: pr-design-map
description: Use whenever a pull request is opened or updated, or someone asks for the design map of a PR or a design proposal page: a visual-only, color-coded, dyslexia-friendly page (diagrams, JSON, type hierarchies, per-file cards).
---

# PR design map (visual only)

For every PR, one page that shows the design as the code stands on the PR's branch. Visuals and code first: no explanatory paragraphs; the only prose is one short caption under each diagram. Big, well-spaced fonts, no white glare, diagrams and tiles instead of prose, one consistent color per kind of thing.

The page is a fixed template plus data. You write **map.json** only. Git writes **files.json**. The template renders both.

```
template/          index.html, style.css, app.js, fonts/   the default look (Lexend, Slate and three more backgrounds, sticky sidebar or top bar, diagrams that fold behind Hide / Show); never edited per PR
template-classic/  index.html, style.css, app.js, fonts/   the first look (IBM Plex, light and dark, numbered sections, layered columns, cards)
scripts/           pr-files.sh  design-facts.sh  build.sh  shoot.sh  extract-map.sh   git facts for a PR or for a design page, assembly, screenshots, map.json back out of a page
reference/         map-schema.md  style-rules.md           what map.json may contain; what the templates enforce
example/           files.json  design-files.json  map.json   a complete worked example, renders in both templates; design-files.json builds it as a design page
```

Both templates render the same map.json. The default is `template/`; `"template": "classic"` in map.json (or `build.sh -t classic`) picks the other. Keep the template an app's previous map used unless the user asks for the other one.

## Steps

1. **Facts from git, not from reading.** In the app repo:

   ```
   scripts/pr-files.sh <repo-dir> <pr-number> files.json
   ```

   It writes PR number, URL, owner, repo, branch, head sha, base, date, and for every changed file its status, lines added and removed, total lines at head, and the SHA-256 diff anchor. Never type any of these by hand.

2. **Scope.** Find the previous map for the app (title `<App> Design Map: PR #`). Save its `index.html` to disk with a file-based read (never into the conversation) and run `scripts/extract-map.sh index.html map map.json`; an older multi-file map has `map.json` as its own file. Read that `map.json` (a few KB), never the page. Compare:
   - Same PR, new head: `git diff --name-only <previous head>..<head>`. Empty: update `updated` only. Otherwise rewrite only the sections whose `files` intersect the changed files, the `notes` of those files, and `summary`. A section rewritten for this PR drops `carried`.
   - New PR with a previous map: copy `modules`, `layers` and the structural sections (modules, tree, lifecycle, result matrix) whose `files` do not intersect this PR's diff, and give each copied section `"carried": true`: the default template keeps those under one fold bar, "Not changed in this PR", closed at first, after the sections written for this PR, and draws a carried `modules` section without the changed-files grid. A section whose `files` do intersect the diff is read against the code again: rewrite it when the change touches what it shows, and it is this PR's; keep it with `"carried": true` when it does not. Write new `sequence`, `json` and `notes`; `file-tiles` and the grid rebuild themselves from `files.json`. A copied section shows what stands on the branch, so settle it: strip every `NEW` from its `sub`, `name` and `label` strings and drop every `"color": "gold"` (a root that loses gold takes its siblings' module color). `NEW` and gold mean "new in this PR" and belong only to sections written for this PR (user, 2026-11-08: the PR #41 map still marked K1's `TeachItem` and `StoreWord` as NEW).
   - No previous map: write map.json from scratch, starting from `example/map.json`.

3. **Read only what the rewritten sections need.** The diff, the files in it, and their direct importers and callees found by grep. Not whole modules. `wc -l` first; a file over 400 lines in parts; never generated, vendored or minified files. Design docs only when they name a file in the diff.

4. **Write map.json** per `reference/map-schema.md`. A `summary` of what the PR changes: three to six bullets, one short line each, from the diff (rewrite it whenever the diff changes). A `caption` on every diagram section (sequence, modules, hub, tree, lifecycle): one or two sentences, 30 words at most. The first states what the picture shows as a claim the reader can check against it ("No agent talks to another agent"), not a description of its shapes; the second, if needed, names the one exception or the thing that is not drawn. Use the diagram's own names and nothing the diagram or the code does not show; `build.sh` reports a missing or longer caption. A `hub` section is one of step 2's structural sections. Short labels, two to five word `change` notes, code one statement per line with a short comment above each part. Every path in `notes` and `files` must appear in `files.json`. Note the session URL (and name, if known) in `session`; never invent a name. Set `updated` to the publish time in the reader's zone, e.g. `31 Oct 2026 · 1:30 PM CT`.

5. **Build and check.**

   ```
   scripts/build.sh out/ files.json map.json
   scripts/shoot.sh out/
   ```

   `build.sh` fails if the merge lacks app, PR facts, sections or files. `shoot.sh` shoots each background the page has (four for the default template plus a phone view, light and dark for classic). Look at the 2000px crops and `top-phone.png` it produced (rebuilt sections only, in an incremental run), fix map.json, rebuild. Never open the full-height raster.

6. **Publish from disk**, titled `<App> Design Map: PR #<n>`: `out/index.html` only. It carries the CSS, fonts, app.js, map.json and files.json inside it, because claude.ai opens multi-file artifacts only in recent browsers (older Safari shows "This browser isn't supported"). Republishing an older multi-file map: replace mode, so its other files are dropped. Use a file-based publish so no bytes pass through the model. A follow-up refactor PR that only applies the previous map's proposals adds a section to that map, not a new page.

7. Reply with one line and the link.

## Design page (no PR yet)

For a design that has no pull request yet (a design proposal, a Blueprint checkpoint), build a design page. It uses the same templates and the same map.json; the facts differ:

```
scripts/design-facts.sh <repo-dir> "<name>" files.json
```

`<name>` is what the page is called, for example "Checkpoint 2, service map". The script takes the branch, the head commit and the number of uncommitted files from git; write files.json outside the repository. The steps above apply with these differences:

- **Step 1** is the script above. Its files.json has `design` facts, no `pr` and no files; `build.sh` refuses a mix of the two kinds.
- **Step 2:** the previous page is the app's last design page. Compare the design's files themselves with what its sections show, because a design is often uncommitted and `git diff` against the previous head would miss it.
- **Step 3:** read the design's own files, the ones a section is drawn from, in place of a diff. The `summary` says what this design or checkpoint decides.
- **Step 4:** no `notes`. A section's `files` name the design files it was drawn from. `modules` draws the boxes and arrows without the changed-files grid (give no `layers`); `file-tiles` is left out of the page, and `build.sh` says so.
- **Step 5:** `build.sh` needs `design.name` where a PR map needs the PR facts and files.
- **Step 6:** the page is titled `<App> Design: <name>`, and shows the design's facts where a PR map shows the PR's.

## Rules

- Everything shown must come from `files.json`, the code or the design docs on the branch. Don't invent classes, fields, paths, counts or links.
- Nothing bulky goes through the model: no base64, no whole-file pastes, no full-height screenshots, no reading a rendered page. Compute on disk, publish from disk.
- Never restyle per PR. Styling lives in the templates; a style change is a template change with `reference/style-rules.md` as the spec. Switching template is a map.json change (`template`), not a style change.
- Proposals (section type `proposal`) are design only. No code changes until the user approves.
- When the user comments on a page, fix that spot in map.json, rebuild, republish `index.html`, and answer in the comment thread.
