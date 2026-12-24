---
name: research-approve-build-verify
description: Use when adding a feature that touches several files, modules or services of a codebase that already works. Not for a one-line fix, a config tweak or a small isolated change, which a single agent does with TDD (the tdd skill, when installed). Runs parallel read-only research, a design approval gate, a TDD build, fresh-context QA and an evidence report.
---

# Research, Approve, Build, Verify

A workflow for adding a feature to a codebase that already works and must keep working. No single agent both builds and grades the work, and no code is written until the user approves the design.

Skip this workflow for one-line fixes, config tweaks or small isolated changes; use a single agent with TDD instead. Use it when the feature touches several files, modules or services. Docs-only PRs skip the workflow but not the check: before merge, one fresh `read-only-analyst` (see Agents) compares every claim in the docs with the code, and the author never merges its own unchecked docs PR. Every PR, these included, gets its design map (`pr-design-map`).

Skipping the workflow does not skip the kept lessons. A quick fix has no design, so it reads the lessons for the code, the tests and the checks before the PR, each at its own step, and writes the two lesson lines in the PR description (see "Kept lessons").

Prefer small slices. When a proposal touches several modules or would add thousands of lines, propose splitting it into PRs that each deliver one behavior. When research shows the ask needs a refactor first (the check in the `refactor-proposal` skill), that refactor is its own slice, one PR per item in its "What changes" list, before the feature slice. A refactor slice pins behavior first: the validation table (`refactor-proposal`, "Automate the validation") is committed as `test(<module>): pin ...`, and each pinned test is shown able to fail (`tdd`, "Pinning code that already works"). Then come `refactor(<module>): ...` commits with the suite green. In place of QA check 8, QA checks that the pin commit comes before the first `refactor` commit and that no pinned expected value changes after it.

## Phase 0: Sync (two minutes, every session)

Before any research: `git fetch`, list open PRs (`gh pr list`, or the GitHub tool when the `gh` CLI is not installed), `git log --oneline main..HEAD`, and read the resume line in `docs/architecture/STATE.md`. If that file does not exist, say so in the first message and treat the branch and PR list as the whole state; do not create the file unless the user asks. Create the workflow's agents when the session does not offer them (see Agents). When another Claude session may be working on the same repo, check which branches it owns and agree that only one session merges to main. A slice, a refactor PR and a design map all start from this known state; skipping it cost the 2026-10-30 session several rounds of "was it pushed, was it approved".

## Approval mode

Each checkpoint shows the recommended option first. The user approves the list of slices once per increment (one line per slice). After that, a slice proposal waits for the user only when it carries an ask-list item (`design-rulebook` SC-7), a contract change, anything hard to reverse, or a design check that still says NEEDS WORK; otherwise show it (one screen) and continue to Phase 3. Without an approved slice list, every proposal waits as before. When the user has said "auto-approve" (or "continue with my recommended options") for the session, the recommended option counts as approved: record the decision with the date in `docs/architecture/STATE.md` (or in the PR description when the repo has no such file) and move on. Contract changes, anything hard to reverse and a design check that still says NEEDS WORK wait for the user.

## Scope rules

The SC ids come from the `design-rulebook` skill. When it is installed, its text is the rule; otherwise these lines are. The refactor sentence of SC-4 below holds either way.

- **SC-1 Source or park.** An item enters scope only with a source: the user's words, a cited production failure that would hit this deployment, or a cited law, carrier or platform rule that applies to it. A cited page counts as a source only when it was fetched and read; a search-result snippet or memory does not. Anything else is one line in `docs/parked.md`.
- **SC-4 Slice cap.** One PR, about 500 changed production lines (tests excluded), at most 5 technical defaults. Over the cap, cut to the part the user can use and park the rest; the cut is not a question. A refactor that a sourced item needs, by a named rule of the four design skills, has that item's source: over the cap it becomes its own slice before the feature, never a parked item.
- **SC-6 Process fits risk.** Default is the light loop: research, a one-screen proposal, the scope and design checks, TDD, one QA pass, a PR with its design map. Full process (ADR, contract logs) only for a new module or service, a change to a contract between modules, or a new outside service.
- **SC-7 Ask-list.** Ask the user only about money (a new paid service, or more than $5/month added), anything hard to undo (deleting data, registrations, external accounts), a request that would exceed twice the slice cap, or behaviour that notifies the user more often or changes what happens to their data.
- **SC-9 Size.** Each PR reports production, test and doc lines and open items. Flag docs growing faster than code, or open items rising three PRs in a row.

## Kept lessons

A project may keep lessons from earlier PRs. Every code change reads them, each one at the step that has to follow it:

| Section | Read it | Here |
|---|---|---|
| `design` | before the proposal | Phase 1 |
| `code` | before the first code edit | Phase 3 |
| `tests` | before a test is written or changed | Phase 3 |
| `checks` | before the PR opens, and before the QA when one runs | Phase 4 |

- **With the `agent-grade-and-learn` skill installed**, print a section with its script, and do not open the lessons file whole: `python3 -I <that skill's folder>/scripts/lessons_for.py code tests`. When that script is not there, the installed copy is older than the sections: read its lessons once, before the first edit, a quick fix included, and leave the `Lesson sections read:` line out.
- **With another lessons file**, search it at each step for the behavior and the files being changed, and read only the lessons that match. The first line then holds the names from the table for the steps at which you searched.
- **With no lessons**, write `Lesson sections read: none` and `Lessons used: none` in the PR description and go on.

Follow the lessons that match the change. The PR description says what was read and what was followed, one line each. A grader reads both, so name only sections that were read and lessons that were followed, those of the design included. When nothing matched, the second line reads `Lessons used: none matched`, with the words you searched for when you searched. "None looked up" is not an answer: look before the PR opens.

```
Lesson sections read: code, tests, checks
Lessons used: L-015, L-050
```

## Agents

Apart from the optional `gatekeeper`, the subagents this workflow launches are two agent definitions, kept next to this file in `agents/`. A definition lets the harness enforce what a prompt can only ask for: the tool list.

| Agent | Tools | Launched for |
|---|---|---|
| `read-only-analyst` | Read, Grep, Glob | the three research roles (Phase 1), the scope and design checks when there is no `gatekeeper` (Phase 2), the docs-only check |
| `qa-verifier` | Read, Grep, Glob, Bash | independent QA (Phase 4): runs suites and reads git; no editing tools, and its rules forbid changing code, tests, docs or config through the shell |

**Create them before the first launch** (in Phase 0, when the workflow runs). For each agent the session does not already offer:

1. Copy `agents/<name>.agent.md` to `.claude/agents/<name>.md` in the project, unchanged. Claude Code and the Copilot CLI both read that folder. Use the file tool, not a shell `cp`: a sandboxed shell is denied that folder.
2. Name the files you created in the first message.
3. Commit them alone, before any other commit on the branch: `chore(agents): add research-approve-build-verify agents`. They are tooling and do not count toward the slice cap (SC-4).

Never overwrite a copy that is already there. When it differs from the definition here, say so in the first message, keep using the copy, and replace it only when the user says so.

Claude Code usually offers a new agent within seconds, without a restart. When the session still does not offer it (a session that had switched into a git worktree did not, 2026-11-21), use the fallback below for this session; the named agent is there from the next one.

**Launch them by name**, the independent ones in a single message so they run in parallel. An agent starts with an empty context, so the brief is all it knows. Send what its phase lists (for a research role: the feature request in the user's words, the role and its points, and the matching lessons), as file paths rather than pasted contents. Leave your own conclusion out; an agent that is handed the expected answer tends to return it.

**Check that nothing changed.** A tool list does not cover the fallback, and `qa-verifier` has a shell. So record these four lines before every launch (`gatekeeper` included; once for agents launched together) and again after the last report:

```
git rev-parse --abbrev-ref HEAD
git rev-parse HEAD
git diff HEAD --binary | git hash-object --stdin
git status --porcelain
```

Take the first record for `qa-verifier` after your own full test run, not before it, so that what the suite rewrites (a formatter, a lockfile, generated files) is already in the record. While an agent runs, do not change files and do not run installs, builds or tests yourself. Then compare:

- All four are the same: continue.
- Only the status list differs, and every changed line is a new `??` entry: untracked files appeared, usually test output that `.gitignore` does not cover. Continue, and name those lines in the Phase 6 report.
- Anything else differs (the branch, the commit, the diff hash, or any other line of the status list): a tracked file, the index or the history changed while the agent ran. Stop, and show the user `git status --short`, `git diff HEAD --stat` and, when the commit moved, `git log --oneline` from the recorded commit to `HEAD`. Do not undo it yourself.

The check does not see a push, a change outside the repository, or a change to a file git does not track (ignored, or already untracked before the launch).

**When the harness cannot run them** (it has no named agents, `.claude/agents/` cannot be written, or the session does not offer an agent you just created): read the definition, put its body (everything below the frontmatter) at the top of an ordinary subagent's prompt, and state the tool list in the brief. Where that subagent has no search tool of its own, allow it read-only shell commands for searching, and nothing that writes. Say in the Phase 6 report that the agents ran through the fallback: the tool limits were asked for, not enforced.

**Writing a definition.** A definition holds what stays the same from slice to slice: the job, the tool list, the rules and the shape of the report. Checklists stay in this file and travel in the brief, so a project's copy does not go stale when a checklist changes. The frontmatter has three fields: `name` (the file name without `.agent.md`), `description` (when to launch it and what it never does) and `tools` (the shortest list that does the job; leaving the line out grants every tool). It sets no `model`, so the agent runs on the session's model on either harness unless the launch names one, as Phase 1 does in Claude Code. To change one of the two, or to add one to the workflow, edit `agents/` next to this file in the repo this skill comes from, never a project's copy.

## Phase 1: Parallel read-only research

First read the `design` lessons (see "Kept lessons") and give the ones that match the feature's domain and the modules it touches to every subagent below. If the project keeps no lessons, write "Lessons used: none kept for this project" in the proposal and continue.

Before editing anything, launch three `read-only-analyst` agents in parallel (see Agents), one per role below. They are read-only: they must not create, edit or delete files. Give each the feature request, its role and the points under it, and ask for a concise written report with file paths and line references. In Claude Code, launch these three with `model: opus` on the Agent call, through the fallback too; in another harness, leave the model alone.

1. **Integration mapper**: Where does this feature plug in?
   - Affected services, modules, packages and entry points (controllers, handlers, commands, jobs)
   - Configuration (config files, environment variables, profiles, feature flags) and how it is loaded
   - Authentication and authorization paths the feature passes through
   - Data model and persistence touched, including migrations
   - Existing conventions the change must follow: naming, layering, error handling, logging, DTO/mapping patterns

2. **Impact analyst**: What could break?
   - Shared code and libraries used elsewhere
   - API contracts (REST, events, messages) and every known consumer of them, including other services
   - Backward compatibility, schema changes, data migration risks
   - Concurrency, transactions, caching, and performance concerns
   - Anything in the code that contradicts assumptions in the request

3. **Test strategist**: What must be proven?
   - Existing tests covering the affected area and their gaps
   - New unit, integration and contract tests needed, listed as concrete cases
   - A validation matrix: existing behaviors to regression-check × new behaviors to verify
   - Manual test steps where automation is not practical

## Phase 2: Synthesize, scope-check, propose

Merge the three reports into a design proposal. The analysts cannot run commands: run the ones their reports name under "Unverified" before those points go into the proposal. What a report lists as left out of a complete-list search goes into Risks, or is searched before the proposal is written. Present it in this order:

1. **Architecture diagram first**: components touched, new pieces, and how data and calls flow. Then any sequence or data-model diagrams that help.
2. **The design, file by file**: the one that follows `software-design`, `software-architecture`, `refactor-proposal` and `clean-code` best. Open the four skills before choosing it (those that are installed). A smaller diff is not a reason to choose a design. What gets built stays inside the scope table. When a design with fewer changes was passed over, or the skills call for a refactor first, say so in one line with the rule.
3. Risks from the impact analyst and how the design handles each.
4. The test plan and validation matrix.
5. **Lessons used**: each matching lesson id and how the design follows it, or "not relevant" with a reason.
6. **Scope table**: every scope item with its source (`design-rulebook` SC-1: the user's words, a cited failure that would hit this deployment, or a cited rule that applies to it), the estimated production lines against the slice cap (SC-4), and the parked items, one line each, added to `docs/parked.md`.
7. Questions for the user: only ask-list items (SC-7). Decide everything else and list it as technical defaults (at most 5).

The proposal opens with the lines `- **Branch:** <branch>`, `- **Status:** ...` and `- **Base:** <commit>`, then the `- **Design check:**` line once that check has run; before any code, the status reads `APPROVED` with its source (the user's words, or the approved slice list). A PR check or hook may match the first two lines. **Base** is the commit the analysts read: the `git rev-parse HEAD` line of the record taken before their launch (see Agents). With it, a reader can still resolve every `path:line` in the proposal after the build has moved the lines. Check every claim the proposal makes about existing code against the code itself (file and line) before writing it down. Write user-facing text (replies, error messages) word for word in the proposal.

A proposal for a small slice looks like this (headings and order fixed, content illustrative):

```
## Design: order cancellation by customer
- **Branch:** feature/order-cancel
- **Status:** PROPOSED
- **Base:** 3f2a9c1
- **Design check:** SOUND

### Architecture
[diagram: OrderController -> OrderService.cancel -> OrderRepository; emits OrderCancelled event]

### Change, file by file
- src/orders/OrderController.java:88  add POST /orders/{id}/cancel, delegates to service
- src/orders/OrderService.java:140    add cancel(id): rejects unless `status.isCancellable()` (a method on each `OrderStatus` constant)
- src/orders/OrderStatus.java:12      add CANCELLED
- V12__order_cancelled.sql            new status value, no column change

User-facing text: "Order {id} can no longer be cancelled because it has shipped."

### Risks
- BillingService reads OrderStatus (BillingService.java:57): CANCELLED has no entry in its status handler map today -> add the entry and a test.

### Test plan
New: cancel NEW order succeeds; cancel SHIPPED order returns 409 with the text above; event emitted once.
Regression: existing OrderServiceTest and BillingServiceTest suites.

### Lessons used
- L-014 (idempotent state changes): cancel on an already CANCELLED order returns 200, no second event.

### Scope
| Item | Source | Est. lines |
| cancel endpoint + status | user's words | ~60 / cap |
Parked: automatic refund (docs/parked.md)

### Questions for the user
- none (technical default: no automatic refund in this slice)
```

Before showing it, have the proposal checked by an agent that did not write it. Launch the `gatekeeper` once for both checks, with the proposal file, the code files it changes and the paths of the `SKILL.md` files of the design skills that are installed:

- **SCOPE CHECK**: which items have no source. Put the refactor sentence of SC-4 in the brief. Apply its cuts.
- **DESIGN CHECK**: does the design follow those skills, names included. On NEEDS WORK, revise the proposal once and run both checks once more, because the revision can add scope. After that the user decides, so do not start a third round.

When that agent is not installed, or its description names no DESIGN CHECK, give what is missing to a fresh `read-only-analyst`: for the scope, the proposal file and the Scope rules above, asking which items to cut or park and why; for the design, the same files as above and these rules:

- The skills are the standard, not the analyst's taste: every finding names the skill and section it breaks and the design that follows the rule.
- Each new name is judged before its explanation is read.
- The size of the diff is no argument, for or against.
- The answer is SOUND or NEEDS WORK, with at most 2 must-fix findings; the others are notes. Only a must-fix makes it NEEDS WORK.

Write the last design verdict into the proposal, under the Base line: `- **Design check:** SOUND`, or `- **Design check:** NEEDS WORK`, with each open must-fix and your answer to it in one line. Add `(not read: <skill>)` for a design skill the check did not have; with none of the four, write `not run` in place of the verdict. Then stop for approval as the Approval mode says. Do not write or modify any code before the proposal is approved, by the user or by the approved slice list when nothing in the Approval mode makes it wait. If the user requests changes, revise the proposal and wait again.

## Phase 3: Implement with TDD

After approval, build in red-green-refactor cycles, one row of the approved test plan per cycle. Build with `tdd` and `clean-code`. Never write several tests ahead of the code, and never write code for a row before its test has failed. Before the first cycle, read the `tests` and `code` lessons (see "Kept lessons") and follow the ones that match.

1. **Red.** Write one test for the next row. When it names a type, method, field or constant that does not exist yet, add a stub so it compiles: a signature with the default body a Java IDE generates (`return null;` for an object, `return 0;` or `return false;` for a primitive, an empty body for `void`); replace a generated throw or `TODO()`. No line before the assertion calls a method on a stub's return value or unboxes it into a primitive (a stubbed builder in Arrange, `find(id).total()` in Act); Arrange builds new types with their constructors. Assert on the returned object itself (`assertThat(result).isEqualTo(...)`, or one field with `extracting(Order::total)` or `returns(5, Order::total)`; not `extracting` with several functions, `satisfies` or `matches`, which run their function on the `null`), so a `null` fails on the assertion and not with a `NullPointerException`. For a `void` stub, assert on the state the call should change; when the call it should make on one of your own ports is the behavior, check it with Mockito `verify` on a mock of that port, with the exact argument, and write no class only to record calls (`tdd`, "Test doubles"). A failed `verify` is an `AssertionError` too. A primitive stub already returns `0` or `false`, so a test that expects that value passes at once: take a row that expects another value first. A later row that expects the default may pass on its first run; show that it can fail (`tdd`, "Pinning code that already works", step 3). Run the test and confirm it fails on its assertion, not on a compile error or an exception. Commit the test with its stub as `test(<module>): ...`, so the red step is on record.
2. **Green.** Write the least production code that makes that test pass, following the conventions the mapper found. Run the test, then the module's suite. Commit as `feat(<module>): ...` or `fix(<module>): ...`.
3. **Refactor.** With the suite green, clean what the cycle touched: names; extract a copied step when `clean-code`, "DRY", says so; write a repeated value or constructor call once (constant or factory); give a group of parameters that always travel together its own small type; split a class whose imports show it knows too much. Re-run the suite; commit as `refactor(<module>): ...` when anything changed.
4. **Next row**, back to Red.

Tests never depend on real time: inject the clock, await instead of sleeping, and add no test-only overloads to production code.

When every row is green: run the full test suite, run the step 3 checklist and `clean-code` over the code the slice touched (inside the slice, so the PR carries its own clean-up; a separate clean-code audit after the PR means a second PR and a second design map for the same change), and update docs, API specs (e.g. OpenAPI) and the manual test matrix.

A QA fix follows the same cycle: a failing test that reproduces the finding, then the fix, one finding per commit, named after it. A finding of check 9 that changes no behavior has no failing test: fix it with the suite green, commit it as `refactor` or `test`, and show that a test added for code that already works can fail.

Stay within the approved design. If implementation reveals the design will not work as approved, stop and report the problem with a proposed adjustment. Do not improvise a different design.

## Phase 4: Independent QA with fresh context

First read the `checks` lessons (see "Kept lessons") and do what the matching ones ask, so the QA sees the result.

Launch the `qa-verifier` agent (see Agents), which has not seen the implementation reasoning. Give it only the feature request, the approved design, the lessons the build followed, the diff and the checks below. Ask it first to confirm what it is looking at: the branch is the proposal's **Branch**, and the diff starts at the proposal's **Base** commit. When it does not, its report opens with the commits in between, because a `path:line` in the proposal may then point at other code. Then ask it to verify and report pass, fail or not verified, with evidence, for each:

1. Existing behavior still works (regression): run the existing test suites for affected modules and services.
2. The new feature path is covered by tests that actually exercise it.
3. API contracts are unchanged for existing consumers, or changes are backward compatible.
4. Docs, API specs and the manual test matrix agree with each other and with the code.
5. The implementation matches the approved architecture diagram.
6. The proposal's "Lessons used" list was followed, and so were the other lessons in the brief.
7. Tests use an injected clock, no sleeps and no test-only overloads; no value, call or step is copied three times. Every new or changed test follows the project's test-style rules (in `CLAUDE.md` or equivalent), when it has them.
8. Red came first: every `feat`/`fix` commit is preceded by a `test` commit; at that `test` commit the new test compiles and the runner reports a failure (`AssertionError`), not an error, and the commit's production lines are stub signatures, field or constant declarations, and default returns (`return null;`, `return 0;`, `return false;`, an empty `void` body) only. Check at least three cycles, each in a temporary copy of its `test` commit. Stubs are gone: across every `test` commit, not only the sampled ones, `git diff <base>..HEAD` (with `<base>` from the proposal's Base line) adds no `return null;`, and no stub method still has its `test` commit's body at HEAD.
9. The changed code and its tests follow `clean-code` and `tdd`. Open both skills, then answer these for the code and tests this change added or touched, and nothing else:

   | Question | Rule comes from |
   |---|---|
   | Do the names of variables, methods and classes say what they are? | `clean-code` |
   | Is a method too long, or a step written a third time? | `clean-code` |
   | Does each test check one behavior, and does its name say which? | `tdd` |
   | Is everything tested: the approved test list, errors, bad input and the edges? | `tdd` and the approved design |
   | Is each test needed, or does another test already check the same thing? | this check |

   Each finding names the rule and the line. An opinion with no rule behind it is not a finding.

The QA agent reports findings only; it does not fix them. A check that comes back not verified is not a pass: it goes in the Phase 6 report as still open.

## Phase 5: Fix confirmed failures

Fix only failures the QA agent confirmed with evidence. Do not chase speculative issues. Re-run the relevant tests after each fix, and have a fresh `qa-verifier` run check 9 again when it had a finding. Commit one fix per commit, named after the finding it fixes. If a fix would require changing the approved design, stop and ask the user.

## Phase 6: Report

First do what the `checks` lessons ask for after the QA fixes, such as a last full test run. Then write a short report:

- What changed, file by file, in one line each
- Validation evidence: commands run, test counts, pass/fail results, whether the agents ran by name or through the fallback, and what the nothing-changed check found
- QA findings and how each was resolved
- Anything deferred or still open, and whether the PR is graded: "not graded yet" when the session ends before the merge (Phase 7)
- Delivery state: the last state you checked where the change lands, and the command that showed it. The states in order: written, committed, pushed, PR open, CI green, merged. Name the last one checked, never a later one; a success message from one step is not the state of the next
- Size (SC-9): production, test and doc lines changed, and open items before and after

The PR description carries a **Verified** section with this evidence: test commands and counts, plus any diff, sync or manual check run. A claim with no recorded check counts as unverified.

The PR description carries the two lesson lines (see "Kept lessons"). It also carries one line that names every skill loaded for the slice. A grader reads it from the PR, so it works for a build whose session logs are not on the grader's machine:

```
Skills loaded: research-approve-build-verify, clean-code, tdd
```

- List each skill once, in the order first loaded: the ones this session loaded and the ones an agent's report says it loaded. Start the list at the first load and keep it through the slice; a summarized context can drop it.
- Write the bare name: drop any prefix up to the last colon, so `some-plugin:clean-code` is `clean-code`.
- Only skills that were loaded, never ones that would have applied. With none, write `Skills loaded: none`.
- Keep it one line that starts with `Skills loaded:`, and update it when a later commit on the PR loads another skill.

Then one PR per slice, with one line in the change log and a design map (`pr-design-map`, when that skill is installed; otherwise the architecture diagram from the approved proposal goes in the PR description). Clean-up of code the slice touches, including what falls out of the review, stays in this PR when the same suite guards it; any other refactor is its own slice (see the top of this skill).

## Phase 7: After the merge

A slice is not finished at the merge. When the PR is merged while the session is open, by the user or by this session (a session merges its own PR only when the user has said in words that it may), do this in the same session without being asked:

1. Confirm the merge where the change lands (`gh pr view <n> --json state,mergedAt`), not from a success message.
2. When the `agent-grade-and-learn` skill is installed and a commit of the PR touched `src/` or `scripts/`, grade the PR as that skill says. The grader is one fresh agent that did not build the PR: this session gathers the material and launches it, and never scores its own work or changes the grader's scores, its list of corrections or its keywords.
3. Say in one line what was graded, or why nothing was: the skill is not installed, or no commit touched `src/` or `scripts/`.

A session that ends before the merge has said so in its Phase 6 report: the PR is not graded yet.

## Rules throughout

- Never put real secrets, credentials or production data in prompts, tests or fixtures.
- Change only what the approved design needs; no unrelated refactors or formatting changes.
- Match the existing codebase's style over personal preference.
