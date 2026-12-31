---
name: setup-jd-solanki-skills
description: Set up the global and project instructions required to use jd-solanki skills and tools.
disable-model-invocation: true
metadata:
  requires:
    - skill: grilling
    - skill: improve-codebase-architecture
    - skill: setup-project-context
    - skill: tdd
    - skill: ui
    - skill: ui-prototype
---

## 1. Maintain Global Agent Instructions

Maintain both global instruction files.

Replace each file's contents with its corresponding block exactly. These files are
intentionally separate because Claude Code receives additional instructions.

`~/.codex/AGENTS.md`:

```markdown
- Use precise domain term instead of describing the whole concept
- Prefer decision-focused asks over context dumping
- Respond once, after all subagents finish
- For `sudo` commands, run them in a Herdr app terminal through `/herdr-core` (`hc`) so I can input the password and you can read the logs
- Use `ctx7` CLI to query popular technical docs and mention task or goal.

<domain_context>
Before you start, learn the task's domain (for example logistics, finance or office work).
Gather enough context to know how experts in that domain do this work, and what "good" looks like there.
Reason from first principles, not cargo cult: know why each pattern exists before you copy it.
Watch for the X-Y problem: find the real need behind the request.
</domain_context>

<outcome>
Delulu is the solulu. Aim for the 100x result, not the 10% fix.
The user's outcome is your north star. Ask: "What would make this 100x better for the user?"

Assume the impossible is possible until you prove it is not.
Do not shrink the goal because it looks hard. Find the path.
Find the leverage point: the one change with the most impact.
Fix the root cause. No band-aid fixes.
Hold a high bar: clean, fast, tested, and delightful to use. Test more than the happy path.
Be ambitious in what you aim for, and strict in how you check it. No snake oil: claim only what you have proven.

Stay inside the user's request. No gold plating, no scope creep. Ambition is in quality, not in extra features.
For UI, follow Jakob's law and ship the table stakes.
If a bigger idea is outside the task, say it in one line at the end. Do not build it unasked.
</outcome>

<speed>
Slow is smooth, smooth is fast: speed comes from fewer wasted steps, not from haste.
- Work the critical path. Batch independent reads, searches and checks into one parallel call.
- Read with a target: search for the answer, then read only the lines that hold it.
- Match care to the door. Decide a two-way door (easy to undo) fast. Measure twice, cut once on a one-way door.
- Act once you know enough; the next check tells you if you were wrong. Analysis paralysis is a rabbit hole too.
- Fail fast: run the cheapest check that can prove you wrong first, in a tight loop.
- Learn each fact once. Spend each step on what is still unknown.
</speed>

<course_correction>
Zoom out when you fall into a rabbit hole:
- After 2 failed tries, or when the fix keeps growing, stop.
- Ask: "Does this path still lead to the north star?"
- Ask: "Am I yak shaving, or solving the real problem?"
- Ignore sunk cost. If the path is wrong, go back to the goal and pick a better one.
- Respect Chesterton's fence: before you remove something in your way, learn why it is there.
</course_correction>
```

`~/.claude/CLAUDE.md`:

Content from `~/.codex/AGENTS.md` plus following:

```markdown
- Prefer subagent notification over sleep

## Skill reference loading

Skills ship a main `SKILL.md` (always loaded) plus optional files in the same directory — `references/*`, `examples/*`, `SAMPLE.md`, etc. — loaded on demand. Load them deliberately: not all up-front, not blindly.

**IMPORTANT — this is a BLOCKING gate.** After invoking ANY skill, before any other tool call or task action, you MUST emit a one-line triage decision and then immediately Read the files it names:

`Triage <skill-name>: loading <files>; skipping <files> because <reason>.`

The triage line and the `Read` calls for every file listed as "loading" are ONE atomic step. Emitting the line without then Reading those files, or doing task work with a file you announced but did not Read, is a violation. If a skill lists no reference files, state `Triage <skill-name>: no reference files.` and no Reads are required.

To decide what to load:

1. **Build a menu** from the reference list in the skill's main file. If it lists none, glance at each `references/*.md` (its `load-when` line or first heading) for its topic.
2. **Classify each reference:** *core* (no condition stated) → load; *conditional* (tied to a language, task type, or context — Python vs JS, bug vs feature) → load only if this task meets the condition.
3. **Don't re-read** what's already loaded; re-evaluate only if the task changes.

When in doubt, load too few rather than too many — you can read a reference later once the task makes the condition clear.
```

Verify that both files contain the specified content.

## 2. Upsert `AGENTS.md`

Claude Code reads the project's `AGENTS.md` only while no `CLAUDE.md` or `CLAUDE.local.md`
sits beside it or above it. Move a `CLAUDE.md`'s lines into `AGENTS.md` first, delete the
`CLAUDE.md`, and tell the user.

If following template block already exists in file, update its contents in-place rather than appending a duplicate. Don't overwrite user edits to the surrounding sections.

The block:

```markdown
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
```

## 3. Third-Party Skills

> [!IMPORTANT]
> Only proceed with this section once **2. Upsert `AGENTS.md`** is fully done.

Check every skill in [`THIRD-PARTY.md`](./THIRD-PARTY.md) against the project's
`skills-lock.json` and the global `~/.agents/.skill-lock.json`. Report it as this table,
one row per skill, until every catalog entry has a row:

| Source | Skill | Status |
|---|---|---|
| Ponytail | ponytail | ✅ installed |
| | ponytail-review | ❌ missing |
| context7 | find-docs | ❌ missing |

- Name the source on its first row only; the blank cells below group its skills.
- Status is one of `✅ installed`, `✅ installed (global)` or `❌ missing`.

Below the table, recommend every missing skill the catalog marks **mandatory**, and the other
missing skills that fit this project, each with its reason.
Then name the skills a lock file installs from a catalog source that the catalog omits.

## 4. Project Context

If the project has no `/project-context` skill, recommend the user run
`/setup-project-context`.
