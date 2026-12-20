# A session host may take a prompt, and then the host reports the run's end in a hook's terms

The owner wants the factory's runs in Core Loop. Core Loop drives Claude Code itself: it takes a
prompt, a model and an effort, creates the worktree, and turns Claude Code's hooks off. So the
launch carries the run's parts, never one harness's flags: the skill, its brief, the effort, the
permission grants and the worktree name. Each adapter builds the form its host takes from them,
the `claude` command or a chat, and ignores a part its host cannot take. A host that
runs no hooks reports the chat's end to the server itself, and its adapter says which hook that end
stands for, so the server stays the one place that decides how a run ends.

This reopens the launch request ADR 0001 rejected for now, for the session host layer alone.
In a Core Loop session Core Loop is the harness: Claude Code runs the model, and Core Loop decides
its tools and turns its hooks off. The harness is still no layer the owner picks; jd-solanki/ai#50
holds that.

Decided 2026-12-17, against Core Loop 0.1.0-alpha.79. The report and the consequences are as of
2026-12-20, against 0.1.0-alpha.83.

## Considered options

- **Running the `claude` command in Core Loop's terminal**, which keeps one form of launch and the
  hooks. Rejected. No `coreloop` command opens a terminal on a command the caller gives: the two
  that open one run Claude Code's own sign-in and limit reset for an account id. The app's HTTP
  route that opens a terminal is its own, marked as the user's panel, and takes no command or
  title.
- **A launch that carries the `claude` command beside its parts.** Rejected: a host that takes a
  prompt would get another harness's flags, and the parts and the command could disagree.
- **Ending the run inside the adapter**, with no reports. Rejected: release, crash and hand-off
  would then have a second path, beside the tested one.

## Consequences

- Core Loop has no allow list per chat, so a trigger's `allow` grants reach one as a request in its
  prompt, and nothing stops it running another command. Its `auto` access mode asks the owner
  before a step the agent marks dangerous.
- Core Loop makes the worktree under the name the launch gives, so a re-trigger resumes from
  unpushed work, and the adapter removes the worktree once the pull request merges.
- A Core Loop chat has no Skill tool, so its prompt tells a skill that names it to call
  load-skill.
