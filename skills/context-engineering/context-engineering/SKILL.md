---
name: context-engineering
description: Shared reference for project context — its shape and the law every file obeys. Invoked by name from /setup-project-context, /setup-landscape, /audit-project-context, and /project-context before any edit to a context file.
argument-hint: "[a decision to record]"
metadata:
  requires:
    - skill: audit-project-context
    - skill: domain-modeling
    - skill: setup-project-context
  optional:
    - skill: project-context
    - skill: setup-landscape
---

# Context Engineering

## Two ways in

- **Another skill invoked you.** This file is reference. Go back to that skill's steps.
- **The user typed `/context-engineering`.** Their decision: `$ARGUMENTS`. If that is
  empty, ask for it. Then read [`UPDATE.md`](./UPDATE.md) and follow it.

Read [`TEMPLATES.md`](./TEMPLATES.md) before you write any context file.

Invoke `/domain-modeling` before you write a **word** or an **ADR**. It owns both
formats, so this skill does not restate them. A rule, a reason, a fence or a path needs
nothing from it. If it is not installed, stop and tell the user to install it.

## Upstream of the code

```text
project context & decisions → codebase → human docs
```

The owner decides in the context. The code implements the decision. Human docs explain
the result.

Code that disagrees with the context is **drift**: either the code is wrong, or the
decision changed and nobody wrote it down. Only the owner knows which. Leave the context
as it is until the owner answers; rewriting a decision to match the code turns drift into
a decision nobody made.

## The shape

| Tier | File | Loads |
| --- | --- | --- |
| 1 | `AGENTS.md` / `CLAUDE.md` | every turn — behaviour and the gate |
| 2 | `CONTRIBUTING.md` | every session — what the project is, its status, how to contribute |
| 2 | `skills/internal/project-context/SKILL.md` | every session — the rules and the table |
| 2 | `glossary.md` | every session — the words used across domains |
| 3 | `domains/<domain>.md` | only when the task enters that domain |
| 3 | `.agents/skills/<name>-landscape/SKILL.md` | only when the task changes or uses a connection to another repo |
| — | `docs/` | by link only — the decisions and investigations behind a reason |
| — | `README.md` | humans only — pointers out |

Context splits by **domain**, never by document type. A task about environments reads
one file, not four.

The router table lists every file in `domains/`, and every row's `load-when` names tasks
rather than topics.

A term used across domains goes in `glossary.md`. A term used inside one domain goes in
that domain file's **Words**.

## What earns a line

**A doc earns a line only if the code cannot say it.**

Correctness alone does not earn context. Keep a fact only when omitting it could plausibly cause an
agent to make a costly wrong decision before nearby code or tests expose the mistake. Otherwise,
leave it beside the implementation or list only its path under **Where it lives**.

Write the enduring invariant: the intended outcome, ownership boundary, state transition, safety
property, or failure policy. Prefer that over current symbols, files, call sequences, or wiring. A
sentence that becomes false after an ordinary rename, move, or implementation refactor is usually
too low-level. Library and vendor names belong only when the owner has selected the name itself as a
durable architectural constraint.

Those are the two **admission tests**: would omission permit a costly mistake, and would
the sentence survive an implementation refactor?

Git holds the history and `package.json` holds the commands. Both are sources of truth
already; point at them.

A changelog entry, a feature checklist, or a rule another domain file already owns earns
nothing.

## Domains

- A domain is a subject a task is **about**, not a folder.
- Name the file and heading with the repository's glossary terms. A name must tell an
  agent what work loads it; generic containers such as `lifecycle`, `management` or
  `platform` earn their place only when the glossary gives them a project-specific meaning.
- **A domain has at most one home package.** In a workspace repo, a domain's **home package**
  is the workspace package whose code its tasks change, and its root is the first path under
  **Where it lives**. A domain whose tasks are about the whole repo, such as deploys or
  tooling, has none. One package may have several domains, and a package holding a fence or
  a non-obvious reason has at least one. A task that crosses packages loads each one's file;
  crossing them is not a reason to merge them under an umbrella.
- Two domains that always load together are one domain, unless their home packages differ.
  Then the consumer depends on the provider, or, when each needs the other, they share a
  contract (see **A domain file**).
- **A domain may depend on one other.** When every task in Y needs X's lines but X's tasks never
  need Y's, Y depends on X: Y's router row ends its `load-when` with `; with X.md`, and nothing
  else records it. One level only: a file another depends on depends on nothing. The dependent
  names the file it needs, never the reverse; if X needs Y too, they are one domain. Y needing one
  or two of X's lines is a pointer in prose, not a dependency.
- A domain earns a file once it holds at least one fence or one non-obvious reason.
  Below that bar it is an empty heading pretending to be context.
- **A file whose tasks need different parts of it is two domains.** A task pays for the whole
  file it loads. When a task that loads it needs only one part (one subheading, one cluster of
  words and fences), that part is a domain: give it its own file and router row, split the old
  row's `load-when` between them, and move each line into the same section of the new file.
  The sign in the router is a `load-when` joining tasks that never need each other's lines.
- A file heading past ~150 lines is two domains, or it is restating code.

For example, a Nuxt project may have `layer-auth` owning identity and access,
`layer-payments` owning Orders and payment collection, and `layer-email` owning email
delivery. Write `identity-and-access.md`, `payments.md` and `email-delivery.md`. A checkout
task that emails a receipt loads all three. Do not hide their ownership in a
`customer-lifecycle.md` umbrella. A `layer-kiosk` built on `layer-search` gets `kiosk.md`,
its row ending `; with search.md`, never one `search-and-kiosk.md`.

## Landscapes

A **landscape** is a named set of connected repos and the connections between them: one
repo calls another's API, consumes its events, or installs its package. Its scope is
chosen: an organisation, a product, or repos with different owners.

A landscape is a skill named `<name>-landscape`, installed by the skills CLI into every
repo with a connection in it. Its repo is `<owner>/<name>-landscape`; any repo that is
not a member also works. `/setup-landscape` writes it from `TEMPLATES.md` and joins the
members.

Each connection is two facts, and each has one home:

- **That** this repo is one end of a connection, and where it bites → a fence in this
  repo's domain file, naming the landscape.
- **Who** uses it and **how**, and the words more than one repo shares → the landscape.

The rules that keep it one copy:

- The router has one row per landscape `skills-lock.json` lists, and no other.
- A repo's glossary never redefines a landscape word. A local meaning that differs is a
  fence.
- A landscape names repos and connections, never another repo's domain files.
- A change to a connection reaches the landscape through `/setup-landscape`, run from its
  repo once the change merges.
- A repo with no connection installs no landscape, whatever organisation it sits in.

## Competitors

An agent designing a feature in a commercial project needs to know what the project
competes with. Once the owner names a competitor, the project has
`domains/competitors.md`, and every competitor in it has a research note under
`docs/research/`.

- The domain file names each competitor, what the project takes from it, and where the
  project parts ways: a fence, for a competitor's feature that would break one of this
  project's rules.
- Write a competitor's features in the glossary's words; its own product words stay in its
  research note.
- The research note is the record: dated, never pruned. A fresh look at a competitor is a
  new note, and the domain's **Reasons** link the newest.

## A domain file

Five sections, nothing else at the top level, plus a `confidence:` line under the heading
when the domain is not settled. Its `load-when` lives only in the router table.

Inside a section, a `###` subheading or a table is fine when one rule, reason or fence needs
more than a bullet: the shapes a value can take, or a layout an agent looks up. It belongs to
its section and passes the same admission tests. A subheading a task could load without its
siblings is a domain of its own; see **Domains**.

- **Words** — terms used only inside this domain.
- **Rules** — conventions no linter or type checker enforces.
- **Reasons** — why this shape was chosen, when the code cannot show it.
- **Fences** — the trap, where it bites (`file:symbol`), and why the fence stands.
- **Where it lives** — paths, the home package's root first. Everything you were about to
  explain goes here instead.

A fence with no reason teaches the next agent to guess. Ask the owner for the reason, or
drop the fence.

A fence belongs to the domain whose rule it states, wherever its anchor sits. Hide the
`file:symbol` and read the fence: if it still states a complete rule in this domain's words,
it stays, even with its anchor in another package. If not, it moves to the domain of the
anchor's home package. A contract two packages share is one fence, written in the domain
whose rule it is; its shared words go in `glossary.md`, and the other domain states its own
side and names this one.

`file:symbol` is the path plus the enclosing symbol — function, class, constant, a heading
in prose, or the path alone. Never a line number: it rots on the next edit above it, then
points somewhere wrong without saying so. A report may still carry one; it is read the
minute it is written.

### Confidence

A `confidence:` line states how far the reader should trust the file: one of three words,
then a short clause naming what is still moving.

| `confidence:` | Write it when the owner can defend |
| ------------- | ---------------------------------- |
| `settled`     | this shape, in review              |
| `provisional` | the direction, but not the detail  |
| `exploratory` | neither — they are still guessing  |

`settled` is the default, so only a shaky file carries the line. Write the word the owner
says, never the one the prose sounds like.

The router tells the reader what to **do** with each word, and when the word moves. A
domain file never repeats that.

## Live and record

A domain file is **live**: it is pruned, or it rots. `docs/adr/` and `docs/research/`
hold the **record**: what was decided and what was found, each fixed to the moment it
happened. A record is never pruned, so the two stay apart.

A domain file's **Reasons** links the decision or investigation behind it. That link is
the only way an agent reaches the record.