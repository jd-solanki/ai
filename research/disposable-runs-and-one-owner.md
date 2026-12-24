# Disposable runs and one owner: what the factory takes from pstack, and where it lives

Researched and measured 2026-12-24; a snapshot, true as of that date. Evidence: **(M)** measured
here; **(F)** fetched and read; **(I)** inferred by the author. pstack is read at commit `aa9d1df`
of [cursor/plugins](https://github.com/cursor/plugins/tree/main/pstack) (MIT). The logs are one
month of factory runs, 195 of them, mostly on one served repo. "Cost" is tokens weighted by price.

```mermaid
flowchart LR
  L["Label on GitHub"] -->|webhook| P["The Mac's port,<br/>Tailscale Funnel"]
  P -->|"OrbStack forwards it"| S
  subgraph M["One OrbStack machine, deleted to start clean"]
    S["Factory server"] --> R["Runs, clones, worktrees,<br/>Docker, browsers"]
  end
  K["The Mac's Keychain"] -->|"share-login: the access token,<br/>whenever it changes"| M
  M -->|"terminals"| H["Herdr on the Mac"]
```

## Summary

- **Box the factory, not the run.** The whole factory runs in one isolated OrbStack machine, with no
  change to its code: it already runs on Linux. Deleting the machine cleans everything a run left. (M)
- A machine per run was built first and dropped. It worked, but it needed a way to carry code in and
  out, a key per run, a new way to report a run's end, and an adapter per operating system. (M)
- What costs time is waiting, and what costs tokens is five agents reading one change in turn. A
  machine changes neither; the skills do.

## What runs leave on the host

| One month, 195 runs (M)                                            | Amount                                           |
| ------------------------------------------------------------------ | ------------------------------------------------ |
| Temp folders from one test helper                                  | 102,847, about 40 GB; one full test run adds 613 |
| Docker volumes on the owner's engine                               | 53, 17.7 GB, 98% unused                          |
| Worktrees in the served clone                                      | 27 GB                                            |
| Commands that changed the shared Docker engine                     | 120, in 26 runs                                  |
| `pkill` or `killall`, which match by name across the whole machine | 41, in 20 runs                                   |
| Writes to home dotfolders                                          | 114, in 63 runs                                  |
| A finished run held open by one leftover shell                     | 1, for 290 minutes                               |

## The machine

`apps/software-factory/machine` makes it in about 4 minutes. Tried with the factory's server, its tests, a
session started as the Herdr app's adapter starts one, and a made-up sign-in: (M)

- The server answers, and refuses an unsigned webhook. A session's hook reaches it on `localhost`.
- A session sees the shared sign-in, and Herdr on the Mac lists its terminal.
- With `--isolate-network`: no Mac files, no `mac` command, none of the Mac's ports. Without it, the
  machine reached the factory server on the Mac.
- A port on the machine's loopback is on the Mac's too, so Funnel stays as it is, and a dev server in
  the machine opens on the Mac under its own checkout name with `portless alias <name> <port>`.

A served repo's lint, types, 1,098 tests, Postgres, dev server and Chromium all ran in such a machine.
The three places took turns, on a Mac busy with other work: (M)

|                                                              | Mac         | OrbStack machine | Docker sandbox |
| ------------------------------------------------------------ | ----------- | ---------------- | -------------- |
| Type check of every package, warm                            | 15.2 s      | 13.3 s           | 12.5 s         |
| One eighth of the app's tests, 4 of 12 cores in the machines | 24.6 s      | 27.3 s           | 30.7 s         |
| The same tests, three runs at once, no core limit            | 26.5 s      | 26.1 s           | not tried      |
| An edit, until the Mac's browser shows it                    | under 0.1 s | under 0.1 s      | under 0.2 s    |

### Set up once, then snapshot

The machine's disk is btrfs, so a folder can be copied without copying its files. With one served repo,
1.5 GB and 183,000 files installed: (M)

| A new worktree                                                 | Time                        |
| -------------------------------------------------------------- | --------------------------- |
| `git worktree add` and `pnpm install`, in the machine          | 36 s                        |
| A snapshot of an installed one, moved to the right commit      | 0.1 s; three at once, 0.3 s |
| The same, plus the `pnpm install` that puts its own path in it | 6 s; three at once, 11 s    |
| The first in a repo, and the first after its lock file changes | 51 s, 8 s                   |

Claude Code's `WorktreeCreate` hook replaces how it makes every worktree, for `claude --worktree` and for a
subagent alike [3] (F), so neither the skills nor the factory's code change. `claude --worktree` used it. (M)
An isolated machine refuses `btrfs subvolume delete`, to root too; `git worktree remove` works, in 2.5 s. (M)

### The sign-in

The owner's rule: no second sign-in, and no folder that needs one. A loop on the Mac, `apps/software-factory/share-login`,
copies the access token alone from the Keychain into the machine whenever it changes. Why this and nothing simpler:
`research/claude-sign-in-in-a-machine.md`.

### What it does not protect

- Runs share the machine, as they share the Mac today. One run can still stop another's process.
- All OrbStack machines share one Linux kernel. OrbStack calls that fine for "AI agents that aren't
  trying to break out", and not for malware. [1] (F)
- A key in the machine can be sent anywhere. Docker Sandboxes keep real keys outside, behind a proxy,
  with a kernel each. [2] (F) They are the answer once a run takes code or text from strangers.

### If runs must not share a machine

`orb clone` copies a prepared machine in 0.2 s, and the copy answers in 1.4 s. (M) Docker Sandboxes
took 4 min 26 s to save one and 5.2 s per copy, without the container images in it. (M) On Linux,
[Incus](https://linuxcontainers.org/incus/) copied in 0.03 s on btrfs, tried in an Ubuntu machine, not
on a real host; its containers reach the host's ports until one `nft` rule closes them. (M) A Linux
factory machine needs none of this until it wants to start clean: it is the machine.

## Where the time goes

Of their active time in the month, build agents spent 81% on tools and QA agents 85%. (M) Tests were
34% of the first. Commands holding a `sleep` were 52% of the second: about half of that was an agent
that clicked, slept and looked again, and a fifth was one pull request waiting out a payment
provider's rate limit, which no script removes.

## What pstack does that we adopt

| pstack                                                                 | What it replaces here                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| "A problem the PR's base already has … doesn't block"                  | QA that fails a pull request for older bugs: one 141-line change took 10 runs  |
| Build the tool that does the work, not the work by hand                | a merge agent, and a browser driven one shell command at a time                |
| One owner carries a change to ready, and whoever judges never wrote it | five sessions that each read the change again                                  |
| A finding counts only with a command whose output shows the failure    | one prove agent per finding: 9% of cost, while about 6% of findings are killed |
| Ten lines every subagent reads first                                   | 24,000 tokens at each subagent's start, 8,600 of them the skill list           |
| A project skill for driving the app, with a feature map                | sign-in and record scripts each QA lead writes again                           |
| A mistake made twice becomes a type, a lint or a test                  | another rule in a skill                                                        |

The first two are in. Left out: panels of several vendors' models and `xhigh` effort (cost); merging by
itself (`/project-context` holds why a human merges); cloud agents (they cost money).

## Does one owner hold up?

The Shepherd is that owner, half grown. On pull requests of 141 to 650 lines: (M)

|                | Shepherd, 10 | Relay, 6 |
| -------------- | ------------ | -------- |
| Median cost    | 5.2          | 10.0     |
| Median minutes | 37           | 67       |

Few, and not the same changes. Nobody has counted the bugs that surface after the merge, so this
says cheaper, not as good. Before the relay goes: freeze ten merged pull requests with known bugs, run
both ways, and compare the bugs found.

## Open

- No real run has gone end to end in the machine: that needs the owner's leave to use the real sign-in.
- Runs in OrbStack share its memory limit, 16 GB here by default against the Mac's 48.

## Sources

1. <https://docs.orbstack.dev/machines/isolated>
2. <https://www.docker.com/blog/how-to-sandbox-claude-code/>
3. <https://code.claude.com/docs/en/hooks.md>, "WorktreeCreate"
