# Changelog

Versions are git tags `vX.Y.Z` on `main`; pushing a tag also runs the **Sync skills** workflow.
How to pick the number and cut a release: "Releasing a change" in the [README](README.md#releasing-a-change).

## Unreleased
- `research-approve-build-verify`: in the red step, the test asserts on one field at most through `extracting` or `returns`, never `extracting` with several functions, and never unboxes a stub's return value, because both throw a `NullPointerException` on a `null` instead of failing the assertion.
- `research-approve-build-verify`: every PR gets a design map, one-line fixes and docs-only PRs included, matching the `pr-design-map` trigger and `design-rulebook` SC-6; the full process adds the ADR and the contract logs.
- `research-approve-build-verify`: the red step fails on its assertion, not on a compile error: a new type, method, field or constant gets a stub in the `test` commit with the default body a Java IDE generates (`return null;`, `return 0;`, `return false;`, an empty `void` body; never a throw). QA check 8 checks both at that commit, and that no stub body is left at the PR head. The test asserts on the returned object, never on a field read from it first, so a `null` fails on the assertion; a primitive stub's first test expects a value other than the default.
- `research-approve-build-verify`: the build step and the example report name the `tdd` skill, not the third-party `test-driven-development`.
- `research-approve-build-verify`: a refactor the ask needs first is its own slice, one PR per item of its proposal, before the feature slice. It pins behavior with characterization tests first, and QA checks the pin commit comes before the refactor commits; other clean-up of code the slice touches stays in the slice. The example proposal uses a handler-map entry and a method on the status instead of a branch.
- `research-approve-build-verify`: the PR description carries a `Skills loaded:` line that names every skill loaded for the slice, so a grader can read it from the PR.
- Sync setup: the GitHub App's client ID now goes in the `SKILLS_SYNC_CLIENT_ID` variable, replacing the app ID in `SKILLS_SYNC_APP_ID`. Nothing was configured under the old name.
- CI: every workflow action runs on Node 24 (`actions/checkout` v7, `actions/create-github-app-token` v3, `peter-evans/create-pull-request` v8).
- `research-approve-build-verify`: an analyst that claims a complete list (every consumer, all call sites, no other use) gives the search pattern, the folders searched and what it left out, and the proposal carries the left-out part as a risk or searches it first, so a partial search is not read as the full set.
- `research-approve-build-verify`: the fallback SC-1 line counts a cited page as a source only when it was fetched and read, to match the `design-rulebook` text.
- `research-approve-build-verify`: the Phase 6 report names the delivery state (written, committed, pushed, PR open, CI green, merged): the last one checked where the change lands, and the command that showed it, so the next session's sync checks a claim instead of asking "was it pushed".
- `research-approve-build-verify`: the proposal header carries a third line, `- **Base:** <commit>`, the commit the analysts read, and QA first confirms that the branch and the start of the diff match the proposal, so a `path:line` in an approved proposal can still be resolved after the build.
- Claude Code plugins: `.claude-plugin/marketplace.json`, an exact copy of `.github/plugin/marketplace.json`, lets Claude Code add this repo as a marketplace and install each skill as a plugin. `ci/check-copilot-plugins.sh` fails when the copy is missing or differs.
- Every `plugin.json` carries a `version`, the repo's version (`1.0.0` until the next release), so an installed plugin is named by its release and not by a commit. The release PR sets the new number.
- Sync: a target can name a repo of this repo's owner without the owner (`repo: list-assistant`); the matrix script fills it in from `GITHUB_REPOSITORY_OWNER`. `list-assistant` is the first target, for `pr-design-map` and `research-approve-build-verify`; it syncs once the skills-sync GitHub App is installed there and the two settings under 'One-time setup' exist.

## 1.0.0 - First versioned release (2026-11-01)
- `research-approve-build-verify`: adds a feature to an existing app in phases: sync, parallel read-only research, a design proposal that waits for approval, TDD build, fresh-context QA and an evidence report. It recalls kept lessons, extracts a shared step before its third copy, and keeps tests off real time.
- `pr-design-map`: one visual-only, color-coded page per pull request: diagrams, JSON, type hierarchies, and a tile per file with line counts and links to the changes.
- Sync tooling: on each `v*` tag, the **Sync skills** workflow copies the skills into the app repos listed in `sync/targets.yml` and opens one pull request per repo and branch. The list is empty in this release.
- `docs/skill-sync-proposal.md`: how the GitHub, claude.ai and Mac copies of a skill stay in step, with decisions D-SS-001 to D-SS-008.
