# JD Solanki's AI Agent Skills

<a href="https://skilld.dev/gh/jd-solanki/ai">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://skilld.dev/b/jd-solanki/ai?theme=dark">
    <source media="(prefers-color-scheme: light)" srcset="https://skilld.dev/b/jd-solanki/ai?theme=light">
    <img alt="Skill repository on skilld.dev" src="https://skilld.dev/b/jd-solanki/ai?theme=light">
  </picture>
</a>

## Setup

1. Run the skills.sh installer:

   ```shell
   pnpm dlx skills@latest add jd-solanki/ai
   ```

2. Pick the skills you want, and which coding agents you want to install them on. **Make sure you select /setup-jd-solanki-skills.**
3. Run `/setup-jd-solanki-skills` in your agent. It will:
   - Upsert instructions into your `AGENTS.md` file for how to load and use these skills.
   - Suggest you install and use third-party skills that I mostly use in my projects. See [`THIRD-PARTY.md`](./skills/scaffolding/setup-jd-solanki-skills/THIRD-PARTY.md) for a list of third-party skills.
4. Bam - you're ready to go.
5. Install `/context-engineering`, `/setup-project-context` and `/audit-project-context` together. Run `/setup-project-context` to give the agent this repo's own context — its words, rules, reasons, and the fences it must not walk into.

## Context engineering

An agent arrives holding coding guidelines and nothing else. `/setup-project-context` gives it the rest, split by **domain** so a task loads only what it needs:

| File                      | Reader            | Loads                                              |
| ------------------------- | ----------------- | -------------------------------------------------- |
| `AGENTS.md` / `CLAUDE.md` | agent             | every turn — behaviour and one gate                |
| `CONTRIBUTING.md`         | humans and agents | every session — what the project is and its status |
| `/project-context`        | agent             | every session — the rules and the routing table    |
| `domains/<domain>.md`     | agent             | only when a task enters that domain                |
| `README.md`               | humans            | never read by an agent                             |

`/context-engineering <decision>` records a decision in the right domain file. `/audit-project-context` runs at the end of a pull request and trims whatever the week's work added that the code could have said itself. Install all three: the other two call `/context-engineering` for the shape and the rules.

The reasoning behind all of it — why domain and not document type, why the glossary left the repo root, why the method is three skills — is in [`docs/context-engineering.md`](./docs/context-engineering.md).

Repos connected to each other also share a **landscape**, which `/setup-landscape` writes and joins each repo to. The steps for one repo or many, with an organisation example and one across owners, are in [`docs/setting-up-context.md`](./docs/setting-up-context.md).

## Whose herdr tab is it

The `tab-title` Herdr app mod in my dotfiles and the [software factory](./apps/software-factory/) both label tabs `<emoji> #<number> <title>`. The emoji tells you who owns the tab:

| Emoji | Tab                                         | Owner            |
| ----- | ------------------------------------------- | ---------------- |
| 🛠️    | an issue, from a tab you named `#123`       | you              |
| 🔀    | a pull request, from a tab you named `#123` | you              |
| 🏗️    | an implement run                            | software factory |
| 🔍    | a review run                                | software factory |
| 🩹    | a fix run                                   | software factory |
| ⬆️    | an upgrade run                              | software factory |
| 🧪    | a verify run                                | software factory |

## Tips

- Use global instruction files (`~/.claude/CLAUDE.md` & `~/.codex/AGENTS.md`) for behavioural changes and use project instructions for working instructions.
- Write prompts with concept handles: short phrases like "snake oil" or "rabbit hole" that carry a whole idea in a few words. See [`CONCEPT-HANDLES.md`](./CONCEPT-HANDLES.md).

## Forked skills

Skills taken from elsewhere and changed. Each credits its source in its frontmatter.

- [`clean-code`](./skills/coding/clean-code/)
- [`code-review`](./skills/engineering/code-review/)
- [`domain-modeling`](./skills/engineering/domain-modeling/)
- [`grilling`](./skills/engineering/grilling/)
- [`improve-codebase-architecture`](./skills/engineering/improve-codebase-architecture/)
- [`implement`](./skills/engineering/implement/)
- [`implement-spec`](./skills/engineering/implement-spec/)
- [`tdd`](./skills/engineering/tdd/)

Used unchanged, so not forked: see [`THIRD-PARTY.md`](./skills/scaffolding/setup-jd-solanki-skills/THIRD-PARTY.md).

## References

The architecture stage of [`blueprint`](./skills/in-progress/blueprint/) follows two documents from the Software Engineering Institute (SEI):

- [Quality Attribute Design Primitives and the Attribute Driven Design Method](https://sei.cmu.edu/documents/184/2001_019_001_29612.pdf), by Len Bass, Mark Klein and Felix Bachmann: architecture comes after the needs are known and before the detailed design.
- [Best Practices in Software Architecture](https://sei.cmu.edu/documents/2913/2006_017_001_22556.pdf), by Paul Clements: write the needs as numbers, build on solutions that already work, then test the architecture against the needs.

How much it plans, and what it measures, follows four more:

- [A Spiral Model of Software Development and Enhancement](https://www.cse.msu.edu/~cse435/Homework/HW3/boehm.pdf), by Barry Boehm: the risk of doing too little decides how much is enough.
- [Shape Up](https://basecamp.com/shapeup/1.1-chapter-02), by Ryan Singer: say what the work is worth first, then solve it roughly and look for its holes.
- [Working in small batches](https://dora.dev/capabilities/working-in-small-batches/), by DORA: code that takes longer than a week to complete and check is too big.
- [Launch Coordination Checklist](https://sre.google/sre-book/launch-checklist/), by Google: load, failure and growth are checked before launch.
