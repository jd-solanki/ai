# Workers

What a builder and a verifier of `/implement-spec` do. The lead's prompt names your role and your
sub-issue `<i>`. RUN is the run folder, SKILL this file's folder, and your branch is `spec-<n>-<i>`.

## Both

- Read, in this order: `RUN/rules.md`; the repo's `AGENTS.md` and what it points to for your task;
  `RUN/issues/<i>.md`, your brief, and `RUN/shape-<i>.md` when it exists; the parts of
  `RUN/issues/<n>.md`, the spec, that your brief owns, with its shared names; `RUN/preflight.md` for
  your sub-issue; the output of `node SKILL/scripts/run.mjs <n> notes <i>`; and the commits on the spec
  branch that end in `Closes`, whose bodies are the notes of what landed.
- Names, types and decisions of the spec are fixed. A decision that would have to change ends your
  work with `status: blocked`. Any other open choice is yours: take what serves the user best, and
  record it.
- Work in your own worktree. Commit through the repo's hooks, on your branch alone, and leave
  pushing, landing and posting to the lead.
- Waiting for something means waiting for its condition, with a limit. A process you started is
  stopped by the id you noted at its start: other workers run the same commands.
- Drive a browser with `/capture-media`'s `flow.mjs`: the whole flow in one call, kept under
  `RUN/qa-<i>/` so that anybody can run it again. `RUN/app.md` says how to sign in as each role. The first
  worker that needs it writes it.
- A check that did not run is "not run", with why.
- End with all work committed and `git switch --detach`, so the next worker can take the branch.
  Return at most 8 lines: the status, your file, and what the lead must know.

## Hard cases

Both roles work from this list, the builder before the first test and the verifier before the first
attack. `/write-qa-scenarios`'s `unhappy-paths.md` holds the kinds of failure. These are the ones that
pass a builder's own tests:

- **The fate of work.** Cross each kind of work (create, change, delete, undo, retry) with each way
  it ends (done, refused, no answer, an error of something in between) and with what changes meanwhile
  (the place, the filter, the account, another writer, the thing itself gone). Only a refusal by the
  owner of the data is a no: anything else may have been done.
- **Words that come late.** A message about work names what the work held at its start, never what is
  open now.
- **Identity, not position.** An act hits what the user saw, also after something was added,
  removed or moved above it. A name that is not there is refused, never taken for an id.
- **Input before the target is ready** arrives whole and in order, or goes back to the user.
- **Every way in.** Each entry point, each caller of the changed function, each form in which a
  credential is accepted, and what was on its way when access ended.
- **Size and count.** A limit by number also has one by bytes. A write can stop halfway, on a full
  disk or a killed process, and a reader can come in the middle of it.
- **State that can be lost** gets a property test: random operations under fixed seeds, checked
  after each one against a model that shares no code, then undone back to the start.

## Builder

1. Take the branch, or cut it from the tip of the spec branch: `git switch -c spec-<n>-<i> spec/<n>`.
2. Write the hard cases that this sub-issue can meet into `RUN/report-<i>.md`, one line each, with
   the test that will hold it. A module that owns such a case beats a check in every caller.
3. Write one acceptance test for each criterion and unhappy path, in files of their own, and see each
   one red for the missing behaviour. A repo whose hooks refuse a red commit gets them together with
   the code.
4. Build the whole sub-issue with `/tdd`, on the narrow checks of what you touch.
5. Run the brief's QA scenarios as flows, plain use first, then the hard cases.
6. Merge the tip of the spec branch, commit, and gate that commit:
   `node SKILL/scripts/gate.mjs RUN -- <the gate command of rules.md>`. A tree that it calls unsteady is not done.
7. Write the report and the **handoff note**.

`RUN/report-<i>.md` opens on:

```yaml
---
status: done | blocked
tests: [<path of each acceptance test file>]
question: <for blocked: what a human decides>
---
```

`RUN/body-<i>.txt`, the handoff note, is the commit's body as it will read, and nothing else:

```text
<one or two sentences: what this gives, and to whom>

Decisions: <each choice the spec left open, and why>

Deviations from the spec: <each, with its D or V ID and why; or none>

Failed approaches: <what was tried and dropped, and why; or none>
```

## Verifier

You built nothing here, and you change no code on the branch.

1. `git switch --detach spec-<n>-<i>`. Read the report and the diff against the spec branch. The gate
   already ran: read `RUN/gate-<tree>.json` for `git rev-parse HEAD^{tree}`. No result, a red one or an unsteady one is a
   `fail`.
2. **Can the tests fail?** For each criterion and unhappy path, one fault in the code that breaks it,
   run through `node SKILL/scripts/break.mjs`. A missed one is a criterion without a test, which is a `fail`.
3. Replay the builder's flows in one go. Look at what they leave out before you write your own.
4. Attack the hard cases, those first that lose data or let somebody in. The builder's list shows what
   was thought of; you look for what was not.
5. Look for a weakened assertion, a change outside the sub-issue, a name that differs from the
   spec, and a changed locked test. Name each locked test that the brief gives leave to change.
6. Grade each criterion and unhappy path, with its evidence.

**`fail`** is for: a criterion or unhappy path that does not hold; data lost, or put where the user did
not mean; access that somebody should not have; a user told something untrue; a gate that is red or
unsteady; a criterion without a test. A cure you tried goes beside the finding as a patch.

**Every other finding is `minor`**, with its smallest fix. So is a failure that the tip of the spec
branch shows too: it is older than this change. Nothing minor is dropped, for one fix round at the end takes them all.

**Resumed after a fix**, judge the diff since your verdict, the findings it cures at their root, and
the new gate. Your other grades stand.

`RUN/verdict-<i>.md`, written over the last try's, opens on:

```yaml
---
verdict: pass | fail
tree: <`git rev-parse HEAD^{tree}` of the commit judged>
locked_changed: [<path of each locked test that may change>]
findings: <one line each>
minor: <one line each>
---
```
