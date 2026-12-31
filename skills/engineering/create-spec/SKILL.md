---
name: create-spec
description: Turn a settled shared understanding into a spec an agent implements unattended, with ordered AFK and HITL sub-issues when the work needs them.
argument-hint: "[what the spec is about]"
disable-model-invocation: true
metadata:
  requires:
    - skill: create-ticket
    - skill: grill-with-docs
      source: mattpocock/skills
    - skill: write-qa-scenarios
  optional:
    - skill: verify-pr
---

# Create Spec

The sister of `/create-ticket`. A ticket asks a human; a spec briefs an agent that runs
**AFK**. It cannot ask a question, so the spec carries every answer the conversation
reached. The software factory picks it up once a teammate applies `agent:implement`.

## Words

- **Spec**: the issue an agent implements, labelled `issue:spec` and delivered as one
  pull request, so it holds one **logical change**. Standalone, or the parent of
  sub-issues. It builds on the default branch: a spec that needs another's code is
  **blocked by** it, as a native GitHub dependency, and starts once that one has merged.
- **Sub-issue**: a native GitHub child of the spec, one step of it:
  `issue:AFK` when an agent does it, `issue:HITL` when a human does. **Blocked by**
  each sibling whose code it needs, as a native GitHub dependency; siblings with none
  between them run in parallel.
- **Spec branch**: `spec/<n>`, where `<n>` is the spec's issue number. It carries the
  conversation's project-context records, and later the code.
- **Owner step**: a human step that blocks merge or production, never an AFK issue.
- **Origin**: the issue the spec was written for. Optional: a spec written straight
  from the conversation has none.

## What a spec carries

The bar is the **cold read**: an agent holding only the repository and the spec opens
the pull request without a question. Carry everything the conversation settled:

- **The product.** The problem, the solution, and user stories covering every behaviour.
- **Every decision.** What was chosen, what was rejected, and why, assumed two-way doors
  included. A decision recorded in project context gets one line and a pointer to its
  record; the record is the source.
- **Findings.** Facts the conversation established, each with its source, and the traps
  it found, so the agent skips the research.
- **The technical shape.** Modules, seams, contracts, data shapes, and the **shared
  names**: each name, route, table, event or type that more than one step uses.
- **Verification.** What the agent checks before opening the pull request, at the
  highest seam available, and what the owner checks after merge.
- **Owner steps and out of scope.**

Write for the agent that reads it, in exact technical language, whatever register the
conversation used: a state rule names its states and transitions, a limit its number and
unit, a contract its type. Stories, decisions (`D1`) and agent checks (`V1`) carry IDs, so
a sub-issue points at them instead of copying them.

Leave to the agent every choice the conversation left open: names inside one step,
parameters, internal layout. Describe behaviour and modules; a spec can wait months while paths and line
numbers go stale. Name a path only when the decision is the path. A snippet goes in
only when it pins a decision more precisely than prose: a schema, a state machine, a
config shape, a shared contract.

Everyone with access to the repository reads the spec. Name secrets; their values stay
out.

### Spec template

The title is a Conventional Commit subject, because it becomes the pull request title,
and a standalone spec's commit subject.

A spec with an origin opens on `Resolves #<origin>`, or on `Part of #<origin>` when it
delivers only some of it. Only `Resolves` earns the closing check under **Verification**,
so merging closes the origin with the spec. Of several specs for one origin, the one that
merges after all the others carries `Resolves`. When no spec is sure to be last, each
carries `Part of`, and the user closes the origin. A spec with no origin drops both lines.

A spec with sub-issues carries **Sub-issues**, their graph: one node per sub-issue, and an
arrow from each blocker to the sibling it blocks. In the draft, a node names its place in
the series. A standalone spec drops the section.

````markdown
Resolves #<origin>

## Problem

## Solution

## User stories

1. As a <actor>, I want <behaviour>, so that <benefit>.

## Decisions

- **D1** <chosen>, not <rejected>: <why>. Record: `<path>` on the spec branch.

## Findings

- <fact or trap>. Source: <url or path>.

## Technical shape

### Shared names

| Name | Kind | Contract | Introduced by |
| --- | --- | --- | --- |
| `<name>` | <route, table, event, type> | <its shape, as code> | <place in the series> |

## Sub-issues

```mermaid
flowchart TD
  s1["1 · AFK<br><title>"] -->|<the code s2 needs>| s2["2 · AFK<br><title>"]
```

## Verification

**Agent, before the pull request**

- [ ] **V1** <check>. Check: <test seam | command | QA scenario>
- [ ] The pull request body carries `Closes <owner>/<repo>#<origin>` beside the line that closes this spec.

**Owner, after merge**

- [ ] <check>

## Owner steps

- [ ] Before merge: <step>
- [ ] After merge: <step>

## Out of scope
````

**Shared names** is there when two or more AFK sub-issues exist: parallel builders that
each pick a name produce two names for one thing. It is there too when a spec shares names
with one it is blocked by, whose place or number goes under **Introduced by**. Internals
stay the agent's.

### Sub-issue template

The title is a Conventional Commit subject, because it becomes the commit subject.

A sub-issue is a **brief**: it points into the spec by ID and copies none of its prose, so
the spec stays the one source. It adds what the spec does not hold: this step's slice, its
shape, and its edges.

```markdown
Part of #<spec> · branch spec/<spec> · Owns: stories <n, …> · D<n>, … · V<n>, …

## Where this fits

<Two or three sentences: what the spec delivers, what the sibling steps it builds on leave
in place, by place in the series, and what this step adds.>

## What to build

<The end-to-end behaviour this step makes work.>

## Shape for this step

<The modules and seams it changes; the contracts it adds or uses, by their shared names;
the existing pattern or test to copy, by module or symbol.>

## Not in this step

<What each nearby sibling owns, by place in the series. The behaviour this step leaves
unchanged.>

## Unhappy paths

- <failure>: <what the user sees, and the state left behind>.

## Acceptance criteria

- [ ] When <trigger>, <subject> <does what>. Check: <test seam | command | QA scenario>
```

- **Owns** names every story, decision and agent check this step delivers. Every ID in
  the spec has an owner.
- **Unhappy paths** lists each failure this step's code can meet: a slow or failed save,
  a double submit, a race with another write, a delete that fails halfway, a closed tab.
  `/write-qa-scenarios`'s `unhappy-paths.md` is the catalogue. Each one also gets a
  criterion.
- **Acceptance criteria** hold one observable each, a failure as `If <failure>, …`. The
  `Check:` names where it is proved: a test seam and what it asserts, a command and its
  expected output, or a QA scenario for `/verify-pr`. Each criterion is red at the commit
  the step starts from: one already true, or one only a sibling can make true, grades
  nothing. "A reply survives a closed tab" is a behaviour; "When the tab closes
  mid-reply, the Run finishes and its reply is saved. Check: a chat service test that
  aborts the request and reads the thread" is a check.

A HITL issue keeps the header line, drops `Owns:` when it owns no ID, replaces the
sections with **What the human does**, and ends: "Apply `issue:HITL-done` when finished."

## Process

### 1. Confirm the understanding is settled

Write from the conversation. Every one-way door the spec will state needs the user's
answer; an open one stops this skill. Name it and suggest `/grill-with-docs`.

**Done when:** every decision you will write down has an answer in the conversation.

### 2. Gather the records

Invoke `/project-context` and write in its vocabulary. The records are the conversation's
uncommitted changes to the project-context folder and `docs/adr/`: `git status` lists
them. They travel on the spec branch; any other uncommitted change stays behind. A record
that several specs rest on travels with the first of them, which blocks the others.

**Done when:** you hold the list of record paths, and each traces to a decision.

### 3. Size the work

**One spec is one logical change, with one purpose.** Its pull request is squashed into one
commit, so two purposes in one spec are reviewed together and reverted together, and are two
specs even when one needs the other's code. A purpose is one of:

- **A job**: something a user, an operator or a calling program can do from end to end once it
  merges, and would want if nothing after it were built. The steps of one job share a spec:
  "find an order in a long list" is a job; sort, filter and search are steps of it.
- **A fix**: one cause of something wrong today, put right everywhere it shows: a bug, a
  security hole, a slow path, a running cost. A setting tuned on top of another fix belongs
  to that fix.
- **A refactor**: behaviour stays the same. **Tidy first**: one that the change needs is its
  own spec, and blocks the change.

A part nobody would want alone, such as a date picker, an index, a migration or a new
resource, goes with the first purpose in build order that needs it.

A spec is blocked by another only when it needs that one's code or its project-context
records, and names what it needs under **Technical shape**. Leave out a blocker that another
blocker already waits on. Specs that need nothing from each other run in parallel. When a spec
needs another's Owner step done, such as a data move on the real account, it lists that as its
own Owner step before merge.

A story or a check that spans several specs belongs to the one that waits on the others. When
there is none, it belongs to the last one filed, the check under **Owner, after merge**, naming
the specs that have to be merged first.

Then size each spec. One agent context holds it: a standalone spec. Larger: split it into
**tracer bullets**, sub-issues each a thin slice of the job that leaves the spec branch green
and is verifiable on its own.

Draw the graph as wide as the code allows. A sub-issue is blocked by a sibling only when
it needs that sibling's code, and its arrow in **Sub-issues** names what: a module, a
table, a contract.
Siblings that share no code carry no edge, and run in parallel.

Place each human step. It blocks a later AFK issue: a HITL issue at that point in the
series. It blocks only merge or production: an Owner step. An agent does everything it
can; a step is HITL only for what needs a human's hands or judgement: credentials,
billing, a browser-only console, a call the user kept for themselves.

**Done when:** one sentence names each spec's one purpose, no two specs share a purpose, and
every spec names the specs that block it with what it waits on, and is standalone or has
every sub-issue's title, exactly one of `issue:AFK` or `issue:HITL`, final place in the series, and the
siblings that block it, each edge naming the code it waits on.

### 4. Draft

Write each spec, then its sub-issues in series order, to its own markdown file in the OS
temp directory. Each issue opens with its title as a `# ` heading; filing moves that line to
`--title` and the rest to `--body-file`. Print each file as a `file://` URL on its own
line. For several specs, say above the URLs what each one changes, in one sentence, and
which specs block it.

Run the check on each file, `node <this folder>/scripts/check-draft.mjs <draft>`. It
prints each ID with no owner sub-issue, each criterion with no `Check:`, and each missing
section.

Then the cold read, by **fresh readers**: you hold the whole conversation, so your own
read cannot see what the draft leaves out. Start one subagent per sub-issue, all at
once, or one for a standalone spec. Each holds only the repository, the spec, the specs
that block it and its one sub-issue, and returns every question it would ask, and every
decision it would make alone, before it opens the pull request. Answer each from the
conversation into the draft: in the spec when siblings share it, else in the sub-issue. A question the
conversation leaves open goes to the user at step 5.

**Done when:** every reader's question is answered in the draft or listed for the user,
and the check exits 0.

### 5. Wait for approval

Filing waits for the user's go-ahead, and their answers to the readers' open questions.
They may edit the draft first, so read the file again, run the check again, and file
what it says now.

### 6. File

The labels must already exist: `issue:spec`, plus `issue:AFK` and `issue:HITL` when
there are sub-issues (`gh label list --search issue:`). When one is missing, stop and
tell the user; creating labels is their call.

```bash
gh issue create --label issue:spec --title "<title>" --body-file <spec.md>
```

File a spec after the specs that block it, and add `--blocked-by <their numbers>`. A spec
with an origin adds `--blocking <origin>`, so the origin shows as blocked by the spec.

When the repository has an open milestone, the spec and every sub-issue add
`--milestone "<title>"`, taking the one due soonest:

```bash
gh api 'repos/{owner}/{repo}/milestones' --jq '.[0].title'
```

The printed URL ends in the spec's number, `<n>`. When there are records:

```bash
git switch -c spec/<n> origin/<default-branch>
git add <record paths>
git commit -m "<the repo's commit convention>: record decisions for <owner>/<repo>#<n>"
git push -u origin spec/<n>
git switch -
```

Sub-issues follow in series order, each header line naming `#<n>` and `spec/<n>`; GitHub
keeps them in the order they are added. Each names the siblings that block it, and one
that waits on nothing drops the flag:

```bash
gh issue create --parent <n> --label issue:AFK --blocked-by <numbers> \
  --title "<subject>" --body-file <sub.md>
```

Then swap each place in the spec's **Sub-issues** for its `#<number>`, and update the spec:

```bash
gh issue edit <n> --body-file <spec.md>
```

**Done when:** every spec with its blockers, every sub-issue in order with its blockers, each
spec's **Sub-issues** by number, and the spec branches of the records, are on GitHub.

### 7. Hand off

Return each spec's link, in build order, and name the next stage: a teammate reads the spec,
then applies `agent:implement`. A blocked spec gets it once the specs that block it have
merged. The trigger is theirs to apply.
