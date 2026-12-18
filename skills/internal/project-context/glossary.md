# Glossary

This repository publishes skills and runs the software factory they are written for.

## Skills

The repository also installs other people's skills to use while working on them, so almost every
word in this section exists to keep those two apart.

**Skill**:
A folder holding a `SKILL.md` and the reference files beside it. The folder is the
unit: the skills CLI installs the whole of it, so a reference file only travels if it
sits inside.
_Avoid_: command, prompt, plugin

**Published skill**:
A skill this repository owns and ships, under `skills/`. The only kind that is edited
here.
_Avoid_: local skill, our skill

**Installed skill**:
A skill written elsewhere and installed into this repository under `.agents/skills/`
so it can be used while working. Someone else owns it.
_Avoid_: vendored, third-party copy

**Fork**:
An installed skill that has been copied into `skills/` and changed. It stops being
someone else's the moment it is edited, because upstream can no longer be re-pulled
cleanly.
_Avoid_: vendored, patched

**Category**:
The folder between `skills/` and a skill's own folder — `coding`, `engineering`,
`scaffolding`, and the rest. It is part of the path the tooling depends on, not a
label.
_Avoid_: group, section, namespace

**Incubator**:
`skills/in-progress/`, where a skill lives while it is still changing. A skill leaves
once it has been used on real work and stopped moving.
_Avoid_: draft, wip, staging

**Harness**:
The app an agent works in, which gives it its tools: Claude Code, Core Loop or Codex.
_Avoid_: client, runtime, platform

**The block**:
The instruction text this repository writes into other people's `AGENTS.md` and global
instruction files. It has exactly one home, named in `domains/authoring.md`.
_Avoid_: the template, the preamble

## QA

**QA**:
Every check of the running app before merge. A word for the whole, never for one check.
_Avoid_: testing (CI runs the tests), verification

**Check**:
One kind of QA, with its own question: a behaviour check or a render check.
_Avoid_: QA type, test type

**Behaviour check**:
The check that asks whether the app does the right thing, by trying steps and comparing results.
_Avoid_: functional test, QA (alone)

**Render check**:
The check that asks whether a page holds up on every device and data state, by reviewing
screenshots of each.
_Avoid_: UI QA, visual QA, layout test

**Depth**:
How much of a render check runs: `quick` (phone and laptop, typical and worst data) or `full`
(every device, every data state).
_Avoid_: size, level, scope

**QA scenario**:
One thing to check, for one check, run as one role when the app has roles. In a pull request body
it is one checkbox under `## QA steps`.
_Avoid_: user story, test case, test plan, verification step

**Fault patch**:
A throwaway code change a QA run makes to reach an unhappy path the app gives no other way to
reach. It is never committed.
_Avoid_: hack, QA fix

**Role**:
A permission set the app under test knows, such as admin or member, that a QA scenario runs as.
_Avoid_: persona, user type, QA role

**Unhappy path**:
A run of a behaviour where something goes other than planned: bad input, a failed dependency,
a race.
_Avoid_: edge case (only its boundary kind), sad path, non-happy path

## Software factory

The software factory, `apps/software-factory`, starts an agent on a GitHub work item when a
teammate applies a trigger label. It is a Node server on the owner's machine, or one per
machine, running Claude Code in local clones of the served repos.

**Agent**:
Software that does one kind of work on a work item, requested through its own trigger
label.
_Avoid_: bot, worker

**Trigger label**:
An `agent:<verb>` GitHub label that requests an agent's work on a work item.
_Avoid_: tag, command

**Working label**:
The `agent:<verb>ing` label a work item carries while a run holds it.
_Avoid_: status label, in-progress label

**Handed back**:
A work item a run left to a human, carrying `agent:handed-back` while it waits on them.
_Avoid_: done, finished

**Run**:
One agent's work on one request, from claim to exit.
_Avoid_: job, execution

**Session**:
One fresh Claude Code conversation inside a run.
_Avoid_: agent (for the model's part), conversation

**herdr agent**:
A coding-agent process herdr detects in a pane, with a state such as working or blocked. A
session shows up as one; it is not an agent.
_Avoid_: agent (unqualified), pane agent

**Static code**:
The factory's own deterministic code, as opposed to a session.
_Avoid_: orchestrator, harness

**Layer**:
A part of the factory whose implementation the owner swaps without touching the rest: the
intake and the session host.
_Avoid_: slot, port, tier

**Adapter**:
One implementation of a layer, such as herdr's or Orca's for the session host.
_Avoid_: plugin, provider, driver, backend

**Intake**:
The layer that tells the factory a trigger label was applied: the GitHub webhook today.
_Avoid_: trigger, trigger layer, event source

**Session host**:
The app a session runs in, where the owner watches it: herdr, the Herdr app, Orca or Core Loop.
It hosts the session; Claude Code runs it.
_Avoid_: agent runner, runner, runtime, session provider

**Served repo**:
A repository the factory runs agents on.
_Avoid_: target repo

**Pipeline**:
The stages a change travels through from an idea to a merged pull request.

### Work items

**Work item**:
The issue or pull request a trigger label is applied to.

**Spec**:
The issue an agent is asked to implement: a standalone issue, or a parent whose sub-issues
split the work.
_Avoid_: ticket, epic, PRD

**Sub-issue**:
A spec's native GitHub child: one piece of the spec's work, blocked by the siblings it
waits on.
_Avoid_: slice, child issue, ticket

**Done set**:
The sub-issues of a spec that count as done.

**AFK issue**:
A sub-issue an agent does unattended.

**HITL issue**:
A sub-issue a human does.
