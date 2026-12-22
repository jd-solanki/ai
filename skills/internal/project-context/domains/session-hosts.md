# Session hosts

confidence: provisional — Orca's adapter, the Herdr app's and Core Loop's are built but have run
no factory session yet, and a run's tab in Orca is still found by a handle an Orca restart invalidates.

## Words

**Repo workspace**:
A herdr workspace, or a Herdr app space, with a terminal at a served repo's clone, where that
repo's runs open as tabs.
_Avoid_: run workspace, project workspace

## Rules

- A factory runs one session host adapter: the one its owner names in that factory's
  configuration. Factories on different machines may name different ones.
- An adapter for a host with tabs hosts the `claude` command static code builds. It opens a tab for the run at the
  served repo's clone without taking focus, labels it, runs the command there, and closes the
  tab when the run ends. The command, its hooks and its worktree stay static code's.
- An adapter for a host that takes a prompt, as Core Loop does, starts a chat from the launch.
  The host makes the worktree under the launch's name, and the adapter names the account, the
  model and the access mode. The launch's `allow` reaches the chat as a request, not a limit.
- Every adapter removes a run's worktrees once the pull request merges, and never one the factory
  did not name. Where `claude` makes them, one with uncommitted changes or a live session stays.
- A run never ends on a session host's state where Claude Code's hooks run: its end comes from
  them. Core Loop runs none, so it reports a chat's state to the server itself, and its adapter says
  which hook that state stands for. A chat that needs its owner keeps its run.
  Either way the server alone ends the run.
- Closing an adapter's tab ends the session, so its SessionEnd fires. Stopping the host either
  does the same, as stopping herdr does, or leaves the session running for the adapter to close
  once the host is back, as quitting Orca does. Closing the Herdr app's window stops nothing:
  the session runs in `hc`'s core, which the adapter reaches without the window.

## Reasons

- The session host is a layer because the owner moves between hosts, herdr and then Orca,
  and each factory picks its own. One per factory, because two would split the one place the
  owner watches runs. `docs/adr/0001-factory-layers.md`
- A session runs where the owner watches it, not as a background session: an interactive
  `claude` in a host's tab, or a chat in Core Loop. So the owner sees every run beside their own,
  in the host's agent list or sidebar.
- The launch carries the run's parts, never one harness's flags. Each adapter builds its host's
  form from it: a host with tabs the `claude` command, which keeps a run's end on Claude Code's
  hooks, and Core Loop a prompt. A part a host cannot take, it ignores.
  `docs/adr/0002-session-hosts-that-take-a-prompt.md`
- Core Loop's adapter uses the documented `coreloop` commands only. The route that opens a
  terminal belongs to the app's own panel and can change without notice.
- Orca's adapter would use `orca terminal create`, not `orca agent launch`: no launch flag
  carries the factory's `--settings`, `--worktree` or `--permission-mode`.
- The Herdr app's adapter runs a session with `hc run` and labels it into the window, not with
  `herdr-app do tab.new`: a new tab is shown at once, and `hc` alone needs no window to start or
  end a session. `herdr-app` only names the tab.
- Quitting Orca leaves its sessions running in its terminal daemon, but every `orca` call fails
  until Orca is back, and then the old terminal handles are invalid. A run that ends in that window
  keeps its claim until its tab closes, so Orca's adapter must find a run's tab by something a
  restart keeps, not by its handle. `research/orca-runtime-lifetime.md`
- A run's tab opens in the repo workspace, so a served repo's runs sit beside the owner's own
  tabs for it instead of each in a workspace of its own.
- A host's state is a view, not a record: herdr itself says `idle` and `done` do not prove
  completion.
- `blocked` keeps the claim with no code: herdr shows it only while a dialog is up, inside a
  turn, and Stop fires only after a turn ends.
- A run tab herdr restores after a restart is left alone: its run already crashed on
  shutdown, and it comes back as a shell with no session and no claim.

## Fences

- **Closing a run's workspace closes the owner's tabs.** A run's tab shares the repo workspace
  with the owner's own, so a run's end and a failed launch close the tab alone. herdr removes a
  workspace the factory opened along with its last tab. `apps/software-factory/src/session.ts:closeTab`
- **`herdr agent start` never returns for a working session.** It waits until the agent is
  ready for input, and a session working on its prompt is not, so after 30 seconds it timed
  out and the factory closed a healthy run. The factory types the command into the pane
  instead, once the shell's prompt is up. `apps/software-factory/src/session.ts:startSession`
- **herdr's `idle` is not the end of a run.** A turn that ends while the session's own
  background shell runs shows `idle`, then `working` again when the session resumes by itself.
  A run never ends on herdr's state. `apps/software-factory/src/run-end.ts:handleRunReport`
- **`hc run` makes a session the caller's child.** The factory server runs in an `hc` terminal,
  so without `--no-parent` every session ends with the server and reports to it as notes typed
  into its terminal. `apps/software-factory/src/herdr-app.ts:startSession`
- **`hc kill` answers `not_found` for a kill that worked.** `--rm` removes the terminal as it
  dies, so `not_found` counts as closed. `apps/software-factory/src/herdr-app.ts:closeTab`
- **The window refuses a rename until it adopts the tab.** A `tab.rename` right after `hc run`
  fails with `no tab`, so the adapter retries that error alone, and never makes `startSession`
  wait for it: a run registers when `startSession` returns, so a crash during the wait finds no
  run and keeps its claim. `apps/software-factory/src/herdr-app.ts:renameTab`
- **A session gets `hc`'s environment, not the server's.** `hc run` starts it in the core, so
  a variable set only in the server's `.env` never reaches it.
  `apps/software-factory/src/herdr-app.ts:startSession`
- **Core Loop never repeats a report the server answered below 500.** A chat that fails at once can
  report before its run registers, and a 404 there would lose the end and hold the claim. So the
  server answers 503 while a run is starting, and Core Loop reports again.
  `apps/software-factory/src/run-end.ts:handleRunReport`
- **A session ended with its tab leaves its worktree locked.** Claude Code locks it under the
  session's pid, and git refuses to remove a locked worktree, so the adapter unlocks one whose
  process is gone. `apps/software-factory/src/session.ts:removeWorktrees`
- **Core Loop's worktree cleanup takes the whole project.** It would remove the owner's own
  worktrees too, so the adapter removes a run's by name.
  `apps/software-factory/src/core-loop.ts:removeWorktrees`
- **An owner's worktree can get a run's name.** Core Loop can name one after its chat's title, so a
  chat titled `/review-pr 12` gets `review-pr-12`. A run would work in it, and the merge would
  delete it. The factory's names carry a dot, which a name made from a title never does.
  `apps/software-factory/src/core-loop.ts:worktreeName`
- **Archiving a factory worktree loses its retry.** Runs leave their worktree detached, and Core
  Loop restores no archive whose HEAD left its branch. Once the owner runs Core Loop's cleanup of
  settled chats' worktrees, the next trigger on that work item fails until a human deletes the
  archive. Naming the worktree by id would not help: an archived worktree takes the same restore
  path. `apps/software-factory/src/core-loop.ts:startSession`
- **Only a `/skill` in the prompt loads a user-invoked skill in Core Loop.** `load-skill` refuses
  one with `disable-model-invocation`, so a trigger's skill must open the prompt, not be named in
  its text. `apps/software-factory/src/core-loop.ts:chatPrompt`

## Where it lives

`apps/software-factory/src/server.ts` (`sessionHosts`: the adapters `SESSION_HOST` picks from),
`apps/software-factory/src/session.ts` (`startSession`, `closeTab`: the herdr adapter;
`sessionCommand`: what every adapter for a host with tabs runs), `apps/software-factory/src/herdr-app.ts` (the
Herdr app adapter), `apps/software-factory/src/orca.ts` (the Orca adapter),
`apps/software-factory/src/core-loop.ts` (the Core Loop adapter),
`research/herdr-orca-t3code.md` (what herdr, Orca and T3 Code each offer an adapter).
