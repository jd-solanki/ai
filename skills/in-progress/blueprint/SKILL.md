---
name: blueprint
description: Take a new project, module or large feature from a rough idea to a blueprint agents build from. Pick its features, explore how the best products do them, settle the architecture and design, fit the stack, slice it into phases, then detail, prototype and file a spec for one phase at a time.
argument-hint: "[rough idea, or the module to resume]"
disable-model-invocation: true
metadata:
  requires:
    - skill: create-spec
    - skill: domain-modeling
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

The route is a **double diamond**. The first finds the right thing: pick the features, then
explore how the best products do them. The second finds the right way: research the ideal
architecture and design, then narrow them to our stack. Those stages run once, for the whole
module, and end by slicing it into **phases**. Detail, prototype and spec then run once per
phase, because each shipped phase clears the **fog of war** for the next.

The legwork is yours; the picks are the user's.

## Just enough planning

Only a shipped phase helps anyone, so each stage settles what the next one needs, and stops.

- **Plan for the Goal.** Reason, compare and decide for the whole module, at the largest size
  its Goal needs. A phase only orders the build, so apart from the appetite that Frame asks
  for, phases enter the talk at the Phase stage.
- **Explore before design.** Every feature is compared across the best products before
  anyone designs it. A late idea takes the same road: Pick, then Explore.
- **Research has no limit.** Go as deep and as often as a question needs, without asking for a
  yes. The limits below hold for what gets decided and asked.
- **Risk sets what gets decided now.** Ask what a wrong choice costs, and what changing it
  later takes. A **one-way door** is worked out now. A **two-way door** takes the
  **precedent**, what a proven system already does, because others have paid for its
  mistakes. One that touches a single feature waits for Detail, in the phase that builds it.
- **Two rounds a stage**, those of `/grilling` included. A round is one message of questions,
  and its answers. After the second, every two-way door still open takes your recommendation,
  marked as your pick in the file. Only a one-way door earns another round. Prototype takes as
  many as the look needs.
- **Measure what running code can settle.** Research names the doubt, and a spike ends it.

## The blueprint file

`docs/blueprints/<module>.md` is the memory of the whole route.

```markdown
# <Module>

Stage: <the open stage, its phase, its round, and how much of it is done, as a count>
Next: <the one action or question the next session starts with, and any research or spike
still running, with where it writes>

## Idea

Goal: <the result, with no solution in it>

<Who has the need, the appetite, what is out, and which neighbour owns what is out.>

## Facts

| Belief | Kind | How it was checked, and when |
| --- | --- | --- |
| | <fact, rule, habit or guess> | |

## Picks

<Catalogue path. Behaviours chosen where products disagree. The worked example, with its
data, and the large case. The board holds the picks.>

## Architecture

| Driver | Largest size the Goal needs | If we miss it | Measured |
| --- | --- | --- | --- |
| | <a number and its unit> | <what breaks, and for whom> | <guess, or the result, how and when> |

<The shape, with its ADR and its research. The shapes not taken, one line each.>

## Design

<Each choice with its precedent, or why it differs. The routes not taken, one line each.>

## Fit

<Each part with its home, and the running cost. Each decision the stack differs on, with the
user's answer. Each spike with its go, its drop and its result. The tracer bullet's steps and
branch.>

## Phases

| Phase | Size | State |
| --- | --- | --- |
| 1 | <its number for each driver> | <mapped, open, filed as #n, or shipped> |

## Phase <n>

### Detail

### Prototype

<Branch, command, route, and one verdict per question.>

## Open

<Every question, gap and risk not yet settled.>
```

Each decision carries its why and what was rejected, so no later session asks it again. One
that the glossary, a domain file, an ADR or a filed spec holds gets one line here and a
pointer: that document is its **single source of truth**.

## The board

`docs/blueprints/<module>.board.json` is the one place that says where each pick stands: in
**Decide**, **Picked**, a column for each phase, **Shipped** or **Out**. `scripts/board.mjs`
in this skill's folder keeps it, and the head of the script lists its commands. The user and
you see it in two forms, so that the catalogue's text stays out of the chat:

- **The user** gets a Kanban, at the address that `serve` prints. Run it in the background.
  Each card carries its catalogue text, and each drag lands in the file at once.
- **You** read `check`, a few lines: the counts, what moved since the last commit, and each
  pick that needs one which is out or comes later. Name a column to list its cards, and place
  cards with `move`.

Run `check` at the start of a session, before you use the picks, and when the user says they
changed the board. Their move is a decision: say what you saw, mend what it broke, and commit
the file.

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

- **Found**: take the newest `blueprint/<module>*` branch, in the worktree that already holds
  it if one does. A spec branch holds a copy for its builder. Merge the default branch in,
  and check again whatever that changed under **Fit** and **Detail**. Read the blueprint
  file, then open other files only as the stage needs them. Show the route table, say what
  was settled last, and carry on from `Next:`.
- **New**: create the file on `blueprint/<module>`, whatever branch the session opened on. A
  harness can delete a chat's own branch along with its worktree.

**Save** after every round of answers and every finding: write it into the file, set
`Next:`, and commit it with its records.

**End** the session when a stage closes, or sooner when the context fills. Save, then give
the user the line that resumes it: `/blueprint <module>`.

**Close a stage** when its **Done when** holds and the user says yes: move `Stage:` and
save.

**Reopen a stage** when a later one proves it wrong. Fix the earlier section, then each
section that rests on it. Ignore sunk cost.

## Once: the right thing

### 1. Frame

Watch for the **X-Y problem**: ask what the idea is for until you reach the result the user
wants, and write it as the **Goal** line. It names no product, method or feature, and the
user would still want it if their first idea were impossible.

Then ask only what the idea leaves open: who it serves and how many of them at most, what it
replaces, what stays out, and which neighbouring module owns that. Ask for the **appetite**
too: how much one phase is worth to the user, before anyone knows what it costs. It caps
every phase.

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
fact, a rule, or named as a spike or as a risk that only real use can settle.

### 2. Pick

Nobody can pick what they have not seen, so lay out the menu first. Invoke `/research` with
**Idea** and the menu pass of [`CATALOGUE.md`](CATALOGUE.md).

Make the board with `new`: each card starts where the catalogue suggests. The user picks from
the board and your summary, never by reading the catalogue. Send the address with the whole
product, area by area: what a person can do in each, what you would leave out, and why. The
answer is a drag, or as short as "yes, add `PG-17`, drop `CO-15`". Then settle the pick:

- **Dependencies**: a picked row brings the rows it depends on. Show what came in.
- **Scope creep**: challenge each pick that **Idea** does not justify.
- **Two cases**, which every later stage tests on: the **worked example**, one real everyday
  job with its data, that reaches every activity of the journey; and the **large case**, the
  heaviest job the Goal has to carry. Walk both through the picks first: a step that no pick
  covers is a pick that is missing.

**Done when** **Decide** is empty, `check` finds nothing broken, the picks carry both cases,
and the user recognises the worked example as real.

### 3. Explore

Invoke `/research` with **Idea** and the best-answer pass of `CATALOGUE.md`, for the picked
rows that stand behind a one-way door. The other picks are explored the same way in Detail,
by the phase that builds them.

Then audit the result, because one reader wrote it: open the source of every claim that
decides which answer is best. A wrong claim sends its whole area back.

Where products disagree, ask which behaviour wins, with your recommendation. A new feature
found on the way goes to the user as a pick.

Then settle the **words** with `/domain-modeling`: one name for each thing that a person sees
or an agent calls, since the data, the contracts and the screens all carry it.

**Done when** every picked row behind a one-way door has one behaviour, with the ones it beat,
your audit found no wrong claim left, and the glossary holds the words. **Picks** holds them
while the project has no `/project-context`.

## Once: the right way

Architecture and Design are **greenfield**: the ideal system from **first principles**, as
if no stack existed. Name kinds of part, such as a queue or a relational store; Fit picks
the products.

Work out each one-way door from the Goal, the Facts and the drivers:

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

1. **Draft the drivers**, the few needs that shape the whole system. Give each its number at
   the largest size the Goal needs, mark the ones you guessed, and say what breaks when it is
   missed, the worst first. They are the module's risks, so cover every kind: **load** (people
   and jobs at once), **data** (size and growth), **speed**, **cost** (a month, and one unit of
   work), **loss** (uptime, and work lost or done twice), **safety** (who must never see or do
   what), and **outside limits** that the user cannot move, such as a quota, a review, or where
   it must run. The running cost, and each driver that the simplest shape misses, is measured
   three times: by a spike in Fit, by a load test before a phase merges, and by an alarm once
   it is live. The other drivers skip the spike.
2. **Test what exists.** When the current architecture meets every driver and holds every
   picked row, say so in one line under **Architecture**, get the user's yes on it and on
   the drivers, and close the stage. A new project, or a driver or row it cannot hold,
   takes the steps below.
3. **Research.** Invoke `/research` for **deep research** into proven architectures. Its brief
   is [`ARCHITECTURE.md`](ARCHITECTURE.md), **Idea**, the drivers and the catalogue's path. The
   discussion opens on evidence, so show the user no shape before the report.
4. **Audit the report** against every bar in `ARCHITECTURE.md`, and open the source of every
   claim that decides between shapes. Each miss goes back to a researcher until the report
   meets them all.
5. **Red-team the shapes.** Keep two or three, the one with the fewest parts first; each
   part another shape adds names the driver the simpler one misses. Then try to break each:
   walk both cases through it, and take each part down in turn. Write down what broke.
6. **Discuss.** Show each shape as a diagram, with how it does on every driver, who runs it
   in production, what they regret, what broke it, and which one you recommend. Run
   `/grilling` with the shapes as the options.
7. **Record** the pick as an ADR that holds its diagram and its parts, because the blueprint
   file is deleted at the end of the route.

**Done when** what exists passed its test; or the user said yes to one shape, and every driver
and every part links its precedent, says why it differs, or is listed as a gap for a spike.

### 5. Design

Design the inside of each part, as far as it is hard to change later: the data and its
lifecycle, who may do what, the module's interface, and what happens when something fails or
two people act at once.

Invoke `/research`: how do proven systems solve each of these, why that way, and what did they
regret? It starts from the architecture report when there is one, then reads the code of the
catalogue's open-source products, write-ups by the teams that run such systems, and papers.

Then run `/grilling` with these one-way doors as the whole tree, and the routes as the
options.

**Done when** every one-way door is settled and names the picks it serves, and every choice
links its precedent, says why it differs, or is listed as a gap.

### 6. Fit

1. **Pick the stack** when the project has none. Shortlist up to three whole stacks that
   could hold every part, the user's usual one among them, and put each through the same
   spikes, with the drivers as the results to reach. Show the results side by side, running
   cost included, and recommend the stack that passes them all with the least to learn. The
   user's pick becomes an ADR.
2. **Map the parts.** Invoke `/project-context` if the repository has it, then give each part
   that is hard to swap later its home, in **reuse order**: what the project has, the
   platform it runs on, a library it already builds on, a mature module of its ecosystem,
   any other library, own code. Each step down the order names what the step above lacks.
   Detail finds the home of the other parts in the same order. Mature takes proof: age,
   releases, and who runs it in production. The ecosystem's directory and its assistant give
   leads, such as Nuxi on nuxt.com. Current docs and installed source are the evidence.
   Beside the map goes the **running cost**: the monthly bill at the largest size, and the
   cost of one unit of work, from current price pages, with every paid service named.
3. **Check conformance.** Hold the stack against every decision under **Architecture** and
   **Design**, one by one: it matches, differs, or leaves the decision unanswered. Answer
   each unanswered one now. For each that differs, work out what the difference costs in
   speed, money, code to own and behaviour, and look for a **third way**: another route on
   the same stack that keeps the ideal. Then the user chooses: the third way, bend the ideal,
   or change the stack. Write a bend back into the ADR or the section it departs from.
4. **Spike** each gap, the running cost, each driver that the simplest shape misses, and each
   assumption that sinks the design if it is false: the smallest throwaway code that answers
   it on the real stack, with the large case at the size of the drivers. Start with the belief
   the design rests on most, even when another is easier to test. Before you run it, write
   two results: the one that means **go** and the one that means **drop**. Go takes a run
   deployed where production will run; your own machine is the rehearsal. A drop sends the
   design back to its next route, or the architecture to its next shape. Where something is
   missing, put two or three candidates through the same spike.
5. **Fire a tracer bullet** when Architecture picked a new shape: the worked example, sent
   once through every part it touches, **deployed**, because that is where the parts meet as
   they do in production.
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

**Done when** every part that is hard to swap has a home, every decision matches or carries
the user's yes, every question put to a spike has its go, and the tracer bullet, when one is
due, was deployed from a clean checkout, passes every step at its address, and the user walked
it there.

### 7. Phase

Now slice the Goal. Lay the picked rows out as a **story map**: the activities of the journey,
left to right, with each one's features below it, the most needed on top. Cut the map into
horizontal slices. Each slice is a phase:

- **Phase 1 is the walking skeleton**: the thinnest version of every activity a person
  needs to finish one real job from end to end.
- **Small**: the appetite caps each phase, and one week of building does when the user named
  none. A larger slice is cut again, since a problem found late costs the whole slice.
- **Every phase ships.** It leaves a product people can use, and its outcome names a job
  they can now do. Security, limits, backup and observability belong to the phase that
  needs them.
- **Risk goes early**: what could prove the module unwanted, unusable or unbuildable
  outranks a safe feature.
- **Dependencies**: a row ships with or after the rows it depends on.
- **One phase is one or more specs**, cut by `/create-spec`, each delivered as one pull
  request. A module that fits the appetite has one phase.
- **Later phases stay rough**: an outcome and IDs, since shipping the one before will
  change them.

Offer two cuts of phase 1, a lean one and a fuller one, with the later phases below them. Say
what a person can and cannot do after each cut, and which one you recommend. Beside the pick
goes the size phase 1 has to hold: its own number for each driver.

Then add a column for each phase to `columns` in the board's file, between **Picked** and
**Shipped**, named `Phase <n>` and with its outcome as the text. Move the cards in, and let
the user drag them.

**Done when** **Picked** is empty, `check` finds nothing broken, and the user said yes to a
phase 1 that fits the appetite.

## Per phase: the build, settled

### 8. Detail

Read **What a spec carries** in `/create-spec`: that is the bar.

1. **Explore** the rows of this phase that the Explore stage left, the way it does.
2. **Settle the contracts**: routes, events, data shapes, errors and who may call them, since
   every screen and every builder rests on them. Then shared names, limits and the order of
   the build. Run `/grilling` on what this phase still lacks.
3. **Try the contracts** when programs or agents will call them: a fresh agent gets the
   contracts and a mock that answers by them, nothing else, and does the worked example. Each
   guess it makes and each call that fails is a hole in the contract. Mend it, and try again.
4. **Unhappy paths**: take each row through `/write-qa-scenarios`'s `unhappy-paths.md`, and
   settle what the user sees and what state is left behind.

**Done when** every row of the phase has one behaviour, its **happy path** and its unhappy
paths written down, and the fresh agent, when one is due, did the worked example without a
guess.

### 9. Prototype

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

### 10. Spec

Follow `/create-spec` for this phase alone, with these additions:

- The blueprint file stands beside the conversation as the source of every decision. The
  draft carries each one itself, so the builder works from the spec, the records and the
  prototype alone. Later phases go under **Out of scope**.
- Each spec names the prototype's branch, commit, command and route. The prototype rules on
  look and flow, the spec on everything else, and the builder rewrites the code instead of
  copying it. The user's approval to file also covers pushing that branch.
- Each driver goes under **Verification**, in the spec whose code has to hold it, with the
  number for this phase, its load test and its alarm. An owner check covers what only
  production can show.
- When Fit fired its tracer bullet, the deployed run and no sub-issue, the first spec of
  phase 1 names its branch and commit. That code is for keeps: the build starts from it and fills in
  the middle. Push its branch with the prototype's, and merge it into `spec/<n>` before that
  one is pushed, since `/create-spec` cuts it from the default branch.
- Once the specs are filed, they are the single source of truth for their phase. In the same
  session, cut the whole **Phase <n>** section from the blueprint file, and set the phase's
  State to the specs' links. Bring everything else a spec carries, in whichever section it
  stands, down to one line and that spec's link. What the specs leave out stays as it is, for
  the later phases. Commit the cut.
- The records are already committed here. List them with
  `git diff --name-only origin/<default-branch>...HEAD`, and bring them, the catalogue, the
  board and the cut blueprint file onto the branch of the phase's first spec, which blocks the
  others, with `git checkout <this-branch> -- <paths>`. They merge with that spec, so the next
  phase starts from the default branch.

**Done when** `/create-spec` is done, the blueprint file repeats nothing a spec carries, no
issue sends its builder to the blueprint file, and every branch a spec names is on the
remote.

### Next phase

It starts once the phase before it is merged and used. On a new branch
`blueprint/<module>-<n>` from the default branch, move the cards of that phase to
**Shipped**, ask what using it taught, then add, cut or reorder the phases left. Check again
each fact this phase rests on, because facts go stale. Set its size, extend the worked
example to its job, reopen **Architecture**, **Design** and **Fit** only where a fact
changed, and run Detail, Prototype and Spec.

The branch of the last phase's first spec deletes the blueprint file and the board: the
specs and the records hold everything by then.

## Skills only the user can start

`/create-spec` and `/ui-prototype` cannot be invoked by an agent. Read their `SKILL.md`
from the installed skills folder and follow it.
