# Authoring

## Rules

- Write and edit every skill with `/writing-for-agents`. Read its `SKILL-MECHANICS.md`
  for frontmatter and the model-invoked versus user-invoked choice.
- Commit types are `feat`, `fix`, and the rest of the conventional set. Not `docs`.
- The commit scope is the skill name, `feat(clean-code): ...`, or the app name,
  `feat(software-factory): ...`. A grouped commit, as `CONTRIBUTING.md` defines it, has no
  scope: `feat: ...`.
- A skill built on someone else's credits it in frontmatter, under `metadata.credits`:
  `skill`, `author`, `url`, and `organisation` when there is one. Two sources make it a
  list. A fork adds `ref`: the upstream commit it was last merged with, moved by
  `/adopt-upstream`.
- A published skill that calls another skill names it in frontmatter: under
  `metadata.requires` when it cannot do its job without it, under `metadata.optional`
  when it only points onward. Each entry is a `skill`, plus `source` when it ships from
  another repository. `pnpm skills:check` fails on a call that is not listed.
- A call to an internal skill is never listed. No other repository installs one: each
  has its own `/project-context`, written by `/setup-project-context`, and
  `/manage-project-skills` runs only here.
- A published skill names the action, never one harness's tool: "load the tdd skill", "start
  a subagent", "ask the user". A step only one harness can take says which: "in Claude Code".
- **A script before a subagent.** A step a script can do is a script the skill ships: running a
  check, waiting, collecting, counting, landing a branch, re-running the command that proves a
  finding. A subagent gets only what needs a model: judgement, or eyes that did not write the work.
- A wait names its condition and a limit, never a fixed number of seconds. A step stops what it
  started by its id, never by a name another run can share.
- A fork is also listed in `README.md`, under **Forked skills**, by name only. What it
  changed lives in its commits.
- A skill folder holds steps, templates and the reference a run needs. Documentation
  *about* a method — its reasoning, its decisions, its history — goes in `docs/`.
- A doc an agent needs gets a row in the `/project-context` table, wherever it sits.
  Do not move a file to make it loadable.

## Reasons

- Scripts come first because a subagent pays for its start and then waits for the same command a
  script would run: most of a run's active time is waiting for tools. A script also does the step the
  same way every time. `research/disposable-runs-and-one-owner.md`
- `docs` is the wrong type for a skill because a skill's product **is** documents. A
  change to a skill is a feature or a fix, and typing it `docs` would make every commit
  the same.
- The credit sits in frontmatter because the harness parses frontmatter and loads only
  the body, so it costs no tokens and still travels with every install.
- Dependencies carry names, never a hash or a commit: `skills-lock.json` already pins
  every installed skill, and a hash would make each edit to a skill an edit to every
  skill that requires it. The list is in frontmatter and not read from the body because
  the body cannot tell a must-have from an onward pointer, and misses a skill named
  without its `/`.
- Method documentation sits outside the skill because a skill's body loads every time
  the skill fires, while its reader is a human, and because the skills CLI installs the
  **folder**, so anything left inside is shipped into every repository that installs the
  skill, whether or not that repository wants it.
- Method docs stay in `docs/` rather than moving under a skill because the reader who
  most needs them has already installed the skill into their own repository and comes
  here to browse. `docs/` is the first place they look; `skills/internal/` announces
  itself as not for them.
- Skills name actions because the owner runs them in more than one harness, and a tool name
  one harness lacks leaves the agent in another to guess. jd-solanki/ai#50 holds the rest of
  that work.
- `/create-spec` and `/create-ticket` file into the open milestone because the owner
  tracks issue progress (to do, in progress, reviewing, done) on GitHub Projects. The
  skills carry the rule, not this reason, so it costs no tokens
  per run.

## Fences

- **The block has exactly one home.** It lives in
  `skills/scaffolding/setup-jd-solanki-skills/SKILL.md` and is read from there. Copying
  it into this repository's `AGENTS.md` would give one repository two copies of it, and
  the block's own single-source-of-truth rule forbids that. Read it where it lives.
- **A user-invoked skill cannot be reached by an agent.** `disable-model-invocation:
  true` strips the description from the agent's reach, so no other skill can fire it
  and no gate can name it. A skill something else must invoke has to stay
  model-invoked, whatever its context cost. A skill that only needs another's steps reads
  that skill's `SKILL.md` from its installed folder instead of invoking it.

## Where it lives

`skills/scaffolding/setup-jd-solanki-skills/SKILL.md`,
`.claude/skills/writing-for-agents/`, `skills/internal/manage-project-skills/requires.mjs`, `README.md`, `docs/`
