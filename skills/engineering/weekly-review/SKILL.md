---
name: weekly-review
description: Weekly codebase review. Audit, duplication, built-in replacements, derived types, config, organisation and architecture land in one HTML report with a plan of small pull requests ordered by risk, which then land one at a time. Security holes go to private advisories.
argument-hint: '[area to focus on]'
disable-model-invocation: true
metadata:
  requires:
    - skill: ponytail-audit
      source: DietrichGebert/ponytail
    - skill: clean-code
    - skill: code-organisation
    - skill: improve-codebase-architecture
    - skill: create-pr
    - skill: security-audit
      source: cloudflare/security-audit-skill
---

# Weekly review

A recurring pass that keeps the codebase correct, lean, organised and easy for agents to work in.
It runs in two halves with the user between them: the review writes one report, with a pull
request plan, and stops; once the user approves the plan, its pull requests land one at a time.

## Lenses

Each lens is one view of the codebase. Every run applies every lens.

| Lens         | Looks for                                                                                                                                   | Through                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Audit        | Bugs, what breaks under real load, risky code without tests, slow paths, dead code                                                          | `/ponytail-audit`                                              |
| Security     | Holes an attacker can use to get past a security boundary                                                                                   | `/security-audit`                                              |
| Duplication  | One problem with two implementations                                                                                                        | `/code-organisation`, read across the whole scope              |
| Built-ins    | Hand-written code a dependency already ships: a helper, a component, a composable, a lesser-known framework feature agents tend to overlook | Each dependency's docs, through `ctx7` and any docs MCP server |
| Types        | Types wider than their source allows, or written by hand where a library, schema or generated route type already owns them                  | Each source's exported types, in `node_modules` and its docs   |
| Config       | Framework config set wrong, deprecated, left at a default by mistake, or missing an option that fits                                        | The framework's config reference, read as a research index     |
| Organisation | Where code lives, module boundaries, files to split or merge                                                                                | `/code-organisation`                                           |
| Architecture | Shallow modules and deepening opportunities                                                                                                 | `/improve-codebase-architecture`                               |

`/clean-code` and `/code-organisation` are the standard every lens judges code against.

### Security

Run `/security-audit` in full audit mode ("security audit this codebase").

- Keep its output at its default, `~/security-audit-skill/<repo-name>/run-<N>`, outside the repo.
  Each run reads the earlier ones and hunts where they did not look, so weekly runs add up.
- Give it an OS-enforced sandbox: no network, writes only to scratch. Without one it cannot prove a
  lead and leaves it `needs_validation`.
- Take its `confirmed` and `needs_validation` records. Leave `rejected` records and hardening notes,
  where another layer already stops the attack.

A **security finding** is an exploitable hole, whichever lens found it. It lives only in a private
security advisory: a public issue, pull request or shared report tells attackers where the hole is.
So it stays out of the HTML report and the pull request plan, and travels in chat and in the
advisory. A `needs_validation` record's advisory names the one fact it still needs.

### Duplication

A problem has one implementation; two versions drift apart, and a fix lands in one of them. Look
for:

- Two functions doing one job under different names, or with small differences.
- A test helper that rebuilds what app code already does, such as a fixture inserting users its own
  way when the app's code could take a test-only input like a cheaper password hash.
- A script (seed, dummy data, CLI) that copies business rules in place of calling the code that
  holds them.
- One constant, list or mapping defined in two places.
- Two ways to do one cross-cutting job: errors, logging, dates, money, auth checks, HTTP calls.

Code that only looks alike but solves different problems falls under the rule of three in
`/code-organisation`.

The fix keeps the copy with the most callers or the best tests, extends it to cover the other's
case, moves the callers over and deletes the other.

### Types

A type derives from the source that owns its values, so it changes when the source changes. A
hand-written copy drifts, and the type checker then trusts the drift. Look for:

- A wide type where the source ships a narrow one: `string` for a value a library types as
  `'pending' | 'done' | 'failed'`.
- A hand-written union, enum, interface or schema that restates a library's exported type, the
  database schema or a validation schema.
- An API response typed by hand where the framework generates route types, such as Nitro's
  `InternalApi`. A part of a response derives from the route type too.
- A home-made utility type that TypeScript or an installed `type-fest` already ships.

The fix imports the source's type and narrows it with an indexed access or a utility type
(`Extract<Status, 'done'>`, `Pick`, `Awaited<ReturnType<...>>`), from TypeScript first, then
`type-fest` when the project has it. A library that does not export the type still exports
something it derives from: a function's `Parameters` or return type.

### Docs as a research index

The Config lens reads a docs site as an index, not a book. A subagent extracts every sidebar link
with its nesting intact and returns the index. Read only the pages relevant to the config the
project actually sets. The report cites the pages read; the index itself stays out of the report
and out of the main context.

### Findings

A finding is one problem one lens found. Each carries:

- **What this is**: the code, in the project's domain terms.
- **Problem**: what goes wrong, and for whom.
- **Fix**: the smallest change that solves it.
- **If we skip it**: the cost of leaving it.
- **Where**: the files and symbols involved.
- **Evidence**: reproduced or read by hand, or reported by a subagent and not re-checked.

## Steps

### 1. Load the ground rules

Invoke `/project-context` and load its Reasons, Fences, ADRs, and any lessons it records from
earlier weekly reviews. Invoke the skill behind each lens, plus `/clean-code`, and load every
reference file each one names. A lens skill only a user may start, such as
`/improve-codebase-architecture`, cannot be invoked: read its `SKILL.md` from its folder
(`.agents/skills/<name>/` or `.claude/skills/<name>/`) instead.

**Done when:** every lens skill is loaded with its references, and you know the recorded decisions
a finding must not re-litigate without a reason worth reopening them.

### 2. Scope

An argument names the focus area; take it. Otherwise review the whole repo, weighted towards the
hot spots in recent `git log`.

**Done when:** you can name the areas each lens weights first.

### 3. Run the lenses

Dispatch one subagent per lens, in parallel. Each gets the scope and the ground rules from step 1,
and returns findings, not file dumps. Merge findings two lenses report into one. Re-check by hand
every finding ranked must-fix, and mark each finding's evidence.

**Done when:** every lens has returned, every finding has all six fields, and every security
finding, from any lens, is set apart from the rest.

### 4. Write the report

Use the single HTML file `/improve-codebase-architecture` writes, and give each lens its own
section in it:

- **Audit** findings ranked Must fix, Should fix, Nice to have.
- **Duplication** findings, each naming the copy to keep.
- **Built-ins** as a table: what the code does now, what to use instead, where, lines saved.
- **Types** findings, each naming the source type to derive from.
- **Config** findings, followed by the docs pages read.
- **Organisation** smells as a table.
- **Architecture** candidates as `/improve-codebase-architecture` renders them.

Give every finding a short id the user can cite (`audit 3`, `L4`, `T2`, `C1`, `S2`, `candidate 5`).

End the report with a **Pull request plan** section, built by the rules under
[The pull request plan](#the-pull-request-plan), and put an empty **Status** column on each planned
pull request. Open the file and give its absolute path.

**Done when:** every finding from step 3 except the security findings is in the report under an id, and every finding with a fix
sits in exactly one planned pull request or in the plan's "Not planned" list with its reason.

### 5. Stop for the plan

Reply with the report path, the pull request plan in order, the top architecture candidate, and
each security finding with its severity and the advisory it will become. Ask the user to approve
the plan and the advisories, regroup the plan, or drop pull requests and findings from it. Change no
code in this half.

When the user approves the plan, read [ACT.md](ACT.md) and follow it.

## The pull request plan

Each planned pull request carries one topic and one kind of risk, so a reviewer judges one thing
and a revert undoes one thing.

- **Group by topic, then split by risk.** Findings in one area of the product share a pull request
  only when they also share a risk.
- **Order from least to most risk**: changes with no behaviour change first, then small bug fixes,
  then visible UI changes, then rewrites. A database migration and a security change each get a
  pull request of their own.
- **Keep lines in one pull request.** Two planned pull requests never edit the same lines; when they
  would, merge them or move the shared change into the earlier one.
- **Keep dependent changes together.** A fix and the caller it needs, or a server change and the
  client that uses it, land in the same pull request.

For each planned pull request, the report shows: its number in the order, a title, the finding ids
it carries, the files it touches, its risk, and what a reviewer must check.

A finding the plan leaves out goes in the plan's **Not planned** list, with its reason: too large
for one pull request, needs a human decision first, or not worth the change.
