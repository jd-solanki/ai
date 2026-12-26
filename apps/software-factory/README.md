# Claude Agent Factory

Put a label on a GitHub issue or pull request. A Claude Code session on your machine picks it up, as a herdr agent you can watch.

```mermaid
flowchart LR
  L["Label applied on GitHub"] -->|webhook| F["Tailscale Funnel"] --> S["src/server.ts"]
  S -->|"herdr pane run"| B["claude in a herdr tab,<br/>in its own worktree"]
  B -.->|"ends: the server applies the next agent's label"| L
```

`TRIGGERS` in `src/session.ts` lists each label, the skill it starts, the effort it runs at, and what its session is told.
`NEXT_STEPS` in `src/hand-off.ts` says where each run hands its work item when it ends.

Each session is named `<label> <repo>#<number>`, for example `agent:implement ai#1`.
It runs in a herdr tab labelled `<emoji> #<number> <title>`, the emoji naming the trigger label (🏗️ implement, 🔍 review, 🩹 fix, ⬆️ upgrade, 🧪 verify, 🐑 shepherd), in the first workspace with a pane at the clone itself. With none, the server opens a workspace named for the repo, which closes with its last tab.
It works in its own git worktree, `.claude/worktrees/<skill>-<number>` outside Core Loop, so two sessions never share a checkout.
Applying the label again reuses that worktree. When a pull request merges, the server removes its runs' worktrees, and its spec's. One with uncommitted changes or a session still running stays, and so does one whose merge happened while the server was down: remove those with `git worktree remove`.

## Requirements

- Node, in the range `engines` in the root `package.json` sets. The server runs TypeScript directly, with no build step.
- Claude Code, on an account that can run Opus. A normal `/login` is enough. Optional, for a login that keeps expiring: save a `claude setup-token` token in the account's config dir as `.oauth-token` (`~/.claude/.oauth-token`, mode 600), and runs use it instead. Core Loop signs in on its own and never reads this file.
- A session host, running on the factory machine: herdr, the Herdr app with `SESSION_HOST=herdr-app` in `.env`, Orca with `SESSION_HOST=orca`, or Core Loop with `SESSION_HOST=core-loop`. Each session starts in a new tab there, or a new chat in Core Loop. With herdr, Orca or Core Loop down, a run fails to start: the server takes its `…ing` label off and hands the work item back to you, as below.
  - Herdr app: the server calls `hc` and `herdr-app`, which must be on the server's `PATH`. A session runs in `hc`'s core, not the window, so it gets the core's environment and not the server's, and a closed window doesn't stop it. A run that starts with the window closed keeps its tab's number instead of its label. `hc ls` lists sessions and their state.
  - Orca: the server calls the `orca` command, which Orca puts on `PATH` only in its own terminals, so start the factory from one. The server adds each served clone to Orca's projects on its first run. Quitting Orca keeps its sessions running, but a run that ends before Orca is back keeps its `…ing` label until you remove it.
  - Core Loop 0.1.0-alpha.83 or later: the server calls the `coreloop` command, which must be on its `PATH`, and adds each served clone to Core Loop's projects on its first run. What differs from the other hosts:
    - A session is a chat, on the account `claude-use` picked and that account's newest Opus. Add each account you pick to Core Loop, using its config dir (`~/.claude-<name>`, or `~/.claude` when none is picked): a run on an account Core Loop doesn't have fails to start.
    - A chat runs in Core Loop's `auto` access mode: it asks before a step the agent marks dangerous, and the run waits for you in Core Loop. A trigger's `allow` commands are named in the prompt as a request. Nothing limits the chat to them.
    - A run's worktree is Core Loop's, on the branch `factory.<skill>-<number>` after Core Loop's branch prefix. It starts from what that project's Core Loop settings name, the remote's default branch unless you changed it. Applying the label again reuses it.
    - When a pull request merges, the server removes its runs' worktrees and their uncommitted files, and its spec's. It keeps their local branches. A worktree whose chat is still working stays, and so does one whose merge happened while the server was down: remove those in Core Loop.
    - Stopping or deleting the chat crashes the run. When a run ends its chat is settled: it leaves the sidebar's Done and stays in its project.
- curl 7.71 or later where sessions run, except in Core Loop: the `hc` core's `PATH` for the Herdr app, your shell's for herdr and Orca. The tab's shell retries its SessionEnd report with `--retry-all-errors`.
- `gh`, logged in. Repo webhooks work with the default `repo` scope.
- `playwright-cli`, with its browsers: `npm i -g @playwright/cli@latest`, then `playwright-cli install-browser`. The Verifier drives the browser through it.
- `ffmpeg` with `libx264` where sessions run. `/capture-media` compresses the behaviour check's videos with it; without it, the Verifier blocks every behaviour scenario that uses the browser.
- Tailscale, logged in. The first `tailscale funnel` run prints a link to allow Funnel on your tailnet.

## Conventions for every project

The server finds everything by convention. Each repo it serves needs:

1. A clone at `$REPOS_DIR/<owner>/<repo>`, matching GitHub's `owner/repo`. With `REPOS_DIR=~/Projects/github`, `acme/app` lives at `~/Projects/github/acme/app`. Sessions run there, not in the folder the server runs from.
2. Claude Code trust. In a folder you haven't trusted, `claude --worktree` exits at once, and the run crashes and asks for the trigger label again.
3. Every label in step 3 of [Add a project](#add-a-project).
4. The pipeline's skills (`create-spec`, `implement-spec`, `implement`, `create-pr`, `review-pr` and `verify-pr`) and the skills those call, pushed to the default branch. A session's worktree starts from it. Ours install from `jd-solanki/ai`; the root `skills-lock.json` lists where the rest come from.
5. `.claude/worktrees/` in `.gitignore`, or every session's worktree shows up as untracked in your clone.
6. A webhook to this server, using the JSON content type, the `issues` and `pull_request` events, and the secret from `.env`.
7. With Renovate, a config that extends [`renovate.json5`](./renovate.json5) after `config:recommended`, as its header shows. It holds what the Upgrader and `/merge-renovate-prs` rely on, such as the `⬆️ Renovate` label and draft pull requests; the repo adds only its own groups and holds.

## Start the factory

Once per machine, from `apps/software-factory`:

```bash
echo "GITHUB_WEBHOOK_SECRET=$(openssl rand -hex 32)" >> .env
echo "REPOS_DIR=$HOME/Projects/github" >> .env
echo "SESSION_HOST=orca" >> .env   # only to run sessions in Orca, or herdr-app for the Herdr app; herdr when unset
```

Then, from the repository root:

```bash
pnpm factory
```

In a second terminal:

```bash
tailscale funnel --bg --https=8443 3456   # the PORT in src/session.ts
tailscale funnel status                  # prints the public URL
```

Funnel serves on 8443, which leaves 443 free for dev servers that need it.

`pnpm factory` runs in the foreground, so the factory stops when its terminal closes.

For the first few minutes after you enable Funnel, webhooks can time out before they reach the server.

Once the server is up, `pnpm factory` checks that the internet can reach it, and prints `Reachable from the internet` or why not.
To check again later, such as when a label isn't picked up, run `pnpm factory:check` from the repository root.
`tailscale funnel status` reads only this machine's config, and on a tailnet machine MagicDNS answers for the Funnel URL, so both look fine while the internet can't reach the server.
The check resolves the Funnel URL through public DNS and asks the server whether it is up, failing after 8 seconds because GitHub gives up on a webhook delivery after 10.
If the host name doesn't resolve, Tailscale's public record for it is gone: run `tailscale funnel reset`, run your `tailscale funnel` commands again, and wait up to 5 minutes for DNS to catch up.

## In a machine of its own

On a Mac with OrbStack, the whole factory can run in a Linux machine: a run's temp files, containers and stray
processes stay in there, and it cannot reach the Mac's files or ports. `orb delete factory` cleans up everything.

```bash
./machine                                              # about 4 minutes, once
hc run --bg --name factory-login ./share-login          # signs it in as this Mac is, and keeps it so
```

[`share-login`](./share-login) copies the short-lived half of Claude Code's sign-in from the Mac's Keychain, and `gh`'s token. A
new sign-in, a renewal or a `claude-use` on the Mac reaches the machine within a second, runs in progress included. The half
that renews stays on the Mac. While `share-login` is stopped, runs fail once the token ends, within 8 hours.

Then open a shell in it, `orb -m factory -u agent bash -l`, clone this repository, and follow [Start the factory](#start-the-factory)
and [Add a project](#add-a-project) there, with these differences:

- Set `SESSION_HOST=herdr-app`: `./machine` connects the machine's `hc` to the Mac, so Herdr shows its sessions.
- Start the factory from the Mac, over SSH: OrbStack 2.3 forwards no port of a machine with `--isolate-network`, and `-L`
  carries it, here for `FACTORY_PORT=3457`:

  ```bash
  hc run --bg --name factory-box -- ssh -tt -L 127.0.0.1:3457:localhost:3457 agent@factory@orb \
    "bash -lc 'cd ~/Projects/github/jd-solanki/ai && pnpm factory'"
  ```

- With the lid closed, OrbStack stops the machine after a minute though the Mac runs on. [`stay-awake`](./stay-awake) prevents
  it while the charger is in: `hc run --bg --name stay-awake ./stay-awake`.
- Two factories can run side by side, so a move needs no pause: see [Move one repo at a time](#move-one-repo-at-a-time).
- Copy the files a served repo keeps out of git, such as the `.env.local` files its `.worktreeinclude` lists, with `orb push`.
- `./machine` copies this Mac's Claude Code settings, global `CLAUDE.md`, output styles, mods and two skills with
  [`share-settings`](./share-settings). Run it again after you change one of them.
- Raise OrbStack's memory limit, `orb config set memory_mib 32768`: all runs share it.

Worktrees come ready: [`worktree`](./worktree) is Claude Code's `WorktreeCreate` hook there, so a run's worktree and each
subagent's start as a snapshot of one already installed. The first in a repo installs, and so does the first after its
lock file changes; every other takes seconds: about 6 in place of 36 for a large repo.

### Move one repo at a time

The factory in the machine takes a port and a path of its own behind the same Funnel. In its `.env`:

```bash
FACTORY_PORT=3457
FACTORY_URL=https://<machine>.<tailnet>.ts.net:8443/box
```

Then, on the Mac:

```bash
tailscale funnel --bg --https=8443 --set-path=/box 3457
gh api "repos/$REPO/hooks" -q '.[] | "\(.id) \(.config.url)"'                 # the repo's webhook
gh api -X PATCH "repos/$REPO/hooks/<id>/config" -f url="$FACTORY_URL"         # its next runs start in the machine
```

A run in progress ends in the factory that started it. The way back is the same `PATCH` with the old URL.

For an instant reset, keep a copy once it is set up: `orb stop factory && orb clone factory factory-clean`.
The runs' transcripts go with the machine: `orb pull -m factory /home/agent/.claude/projects <folder>` keeps them.

## Add a project

Run these from `apps/software-factory` so `.env` loads. The numbers match the conventions above.

Steps 1 to 3 need write access to the repo:

```bash
set -a; . ./.env; set +a
REPO=owner/repo
FUNNEL_URL="https://$(tailscale status --json | jq -r '.Self.DNSName | rtrimstr(".")'):8443/"

# 1. Clone to the convention path
gh repo clone "$REPO" "${REPOS_DIR:?run from apps/software-factory so .env loads}/$REPO"

# 2. Trust it: accept the prompt, then /exit
(cd "$REPOS_DIR/$REPO" && claude)

# 3. Labels
gh label create issue:spec -R "$REPO" --force -d "Spec an agent implements unattended"
gh label create issue:AFK -R "$REPO" --force -d "Sub-issue an agent does unattended"
gh label create issue:HITL -R "$REPO" --force -d "Sub-issue a human does"
gh label create issue:HITL-done -R "$REPO" --force -d "The human finished this HITL issue"
gh label create agent:implement -R "$REPO" --force -d "Factory: implement this spec and open a draft PR"
gh label create agent:implementing -R "$REPO" --force -d "Factory: an Implementer run holds this spec"
gh label create agent:review -R "$REPO" --force -d "Factory: review this PR"
gh label create agent:reviewing -R "$REPO" --force -d "Factory: a review run holds this PR"
gh label create agent:fix -R "$REPO" --force -d "Factory: fix this PR's review findings"
gh label create agent:fixing -R "$REPO" --force -d "Factory: a Fixer run holds this PR"
gh label create agent:upgrade -R "$REPO" --force -d "Factory: upgrade the code for this Renovate PR (needs ⬆️ Renovate)"
gh label create agent:upgrading -R "$REPO" --force -d "Factory: an Upgrader run holds this PR"
gh label create agent:verify -R "$REPO" --force -d "Factory: try this PR's QA scenarios"
gh label create agent:verifying -R "$REPO" --force -d "Factory: a Verifier run holds this PR"
gh label create agent:shepherd -R "$REPO" --force -d "Factory (experiment): take this PR to ready, picking the work it needs"
gh label create agent:shepherding -R "$REPO" --force -d "Factory: a Shepherd run holds this PR"
gh label create agent:handed-back -R "$REPO" --force -d "Factory: a run left this to the assignee"
```

Step 6 needs admin access to the repo, in the same shell:

```bash
# 6. Webhook
HOOK_ID=$(gh api "repos/$REPO/hooks" \
  -f "config[url]=$FUNNEL_URL" -f 'config[content_type]=json' \
  -f "config[secret]=${GITHUB_WEBHOOK_SECRET:?run from apps/software-factory so .env loads}" \
  -f 'events[]=issues' -f 'events[]=pull_request' --jq .id)
```

<details>
<summary>Step 6 without <code>gh</code>, for a repo admin who isn't you</summary>

Send the admin the two values below. The secret signs webhooks for every served repo, so send it privately.

```bash
echo "$FUNNEL_URL"
echo "$GITHUB_WEBHOOK_SECRET"
```

The admin then, on GitHub:

1. Opens the repo's **Settings → Webhooks → Add webhook**.
2. Sets **Payload URL** to the Funnel URL.
3. Sets **Content type** to `application/json`.
4. Sets **Secret** to the secret.
5. Picks **Let me select individual events**, ticks **Issues** and **Pull requests**, and unticks **Pushes**.
6. Leaves **Active** ticked and clicks **Add webhook**.

GitHub sends a ping when the webhook is created. In the webhook's **Recent Deliveries** tab, a ping that reached the server shows response `200`.

</details>

Steps 4 and 5 change the project itself, so commit them there:

```bash
cd "$REPOS_DIR/$REPO"
pnpm dlx skills@latest add <source> --skill <name>   # once per skill
echo '.claude/worktrees/' >> .gitignore
git add -A && git commit -m "chore: set up agent factory" && git push
```

If you ran step 6 with `gh`, check that GitHub reaches the server, in the same shell. A ping answers `200`:

```bash
gh api -X POST "repos/$REPO/hooks/$HOOK_ID/pings"
gh api "repos/$REPO/hooks/$HOOK_ID/deliveries" --jq '.[0] | "\(.event) \(.status_code)"'
```

## Run on more than one machine

GitHub has no failover between webhooks: a repo can hold several, and each one receives every event.
Give each factory machine its own webhook, and decide which one takes the work.

Set up every machine as in [Start the factory](#start-the-factory), with its own `.env`.
On each one, repeat steps 1, 2 and 6 of [Add a project](#add-a-project): its own clone, its own trust, and its own webhook, to its own Funnel URL with its own secret.
The labels, the skills and `.gitignore` live in the repo, so they are done once.

Never run two factories on one repo without one of the setups below: both would start a run on the same work item.

### One machine at a time

You work at home some days and at the office on others, and only the machine you're at is on.

Run `pnpm factory` and Funnel only on the machine you're using.
The other machine's webhook delivery fails and shows as failed in **Recent Deliveries**, and nothing else happens.
To switch machines, stop the factory on one and start it on the other.

### A preferred machine and a fallback

Both machines stay on, and you want the office machine to take the work whenever it is up, with the home machine taking over when it isn't.

In the fallback's `.env`, list the Funnel URLs of its preferred factories, highest first:

```bash
# Home machine's .env. The office machine sets no DEFER_TO, so it takes every delivery it gets.
DEFER_TO=https://office.<tailnet>.ts.net:8443/
```

On every delivery, the fallback asks each listed factory whether it is up, waiting up to 2 seconds each.
If one answers, it replies `Deferred to <url>` and does nothing.
If none answers, it takes the work.
A third machine lists both URLs, office first.
The check asks whether a factory is up, not which repos it serves, so set up every repo on every machine: a repo served only by the fallback is deferred and lost.

To change the order, move `DEFER_TO` to the other machine's `.env` and restart both factories.

A preferred factory that answers the check and then stops before claiming the work item drops that event.
Apply the trigger label again to retry.

## Use it

Apply a trigger label on GitHub:

- `agent:implement` on an issue that carries `issue:spec`, which is what `/create-spec` files. The session builds the spec's sub-issues, in parallel where none blocks another, or the spec itself when it has none, and opens a draft PR.
- `agent:review` on a pull request. The review posts each finding as a thread and keeps one summary comment with a score.
- `agent:fix` on a pull request. The session fixes the review's threads.
- `agent:upgrade` on a Renovate PR, which must carry `⬆️ Renovate`: [`renovate.json5`](./renovate.json5) sets it. The session reads the release notes in its body, and brings the code in line with the new versions. The PR comes back still a draft, because marking it ready runs its CI: mark it ready when you merge it.
- `agent:verify` on a pull request. The session tries each QA scenario in its body, ticks the ones that pass, posts each failure as a thread and keeps one QA comment.
- `agent:shepherd` on a pull request, an experiment beside the flow below. One session picks the review, fix and QA work the change needs, runs QA scenarios in parallel waves, and marks the PR ready itself when a scenario needs its preview. When it stops, the server marks the PR ready only if the head has a dry review and, with QA scenarios, a QA pass; otherwise it moves the PR back to draft and hands it back to you. Its log comment on the PR says what it ran, skipped and carried. The served repo needs `shepherd-pr` beside the pipeline's skills.

You apply the first label. When a run ends, the server reads GitHub and applies the next one:

```mermaid
flowchart LR
  I["agent:implement<br/>on a spec"] -->|"draft PR"| R["agent:review"]
  A["agent:upgrade<br/>on a Renovate PR"] -->|"commits on its branch"| R
  A -->|"nothing to change"| D
  A -->|"no comment"| H
  R -->|"tasks"| X["agent:fix"] -->|"every thread answered"| R
  X -->|"a thread left open"| H
  R -->|"dry of the head, with QA scenarios"| V["agent:verify"]
  R -->|"dry of the head, none"| D["PR ready for review,<br/>a Renovate PR left a draft"]
  R -->|"dry of an older head"| R
  V -->|"pass after a dry review of the head"| D
  V -->|"pass, head not dry-reviewed"| R
  V -->|"fail"| X
  R -->|"ended"| H["agent:handed-back,<br/>assigned to you"]
  V -->|"ended"| H
  I -->|"no draft PR"| H
  D --> H
```

The review's verdict is a marker in its summary comment, written by `/review-pr`, and QA's is one in its QA comment, written by `/verify-pr`, so each served repo needs the skills that write them.
A run that hands its work item to no agent waits on you: a PR marked ready, a Renovate PR left a draft, or a run whose next step GitHub doesn't show, such as a review with no verdict of its own or a fix that left a thread unanswered. The work item gets `agent:handed-back` and is assigned to whoever applied the label, and the factory's one comment on it says what is left.
Search `is:open label:agent:handed-back assignee:@me` on GitHub, or save it as a GitHub Mobile shortcut, for everything waiting on you.

When a run starts, the server swaps the trigger label, and any `agent:handed-back`, for its `…ing` label.
The run ends when its session stops with no background work left and starts no other turn within five seconds, or when Core Loop reports its chat completed: the server closes the run's herdr tab, takes the `…ing` label off and hands the work item on.
A run whose session ends any other way, such as an API error, a closed tab or herdr stopping, crashes: the label comes off too, it is handed back the same way, and the factory's one comment on it asks for a retry.
Apply the trigger label again to retry or resume. Applied while the `…ing` label is still on, it is removed and nothing starts.

Then, on the factory machine, each session shows in its session host, labelled with its trigger's emoji and work item: a tab in herdr's agent list, the Herdr app or Orca, a chat in Core Loop's sidebar. Open it there to watch or answer.

```bash
herdr agent list   # sessions and their state
```

Sessions the `claude` command runs are in auto mode, whatever your default permission mode is; a Core Loop chat runs in Core Loop's `auto` access mode, as above. A session waiting on an approval stays stuck until you answer it in its session host.

To add a trigger, add a line to `TRIGGERS` in `src/session.ts` and its next step to `NEXT_STEPS` in `src/hand-off.ts`, create its label in each repo, and restart the server.

## More

- Contributing, project status and known gaps: [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- Commands: the `scripts` block in [`package.json`](./package.json)
