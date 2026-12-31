## Project context

Before the first code action in a session: Read `CONTRIBUTING.md`, then invoke
`/project-context`.

`/project-context` holds this repository's words, rules, reasons and fences. Its table
says which references your task needs. Emit the triage line, then Read those.

## General Rules

- Do not manually edit files managed by CLI tools. E.g. skills-lock.json, pnpm-lock.yml, etc
- Add a mermaid diagram wherever markdown reaches a human reader and a diagram aids understanding — GH issues, PRs, comments, form submissions. There it goes near the top.
  - Agent-only writing carries prose alone: skills, `docs/*`, project context, etc.
- **Git is the changelog.** Present tense only; no "used to" / "previously".
  - Exception - **Chesterton's Fence**: state the trap, not the timeline.
  - "`--no-folding` breaks `~/.agents`" = fence. "we tried it last week" = changelog.
- **One logical change per commit and per PR.** Judge by purpose, not size: a revert undoes all of it and nothing else. A squash merge makes a PR one commit, so commits inside it split nothing.
  - Tidy first: a refactor the change needs goes ahead of it, in its own PR.
  - A task that holds several logical changes, each worth merging alone: propose the split into PRs before you code.
- **A commit body carries the why.** Its reader has the diff, not the conversation, and needs the reason to make the same change on paths the diff never touched.
- Reference an issue or PR as `owner/repo#N` in commit messages and PR bodies: a commit can land in another repository, where `#N` names a different item.
- Use `ctx7` CLI for technical documentation search
- **Wall-clock time, CPU and RAM are one budget, shared with other agents on this machine.** Plan around heavy steps — tests, type checks, builds, servers, browsers, and any other you spot — so that a proven change takes the least of it. Stop what you started, and delete your temp files; a test deletes its own.

## Core Engineering Principles

These apply to every change you make. They are not optional style preferences.

- **Make architectural decisions for the long term. Do not accept a stopgap that only works for now and is meant to be replaced later.**
- Do not preserve backward compatibility. Remove obsolete paths instead of adding compatibility layers, fallbacks, or migrations.
- Grow the system in layers. Start from the smallest version that works end to end, and add each new capability on top of a product that already works. Never trade a working product for unfinished complexity.
- Keep components modular and concerns clearly separated.

## Prefer a Single Source of Truth

Do not duplicate knowledge that already has an authoritative source.

When a value, rule, configuration, or behavior is defined elsewhere, reference, import, or derive from that source instead of copying it. This applies to prose as much as to code — issues, PR descriptions, docs, and comments.

Examples:

- **Node.js version:** Do not hard-code the version in documentation, scripts, or CI if the repository already defines it in `.node-version`, `.nvmrc`, or another canonical runtime configuration. Reference or read from that source instead.
- **pnpm version:** Do not repeat the pnpm version across documentation or tooling when it is already defined in `package.json`, such as through the `packageManager` field. Reference or derive it from there.
- Import a shared constant instead of redefining the same value in multiple modules.
- Read configuration from its canonical source instead of maintaining parallel copies.
- **Repository content quoted in prose:** When an issue, PR description, or doc refers to something that lives in the repository — a list in `README.md`, a set of supported options, a config schema — point the reader at that location instead of pasting the content. The pasted copy goes stale the moment the source changes, and readers then trust the wrong one. Write "see the supported providers list in `README.md`" instead of reproducing the list.
- **Magic numbers in prose:** Name the list or item instead of hard-coding its count or position ("the five sections", "section 4").

Before adding duplicated information, check whether a canonical source already exists. If it does, use that source.

Apply DRY to duplicated **knowledge**, not merely similar-looking code. Do not introduce abstractions solely to eliminate harmless code repetition when doing so would reduce clarity or increase coupling.

## Comments

A comment explains why, never what. A comment explaining what the code does means the code needs to
be clearer: rename or extract until it reads plainly, then drop the comment.

- Keep every why the code cannot show — a reason, a constraint, a fence — in the fewest words that
  carry it.
- Name the term `/project-context` defines; the term replaces the explanation. A concept two comments
  must explain lacks a term: add it to the glossary, then name it in both.
