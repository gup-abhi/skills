---
name: code-review-everything
description: Review a diff or PR through every review lens the change needs (spec, standards, breaker, cross-file, tests, design, simplicity, performance, privacy and security, plus UI and native specialists when those files change), one hunter subagent per lens, then verify every finding and return one consolidated list. Costs up to 10-15 subagents plus validators, so use only when the user asks for it by name or for an "everything" / full-lens review.
argument-hint: "[PR number, branch, or path; default is the current branch against the default branch]"
---

# Code review: everything

Target: `$ARGUMENTS`. You orchestrate; each lens has one **hunter** subagent, and **validators** try to disprove what the hunters report. The skill is read-only: it reports, and fixes, commits or PR comments wait for the user to ask.

## 1. Scope

Find the base branch `BASE` once: `git symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`), else `main`, else `master`. If the project's instructions (`CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`) name a different integration branch, use that.

| Target | Base and head |
|---|---|
| empty, uncommitted changes exist | working tree against `HEAD` (`git diff HEAD`, and `cat` untracked files) |
| empty, clean tree | `BASE...HEAD` |
| branch `B` | `BASE...B` |
| PR `N` | `gh pr view N --json baseRefName,headRefName`, fetch both, `origin/<base>...origin/<head>` |
| path `P` | `BASE...HEAD -- P` |

Capture once: the diff command, `git log --oneline` for the range, and the changed-file list with changed-line counts.

Done when the refs resolve and the diff is non-empty. An empty diff ends the skill with "Nothing to review".

## 2. Roster

Find the spec, in this order: issue references in the commit messages or PR body (fetch with `gh issue view`, or the tracker the project's instructions name), a file under `docs/`, `specs/` or `.scratch/` matching the branch or feature, then ask the user. With no spec, the Spec lens is skipped.

Find the project's standards sources: `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `CODING_STANDARDS.md`, and any other file that documents how code is written here. Find the architecture doc if one exists (`ARCHITECTURE.md`, `docs/architecture*`, an ADR folder) and any UI or design-system doc.

Read the diff, then pick the lenses from the table: each lens whose "Runs when" signal the change shows. A lens is picked from what the diff contains, not run by default. One floor: when any code changed (not only docs, comments or config), the Breaker runs. When unsure whether a signal is present, pick the lens.

| Lens | Runs when | Hunts for |
|---|---|---|
| **Spec** | a spec exists | Requirements missing or partial; behaviour nobody asked for; requirements implemented wrongly. Quotes the spec line. |
| **Standards** | added or rewritten code that a standards source or the smell baseline governs (not a one-line tweak, a rename, or docs only) | Breaches of the project's standards sources (cite the file and rule), plus the **smell baseline** below. Skips what lint, the type checker or other tooling already enforces. |
| **Breaker** | any code changed (the floor), one hunter per ~800 changed lines | Reviews as an attacker: concrete inputs and states that fail. Empty, null, huge or malformed input; races and double submits; the process killed mid-write; network loss and partial writes; concurrent edits; garbage or missing output from external services or models. |
| **Cross-file** | 2+ files changed | Reads the whole diff at once: broken caller/callee contracts, a changed type or schema with a stale user, mismatched serialization or storage formats, ordering between layers. |
| **Tests and docs** | tests changed, new or changed logic (branches, parsing, state, error paths), or code a doc describes | For each changed test, how it would still pass with the code broken: vacuous assertions, mocks that hide the bug, a path never reached. Risky new logic with no test. Docs the code now contradicts. |
| **Design** | a new file, module or export; a new import between layers or modules; logic moved between files | Whether the change sits in the right module per the architecture doc (or, without one, the existing layout): business logic in a view, a lower layer importing a higher one, a new dependency direction, a second home for an existing concept. |
| **Simplicity** | new functions, types, options, parameters or abstractions, or more than ~50 added lines of logic | Lines the change does not need: an existing helper it could reuse (name the helper), speculative options or abstraction, dead code it adds, names or flow a reader has to decode. |
| **Performance** | queries or storage access, loops over collections, render or UI-thread code, network calls, payloads, caches, or work on a hot or request path | Slow paths: queries in loops or without an index, repeated expensive calls, blocking work on a UI or request thread, re-renders from unstable props, unbounded lists, memory or payloads. |
| **Privacy and security** | auth, sessions, tokens, secrets, crypto, storage, network, logging, analytics, routes, permissions, user input at a trust boundary, or personal or user-authored data | See **Privacy and security brief** below. |
| **UI and accessibility** | UI files (components, screens, pages, styles, templates) | Breaches of the project's UI or design-system doc if one exists, plus: missing accessible labels, text that clips at large font sizes, motion with no reduced-motion equivalent, focus and reading order, contrast, copy that pressures the user or claims a state that is not true. |
| **Native** | `android/**`, `ios/**`, native modules, build plugins, app config, a native dependency in the package manifest | Read-only: native-build and device risks (permissions, manifest or entitlement changes, ABI and version mismatches, platform-only behaviour), and the exact device check each one needs. |

**Project specialists.** If the repo defines its own reviewer agents (for example `.claude/agents/*.md`) whose description covers changed paths, run each matching one as an extra lens with its own brief, and prefer it over the generic lens it overlaps (for example a project privacy reviewer replaces the generic Privacy and security lens).

Give auth, payments, storage, crypto, sync and migration files their own Breaker batch, so the riskiest code gets a full hunter.

**Small diff.** When fewer than ~100 lines of code changed (not counting docs, comments or config), one hunter carries every picked lens instead of one hunter per lens. Extra agents add cost but little coverage on a change that size. Step 5 still runs in full.

Done when you have told the user the roster: each lens picked with the signal from the diff that picked it, each lens skipped with the reason, and the hunter count (one, for a small diff).

### Smell baseline (Standards lens)

Fowler code smells (_Refactoring_, ch.3). A documented repo standard always wins: where it endorses something below, suppress the smell. Each smell is a judgement call ("possible Feature Envy"), never a hard violation.

- **Mysterious Name**: a name that doesn't reveal what it does or holds. → rename; if no honest name comes, the design is murky.
- **Duplicated Code**: the same logic shape in more than one hunk or file. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move it onto the data it envies.
- **Data Clumps**: the same few fields or params travelling together. → bundle them into one type.
- **Primitive Obsession**: a primitive or string standing in for a domain concept. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurring. → polymorphism, or one shared map.
- **Shotgun Surgery**: one logical change forcing scattered edits across many files. → gather what changes together into one module.
- **Divergent Change**: one module edited for several unrelated reasons. → split so each changes for one reason.
- **Speculative Generality**: abstraction, parameters or hooks for needs the spec doesn't have. → delete; inline until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly delegates onward. → cut it, call the real target.
- **Refused Bequest**: a subclass ignoring most of what it inherits. → drop the inheritance, use composition.

### Privacy and security brief

Work read-only. Trace concrete data flows; do not rely on naming. Check that secrets, tokens, credentials, keys and personal or user-authored data do not cross a boundary they shouldn't: logs, analytics and telemetry, crash reports, error messages, URLs and route parameters, notifications, accessibility labels, request bodies to third parties, caches and storage. Check authentication and session lifecycle (login, refresh, logout, revocation), authorization on every new route or action, input validation at trust boundaries, injection (SQL, shell, HTML, path), cryptographic misuse (weak randomness, nonce reuse, hand-rolled crypto, keys in code), and data deletion paths. Apply any privacy or security doc the project has. Return only verified findings with a concrete trigger → failure.

## 3. Hunt

Spawn every hunter in one message. A small-diff hunter gets every picked lens's row and brief, works through them one at a time, and returns one result object per lens. Each prompt carries the diff command, the commit list, the changed-file list, the spec path if any, the standards, architecture and UI doc paths its lens uses, its lens row (and the smell baseline or privacy brief, pasted in full, for those lenses), and this brief:

- Stay in your lens; the other lenses have their own hunters.
- Read beyond the diff: callers, callees, tests and the docs your lens names.
- Read-only. Read tests; do not run them.
- A finding is concrete: the location, what is wrong, the evidence (trigger and wrong result for a bug, the quoted rule or spec line for a breach, the simpler alternative for a simplification), and the smallest fix. An empty list is a valid result.
- Mark every changed file in your lens's scope `reviewed` or `skipped` with a reason.
- Return `{lens, files: [{path, status, reason?}], findings: [{id, file, line, severity: critical|high|medium|low, summary, evidence, fix}]}`.

Retry a failed hunter once.

Done when every rostered lens has returned or is recorded as failed, and every changed code file is `reviewed` by at least one Breaker. Review a missed file yourself or list it as a coverage gap.

## 4. Merge

Collapse findings that name the same defect (same file, line within ~5), keeping the clearest wording, the highest severity and every lens that reported it. With nothing left, report "No findings" with the coverage and stop.

## 5. Verify

This step always runs, even when every finding is low severity or looks obvious: you do not verify findings yourself. One validator per file that has findings, at most 4 running at once. Each gets that file's findings and the diff command, and tries to **disprove** each one:

- Read the cited code, its callers and callees.
- Check guards, types, tests, and whether a documented decision already settles it: the project's instructions files, `docs/`, ADRs.
- Return per finding `{id, verdict: CONFIRMED | REJECTED | UNCERTAIN, evidence, severity, settle_test?}`, with evidence as `file:line` plus reasoning. A finding that contradicts a documented decision is REJECTED, citing the decision.
- For an UNCERTAIN finding, reading the code did not decide it, so name the test that would: `settle_test` gives the test file, a Given/When/Then, and the result that would confirm the finding and the result that would reject it. Do not write or run the test.

Done when every merged finding has a verdict.

## 6. Report

One consolidated list, in this order:

1. **Confirmed findings**, most severe first: `file:line`, lens or lenses, summary, evidence, smallest fix.
2. **Uncertain findings**, labelled unverified, each with its settle test. Whoever acts on one writes and runs that test first, and the result decides it.
3. **Rejected**: one line each with the reason, so the user can overrule.
4. **Coverage**: lenses run, skipped and failed; files skipped with reasons; counts of reported, confirmed, rejected and uncertain.
5. **Outside this skill**: running the test suite and other automated gates, any device or manual check the Native or UI lens named, and a second opinion from a different model.

## Re-review of fixes (only after the agent fixed findings)

The review ends at step 6: return the findings and stop. Run a re-review only when you, the agent, then fixed confirmed findings in this conversation (because the user asked for fixes). It is a second, smaller pass over just your fix commits or changes, so a fix does not ship a new bug unreviewed. If nothing was fixed, there is no re-review. It runs the same six steps with these changes:

- **Scope**: only the fixes: the fix commits (`git diff <first-fix>^..HEAD`), or `git diff HEAD` if the fixes are uncommitted.
- **Roster**: Breaker, Cross-file and Tests and docs always, because a fix can add a new bug, break a contract another file relies on, or ship a test that passes for the wrong reason. Add each lens that had a confirmed first-pass finding and each path-conditional lens whose paths the fix commits touch.
- **Escalate** to a step 2 roster picked from the fix commits when the fix commits change more than ~150 lines or touch auth, payments, storage, crypto, sync or migration files.
- **Hunt**: every hunter also gets the first-pass confirmed findings and marks each one in its lens `resolved` or `still open`, with evidence.
- **Report**: lead with the first-pass findings and their resolved or still-open status, then the new findings in the usual order.
