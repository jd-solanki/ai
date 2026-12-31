---
name: report-upstream-bug
description: Reproduce a dependency's bug minimally, file it upstream, and optionally track it in our repo. Use when a bug traces to an upstream package, or the user asks for a reproduction.
argument-hint: "[the bug, and the package you suspect]"
metadata:
  requires:
    - skill: create-ticket
---

# Report Upstream Bug

Run steps 1 to 3 as they apply, unasked. Step 4 is opt-in.

## 1. Look upstream first

Search the package's issues and pull requests, open and recently closed, by concept.

- **A fix PR exists.** Skip the repro and the filing. Go to step 4.
- **An open issue exists.** You will comment on it instead of filing a new one. Build
  the repro anyway, unless the issue already has one that runs.

**Done when:** you know which case you are in: a PR, an issue, or nothing.

## 2. Build the repro

Build it in a subagent that starts with everything the investigation found: a fork of this
conversation where your harness can fork one, else a brief that carries those findings. The
host conversation stays on its own task. Several bugs get one subagent each, run in parallel. Repro work lives in the worktree below. The host repo's
uncommitted changes belong to someone else, so leave them alone.

Repros live in `jd-solanki/reproductions`, cloned at
`~/Projects/github/jd-solanki/reproductions`. Each repro is its own branch, cut from
`origin/main` (a minimal Nuxt starter) inside a throwaway worktree, so the main
checkout stays on `main`:

```bash
git -C ~/Projects/github/jd-solanki/reproductions fetch origin
git -C ~/Projects/github/jd-solanki/reproductions worktree add -b <branch> /tmp/repro-wt/<branch> origin/main
```

Name the branch `<package>-<bug-slug>--YYYY-MM-DD`, for example
`nuxtjs-better-auth-auth-schema-typed-any--2026-09-26`.

- **Latest:** run on the package's latest release, or on the version the user named.
- **Minimal:** keep only what the failure needs. For a fresh Nuxt project, run
  `new-nuxt <dir>`, which scaffolds the minimal template with pnpm.
- **Red:** a single command fails with the bug's error, as a build, a test or a type
  check. Upstream uses that same command to prove their fix.

If it is not red on latest, stop. The bug is ours, or already fixed. Report that and
file nothing.

Write the README in this shape:

````markdown
# Repro: <what breaks, in one line>

<One or two sentences: what the app does, and what fails.>

| | |
| --- | --- |
| Upstream | <the issue URL, filled in at step 3> |
| `<package>` | <version> |
| `node` / `pnpm` | <versions> |

## Run it

```bash
pnpm install
<the red command>
```

## Expected

## Actual

<the error output, pasted>

## Control

<the one change that turns it green, when there is one>
````

Commit once as `repro: <what breaks>`, then `git push -u origin <branch>`.

**Done when:** the branch is pushed, the README's Run it commands go red, and you hold
`https://github.com/jd-solanki/reproductions/tree/<branch>`.

## 3. File upstream

Run `/create-ticket` against the package's repo, with the branch URL as the
reproduction. If step 1 found an open issue, comment there with the branch URL
instead. Put step 4's question beside the draft, so one reply settles both.

Then put the issue's URL in the README's Upstream row, commit it as `repro: link upstream
issue`, and push. A cleanup run reads that row to decide whether the branch can go.

**Done when:** the upstream issue or comment is live and links the branch, and the
branch's README links the issue back.

## 4. Track it in our repo, on a yes

Ask once per run, covering all its bugs: "Also file a tracking issue in our repo?
Default: no." With no upstream draft to put it beside, ask it in the report. When the user
has already said yes or no, use that answer.

Only an explicit yes files one. A go-ahead on the upstream draft that leaves the question
unanswered is a no.

On a yes, file one tracking issue for each upstream issue, comment or PR, labelled
`upstream` and `tracking`. It links the upstream URL and the repro branch, and says what
the bug blocks here. The yes is its go-ahead: file it straight after the upstream one.

**Done when:** the answer is no, or every upstream issue, comment and PR from this run has
its tracking issue, carrying both labels.

## Fixing it upstream

When you open a PR upstream, prove it by running the issue's repro green against your
change. Write unit tests only when the user asks for them.

## Report back

List the URL of everything you pushed and filed: the repro branch, the upstream issue
or comment, and the tracking issue when there is one.
