---
name: blueprint
description: Take a new project, module or large feature from a rough idea to a blueprint agents build from. Explore features and behaviours, slice them into phases, settle the architecture and design, fit the stack, then detail, prototype and file a spec for one phase at a time.
argument-hint: "[rough idea, or the module to resume]"
disable-model-invocation: true
metadata:
  requires:
    - skill: create-spec
    - skill: grilling
    - skill: prototype
      source: mattpocock/skills
    - skill: research
      source: mattpocock/skills
    - skill: ui-prototype
    - skill: write-qa-scenarios
---

# Blueprint

A rough idea goes in, often one sentence. A **blueprint** comes out: a spec and a final
prototype that agents build from without guessing at behaviour, implementation or look.
The **module** is whatever gets built, a whole new project included.

The route is a **double diamond**. The first finds the right thing: explore every feature,
then slice the picks into **phases**. The second finds the right way: research the ideal
architecture and design, then narrow them to our stack. Those stages run once, for the whole
module. Detail, prototype and spec then run once per phase, because each shipped phase
clears the **fog of war** for the next.

The legwork is yours; the picks are the user's.

## The blueprint file

`docs/blueprints/<module>.md` is the memory of the whole route.

```markdown
# <Module>

Stage: <the open stage, its phase, and how much of it is done, as a count>
Next: <the one action or question the next session starts with, and any research or spike
still running, with where it writes>

## Idea

Goal: <the result, with no solution in it>

<Who has the need, the appetite, what is out, and which neighbour owns what is out.>

## Facts

| Belief | Kind | How it was checked, and when |
| --- | --- | --- |
| | <fact, rule, habit or guess> | |

## Phases

<Catalogue path. Behaviours chosen where products disagree. The worked example, with its
data.>

| Phase | Outcome | IDs | State |
| --- | --- | --- | --- |
| 1 | <the real job a person can now do> | | <mapped, open, filed as #n, or shipped> |

## Architecture

| Driver | Phase 1 | Largest size the Goal needs |
| --- | --- | --- |
| | <a number and its unit> | |

<The shape, with its ADR and its research. The shapes not taken, one line each.>

## Design

<Each choice with its precedent, or why it differs. The routes not taken, one line each.>

## Fit

<Each part with its home, and the running cost. Each decision the stack differs on, with the
user's answer. Each spike with its go, its drop and its result. The tracer bullet's steps and
branch.>

## Phase <n>

### Detail

### Prototype

<Branch, command, route, and one verdict per question.>

## Open

<Every question asked or found and not yet settled.>
```

Each decision carries its why and what was rejected, so no later session asks it again. One
that the glossary, a domain file, an ADR or a filed spec holds gets one line here and a
pointer: that document is its **single source of truth**.

## Progress

The route is long, and the user follows it through your reports alone. Open every report with
the **progress line**:

> **<Module> · stage <n> of <all>, <name> · <done> of <all> <spikes, tracer steps, rows or
> questions> · next: <the one thing, and who does it>**

When a stage closes, a session starts, or the user asks where they are, show the **route
table** under it: every stage with its state, then what is left in the open one. Call each
stage and step by its name in this skill, so that one name means one thing in every chat.

## Across sessions

The route takes many sessions, over days or weeks. A new session knows only what is
committed, so what lives in the chat alone is lost.

**Start** by looking for the module on every branch, since an earlier session may have used
another worktree. With no argument, list the unfinished modules and ask which one.

```bash
git log --all --format='%h %cs %S %s' -- docs/blueprints/
```

- **Found**: take the branch of the newest commit, in the worktree that already holds it if
  one does. Merge the default branch in, and check again whatever that changed under **Fit**
  and **Detail**. Read the blueprint file, then open other files only as the stage needs
  them. Show the route table, say what was settled last, and carry on from `Next:`.
- **New**: create the file on `blueprint/<module>`, whatever branch the session opened on. A
  harness can delete a chat's own branch along with its worktree.

**Save** after every round of answers and every finding: write it into the file, set
`Next:`, and commit it with its records.

**End** the session when a stage closes, or sooner when the context fills. Architecture,
Design and Detail usually take several sessions, one branch of the design tree at a time.
Save, then give the user the line that resumes it: `/blueprint <module>`.

**Close a stage** when its **Done when** holds and the user says yes: move `Stage:` and
save.

**Reopen a stage** when a later one proves it wrong. Fix the earlier section, then each
section that rests on it. Ignore sunk cost.

## Once: the right thing

### 1. Frame

Watch for the **X-Y problem**: ask what the idea is for until you reach the result the user
wants, and write it as the **Goal** line. It names no product, method or feature, and the
user would still want it if their first idea were impossible.

Then ask only what the idea leaves open: who it serves, what it replaces, what stays out,
and which neighbouring module owns that. Ask for the **appetite** too: how much the first
phase is worth to the user, before anyone knows what it costs. It caps phase 1.

List what you and the user believe about the problem under **Facts**, the obvious included,
and mark each belief:

- **fact**: checked at its source, with how;
- **rule**: written down, and you read the text;
- **habit**: how it is usually done, and nothing more;
- **guess**: everything else.

Check every habit and guess that would change the route if it were wrong. One that only
running code can settle waits for a spike in Fit. Later stages add to the table as they
learn.

**Done when** the user confirms **Idea**, and every belief that could change the route is a
fact, a rule, or named as a spike.

### 2. Explore

Invoke `/research`. Its brief is **Idea** plus [`CATALOGUE.md`](CATALOGUE.md), which
defines the catalogue it writes.

Then audit the result, because one reader wrote it: open the source of every claim under
**One-way doors**, and of ten rows picked at random. A wrong claim sends its whole area
back.

**Done when** the catalogue meets every bar in `CATALOGUE.md` and your audit found no
wrong claim left.

### 3. Pick and phase

Lay the rows out as a **story map**: the activities of the catalogue's journey, left to
right, with each one's features below it, the most needed on top. Cut the map into
horizontal slices. Each slice is a phase:

- **Phase 1 is the walking skeleton**: the thinnest version of every activity a person
  needs to finish one real job from end to end.
- **Every phase ships.** It leaves a product people can use, and its outcome names a job
  they can now do. Security, limits, backup and observability belong to the phase that
  needs them.
- **Risk goes early**: what could prove the module unwanted, unusable or unbuildable
  outranks a safe feature.
- **One phase is one spec**, delivered as one pull request. A module that fits one spec
  has one phase.
- **Later phases stay rough**: an outcome and IDs, since shipping the one before will
  change them.

The user picks from your summary, never by reading the catalogue. Offer two cuts of phase
1, a lean one and a fuller one, with the later phases below them. Say what a person can
and cannot do after each cut, and which one you recommend. The answer can be as short as
"B, add `PG-17`, move `BL-35` to phase 2, drop `CO-15`".

Then settle the pick:

- **Dependencies**: a row ships with or after the rows it depends on. Show what moved.
- **Behaviour**: where products disagree on a phase 1 row, ask which behaviour wins, with
  your recommendation.
- **Scope creep**: challenge each pick that **Idea** does not justify, and each one that
  takes phase 1 past the appetite.
- **Worked example**: write one real case of the phase 1 job, with its data, that reaches
  every activity. Later stages test on this one case.

**Done when** every row is in a phase or out, every phase 1 row has one behaviour, and the
user recognises the worked example as real.

## Once: the right way

Architecture and Design are **greenfield**: the ideal system from **first principles**, as
if no stack existed. Name kinds of part, such as a queue or a relational store; Fit picks
the products.

The door decides how much thought a choice gets. A **two-way door** takes the
**precedent**, what a proven system already does, because others have paid for its
mistakes. A **one-way door** is worked out from the Goal, the Facts and the drivers:

1. **Draft before you read.** While the stage's research runs in the background, and before
   you open its report, write three routes through each one-way door from the Goal, the
   checked Facts and the drivers alone. The first is usually the standard solution again.
2. **Take the route with the fewest unproven parts** that still reaches the Goal: doubts
   multiply. Proven parts in a new combination are one more unproven part, so list the
   combination as a gap.
3. **Compare it with the precedent.** Respect **Chesterton's fence** at each difference and
   find what the precedent protects against. The reason still applies: it is a new fact, so
   change the route. It is gone: keep the route. Nobody can say: it is a gap, for a spike.

### 4. Architecture

The **architecture** is the shape of the whole system: its parts, the data each one owns,
how they talk, where they run, and where trust ends. It is the largest one-way door, so its
routes are whole shapes.

1. **Draft the drivers**, the few needs that shape the whole system: people at once, data
   size, speed, uptime, cost, privacy, and each limit the user cannot move, such as where
   it must run. Give each a number, for phase 1 and for the largest size the Goal needs,
   and mark the ones you guessed.
2. **Test what exists.** When the current architecture meets every driver and holds every
   picked row, say so in one line under **Architecture**, get the user's yes on it and on
   the drivers, and close the stage. A new project, or a driver or row it cannot hold,
   takes the steps below.
3. **Ask to start the deep research.** One message holds the drivers, the systems you plan
   to read and what you want to learn from them. Wait for the user's explicit yes, then
   invoke `/research` for **deep research** into proven architectures. Its brief is
   [`ARCHITECTURE.md`](ARCHITECTURE.md), **Idea**, the drivers and the catalogue's path. The
   discussion opens on evidence, so every word about the shape waits for the report.
4. **Audit the report** against every bar in `ARCHITECTURE.md`, and open the source of every
   claim that decides between shapes. Each miss goes back to a researcher until the report
   meets them all.
5. **Red-team the shapes.** Keep two or three, the one with the fewest parts first; each
   part another shape adds names the driver the simpler one misses. Then try to break each:
   walk the worked example through it, put every driver at its largest, and take each part
   down in turn. Write down what broke.
6. **Discuss.** Show each shape as a diagram, with how it does on every driver, who runs it
   in production, what they regret, what broke it, and which one you recommend. Run
   `/grilling` with the shapes as the options.
7. **Record** the pick as an ADR that holds its diagram and its parts, because the blueprint
   file is deleted at the end of the route.

Settle the shape for every phase. Phase 1 builds only the parts its job needs.

**Done when** the user said yes to one shape, and every driver and every part links its
precedent, says why it differs, or is listed as a gap for a spike.

### 5. Design

Design the inside of each part. Invoke `/research`: how do proven systems solve each hard
part of this module, why that way, and what did they regret? It starts from the architecture
report when there is one, then reads the code of the catalogue's open-source products,
write-ups by the teams that run such systems, and papers.

Then run `/grilling` on the result, one-way doors first, with the routes as the options.
The tree covers the data and its lifecycle, who may do what, the main flows, the module's
interface, and what happens when something fails or two people act at once. Settle every
one-way door for all phases now. Every other choice that only a later phase needs waits for
that phase.

**Done when** the frontier is empty, every phase 1 row points at the part of the design
that delivers it, and every choice links its precedent, says why it differs, or is listed
as a gap.

### 6. Fit

1. **Pick the stack** when the project has none. Shortlist up to three whole stacks that
   could hold every part, the user's usual one among them, and put each through the same
   spikes, with the drivers as the results to reach. Show the results side by side, running
   cost included, and recommend the stack that passes them all with the least to learn. The
   user's pick becomes an ADR.
2. **Map the parts.** Invoke `/project-context` if the repository has it, then give each part
   of the architecture and the design its home: already here, built on something here, a new
   dependency, or missing. Current docs and installed source are the evidence. Beside the
   map goes the **running cost**: the monthly bill for phase 1 and for the largest size, from
   current price pages, with every paid service named.
3. **Check conformance.** Hold the stack against every decision under **Architecture** and
   **Design**, one by one: it matches, differs, or leaves the decision unanswered. Answer
   each unanswered one now. For each that differs, work out what the difference costs in
   speed, money, code to own and behaviour, and look for a **third way**: another route on
   the same stack that keeps the ideal. Then the user chooses: the third way, bend the ideal,
   or change the stack. Write a bend back into the ADR or the section it departs from.
4. **Spike** each gap, and each assumption that sinks the design if it is false: the
   smallest throwaway code that answers it on the real stack, with the worked example grown
   to the size of the drivers. Start with the belief the design rests on most, even when
   another is easier to test. Before you run it, write two results: the one that means **go**
   and the one that means **drop**. Go takes a run deployed where production will run; your
   own machine is the rehearsal. A drop sends the design back to its next route, or the
   architecture to its next shape. Where something is missing, put two or three candidates
   through the same spike.
5. **Fire a tracer bullet** when Architecture picked a new shape: the worked example, sent
   once through every part the coming phase needs, **deployed**, because that is where the parts
   meet as they do in production.
   - Write its steps first, one for each connection between two parts, and ask for the yes to
     deploy with them. Then write the thinnest code that passes them, on the
     `tracer/<module>` branch.
   - Deploy from that branch to a test environment of its own, such as a pull request's
     preview. The branch stays unmerged: a phase's build starts from it.
   - Hand over the deployed address once every step passes there: what to click, and what each
     click must show. A run on your own machine is your rehearsal, and only yours.
   - A connection that cannot work as designed reopens the stage that assumed it.

The first deploy waits for the user's yes, since it runs on their account and can cost money.
Take each spike down once its result is written.

**Done when** every part has a home, every decision matches or carries the user's yes, every
spike ended in go, and the tracer bullet, when one is due, was deployed from a clean checkout,
passes every step at its address, and the user walked it there.

## Per phase: the build, settled

### 7. Detail

Read **What a spec carries** in `/create-spec`: that is the bar. Run `/grilling` on what
this phase still lacks, contracts first: routes, events, data shapes, errors and who may
call them, since every screen and every builder rests on them. Then shared names, limits
and the order of the build. Take each row through `/write-qa-scenarios`'s
`unhappy-paths.md`, and settle what the user sees and what state is left behind.

**Done when** the frontier is empty, and every row of the phase has its **happy path** and
its unhappy paths written down.

### 8. Prototype

The text is settled; now settle how it looks and feels. List the questions only seeing or
trying can answer. Take them one at a time, on one `prototype/<module>` branch, so they
add up to a single prototype the user can walk through:

- **A screen**: follow `/ui-prototype`. Its full render check and what comes after it run
  once, on the whole walk-through, when the last question is settled.
- **A rule or state model**: `/prototype`, its logic branch.

Feed the prototype the worked example, in the exact shapes of the contracts, so a screen
that needs a missing field exposes the contract. The winner stays on the prototype branch,
in place of the step that folds it into real code: production code is the builder's job,
from the spec. Each verdict goes into the blueprint, and reopens any stage it contradicts.

**Done when** the user did the phase's job in the prototype from end to end and called it
final, and the blueprint and the prototype agree.

### 9. Spec

Follow `/create-spec` for this phase alone, with these additions:

- The blueprint file stands beside the conversation as the source of every decision. The
  draft carries each one itself, so the builder works from the spec, the records and the
  prototype alone. Later phases go under **Out of scope**.
- The spec names the prototype's branch, commit, command and route. The prototype rules on
  look and flow, the spec on everything else, and the builder rewrites the code instead of
  copying it. The user's approval to file also covers pushing that branch.
- Each driver this phase must meet goes under **Verification** with its number, measured on
  the worked example: an agent check, or an owner check when only production can show it.
- When Fit fired a tracer bullet for this phase, the spec names its branch and commit. That
  code is for keeps: the build starts from it and fills in the middle. Push its branch with
  the prototype's.
- Once the spec is filed, it is the single source of truth for its phase. In the same
  session, cut the whole **Phase <n>** section from the blueprint file, and set the phase's
  State to the spec's link. Bring everything else the spec carries, in whichever section it
  stands, down to one line and that link. What the spec leaves out stays as it is, for the
  later phases. Commit the cut.
- The records are already committed here. List them with
  `git diff --name-only origin/<default-branch>...HEAD`, and bring them, the catalogue and
  the cut blueprint file onto the spec branch with `git checkout <this-branch> -- <paths>`. They
  merge with the phase, so the next one starts from the default branch.

**Done when** `/create-spec` is done, the blueprint file repeats nothing the spec carries, no
issue sends its builder to the blueprint file, and every branch the spec names is on the
remote.

### Next phase

It starts once the phase before it is merged and used. On a new branch
`blueprint/<module>-<n>` from the default branch, ask what using it taught, then add, cut
or reorder the phases left. Check again each fact this phase rests on, because facts go
stale. Settle the behaviours of this phase's rows, extend the worked example to its job,
reopen **Architecture**, **Design** and **Fit** only for what this phase newly touches, and
run Detail, Prototype and Spec.

The last phase's spec branch deletes the blueprint file: the specs and the records hold
everything by then.

## Skills only the user can start

`/create-spec` and `/ui-prototype` cannot be invoked by an agent. Read their `SKILL.md`
from the installed skills folder and follow it.
