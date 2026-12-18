---
name: weekly-catchup
description: Write the team's weekly catch-up on a project — where it is heading, where it stands, and what the team needs to know — from the week's code, tracker and agent chats.
argument-hint: "[since YYYY-MM-DD]"
disable-model-invocation: true
---

# Weekly catch-up

The **catch-up** is what the team reads before the weekly meeting. They know the project
but not the week. They want three answers in one minute: where the project is
**heading**, where it **stands**, and what they **need to know**. The week's activity is
evidence for those answers, never the answer itself: no commit lists, no file names.

The project is the repository you are invoked from. The **window** runs from Monday of
this week, 00:00 local time, to now, unless the user gave a start date.

## 1. Find the sources

Each project uses its own tools. Infer them from the repository and the machine; never
assume one.

| Kind | Where the clue is |
| --- | --- |
| Code host: pull or merge requests, issues | `git remote -v`, CI folders such as `.github/` or `.gitlab-ci.yml`, and an installed CLI (`gh`, `glab`) |
| Tracker: tickets | Ticket keys in commits and branch names (`ABC-123`), links in `README.md` or `CONTRIBUTING.md`, an installed CLI (`acli` for Jira, `linear`), or a connected MCP server |
| Release branches | `CONTRIBUTING.md`, CI deploy workflows, or the project context name the production and integration branches |
| Agent chats | The chat tools you have (Core Loop's `search-chats`), and session folders agents keep on disk (Claude Code's `~/.claude/projects/`) |
| Who I am | `git config user.name`, and the logged-in user of each CLI |

Check each CLI's `--help` for its query and field names before the first query.

**Done when** every kind has a named source, or is marked unavailable with the reason.

## 2. Gather

Fetch first: `git fetch --all --prune`. Then query every source in parallel, for the
window:

- **Commits** on every branch, without merges, counted by author.
- **Releases**: commits on the integration branch and not on the production one, and the
  date of production's last commit. Together they say what is live and what waits.
- **Pull or merge requests and issues** updated in the window, plus every open one. Split
  bots, such as Renovate, from people.
- **Tickets** assigned to me, created or updated in the window.
- **Agent chats** about this project: its main checkout (first line of
  `git worktree list`), its worktrees, and any folder an agent tool keeps them under.
  Read each chat's outline, and the last reply of any chat that settled a decision, a
  risk or a plan. Chats named after a PR or issue number (`implement-<N>`,
  `review-pr-<N>`) are pipeline runs on it: count them; their PR already tells the story.
  - Claude Code keeps one folder per working path in `~/.claude/projects/`: the path with
    every character outside `[A-Za-z0-9]` turned into `-`. Take the main checkout's folder
    and every folder that starts with it.

Leave out chats about other projects or personal tasks. A source that refuses (no login,
no access) is marked unavailable, with the reason, and the catch-up says so in its last
line.

**Done when** every source from step 1 has returned a list or is marked unavailable.

## 3. Make sense of it

- Group the week into **workstreams**: a feature, a client request, a release, an
  upgrade. Every merged PR, every new ticket and every chat that changed something
  belongs to one.
- Give each workstream its **state**, proven by a source: live in production (on the
  production branch), waiting for release (on the integration branch only), in review (an
  open PR or a ticket "In Review"), in progress (a branch or a chat with no PR), planned
  (a ticket only).
- **Direction** comes from where the workstreams and the new tickets point together. Name
  where the product is going, not what was done: "the app becomes the shipping hub other
  systems ask", backed by the tickets and PRs that show it.
- **Need to know** comes mostly from the chats: risks, decisions waiting on someone,
  dates, anything switched off on purpose, anything the client asked for.

**Done when** every merged PR and new ticket sits in a workstream, and every state can name
its source.

## 4. Write

Fill this shape. Leave a section out when it would be empty. Reference pull requests and
tickets the way their tool writes them (`#12`, `!12`, `ABC-123`), in brackets after the
sentence, so the sentence reads without them.

```markdown
# Weekly catch-up: <project> · <start> to <end>

**In one line:** <on track | at risk | blocked>: <why, in one sentence>.

## Where we are heading
- <a direction, one line> (<evidence>)

## Where we stand
| Workstream | State | What changed this week |
| --- | --- | --- |

## What you need to know
- <a risk, a decision we need, a date, or something switched off on purpose>

## Next week
- <the next step of a workstream, or a ticket we pick up>

<one line: sources used, and any marked unavailable>
```

- **Heading**: two to four directions.
- **Where we stand**: one row per workstream, its outcome for a user, never its
  mechanics. Upkeep, such as dependency updates and test fixes, shares one row, unless
  it changed something people notice.
- **Need to know**: at most five, the most important first. Each says who must act, if
  anyone.
- Plain words anyone on the team skims in a minute: no commit hashes, no file paths, no
  code terms only the author uses.

**Done when** the catch-up reads in a minute, and every claim in it traces to a source
from step 2.

## 5. Hand over

Print the catch-up in the chat, ready to paste. Below it, outside the catch-up, list what
you were unsure of: a state you could not prove, or a chat you could not place.
