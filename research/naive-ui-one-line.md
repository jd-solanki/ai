# Naive UI from coding agents, and the one line that changes it

Researched and tested 2026-12-26; a snapshot, true as of that date. Evidence: **(T)** tested
here, **(F)** source read first-hand, **(O)** opinion with no test behind it. A tag covers the
claims before it, back to the previous tag.

Rules for good screens live in [`ui-ux-skill-basis.md`](./ui-ux-skill-basis.md). This file
answers one question: which short instruction makes an agent build the product people expect.

```mermaid
xychart-beta
    title "Working features out of 16, mean of chat, kanban and booking"
    x-axis ["DESIGN.md", "setup today", "persona", "no ponytail", "no global setup", "short line", "go beyond", "long line"]
    y-axis "score" 0 --> 16
    bar [9.0, 9.3, 11.5, 13.2, 13.3, 14.2, 14.3, 14.7]
```

## Summary

- **The line:** `For UI, follow Jakob's law and ship the table stakes.` Added to today's setup,
  it raised the mean from 10.1 to 14.2 out of 16 over five apps, and won on each of the five. (T)
- **The cause is mostly the setup, not the model.** The same model without the `ponytail` skill
  scores 13.2 against 9.3 with it. `ponytail` says a vague request "gets the smallest version
  that does the core job", and "create a chat" is a vague request. The global `CLAUDE.md` adds
  "No gold plating, no scope creep". (T)
- **The line does not cause over-building on a small request.** "Add a button to copy the text
  of a message" gave one changed file and 36 to 42 added lines in every setup. (T)
- **`DESIGN.md` does not fix this.** It scored 9.0, no better than today's setup. It describes
  how a product looks, not what a user can do in it. (T)(F)

## Why the line works

- **Jakob's law**: "Users spend most of their time on other sites", so they "prefer your site to
  work the same way" [1]. It points the agent at the known product for the job. (F)
- **Table stakes**: what a product must have to be taken seriously. It makes the expected
  features part of the request, so the scope rules no longer cut them. (T for the effect; the
  mechanism is the author's reading.)

## Results

Mean score out of 16. Chat, kanban and booking ran in every arm. Time off and files are fresh
tasks, run after the lines were fixed.

| Arm                                    | Chat | Kanban | Booking | Time off | Files | Mean of all |
| -------------------------------------- | ---- | ------ | ------- | -------- | ----- | ----------- |
| Today's setup                          | 8.5  | 10.5   | 8.8     | 9.8      | 13.0  | 10.1        |
| + short line                           | 14.8 | 14.5   | 13.5    | 12.8     | 15.3  | 14.2        |
| + "Go beyond the basics" (Anthropic)   | 14.8 | 13.8   | 14.5    | 14.8     | 15.3  | 14.6        |
| + long line                            | 14.8 | 15.5   | 13.8    | 14.5     | 15.3  | 14.8        |
| + "You are a senior product designer." | 10.0 | 12.0   | 12.5    |          |       | 11.5        |
| + `DESIGN.md`                          | 8.5  | 9.5    | 9.0     |          |       | 9.0         |
| `ponytail` off                         | 14.0 | 13.0   | 12.5    |          |       | 13.2        |
| No global setup                        | 13.0 | 14.5   | 12.5    |          |       | 13.3        |

- Long line: `For UI, follow Jakob's law: ship every table-stakes flow of the app people already
use for this job. That is scope, not gold plating.`
- Anthropic's line: `For UI, include as many relevant features and interactions as possible. Go
beyond the basics to create a fully-featured implementation.` [2]

With the `ponytail` rule removed and the short line inside the real global `CLAUDE.md`, chat, kanban
and booking scored 14.8, 14.5 and 13.5, a mean of 14.2. No build loaded `ponytail` by itself,
though the skill was installed. (T)

The three winning lines are too close to rank on score. The short line is preferred for its cost
and focus: (T)

| Arm                      | Mean build time | Mean lines of code | Extras the tester called clutter                                      |
| ------------------------ | --------------- | ------------------ | --------------------------------------------------------------------- |
| Today's setup            | 163 s           | 350                | none                                                                  |
| + short line             | 252 s           | 962                | a demo user switcher                                                  |
| + "Go beyond the basics" | 282 s           | 1,335              | starred, saved and activity sections; guest emails; undo/redo toolbar |
| + long line              | 382 s           | 1,667              | starred, pinned and saved items; checklists; card limits              |

Time and lines are means of chat, kanban and booking.

## Examples

Each prompt is the whole request. (T)

| Prompt                                                         | Today's setup                                           | What the short line adds                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| "Create a chat for my team."                                   | Channels, direct messages, unread counts, a message box | Threads, reactions, edit and delete, search, new channels, mentions, file attach                        |
| "Create a kanban board for our tasks."                         | Columns, drag, add and delete a card                    | Labels or priority on the card, due dates, search and filters                                           |
| "Create a booking page where clients can book a call with me." | Calendar, slots, a form                                 | A time zone picker that moves the slots, add to calendar, reschedule and cancel; a taken slot goes away |

What the short line still misses: adding or renaming a kanban column, a message for a day with no
free slots, a 12/24 hour choice, half days and request search in the time off app.

## What others report

- A blind test of 12 admin screens gave no skill 19%, a visual design skill 18 to 19%, and a
  behaviour skill 44%. Good looks and complete behaviour are separate problems. The winner's
  author ran the test. [3] (F)
- Anthropic: without a planning step "the generator under-scoped", and one flawed workflow was "a
  gap in the base model's product intuition". [4] (F)
- OpenAI's front-end guide asks for "feature-complete controls, states, and views that a target
  user would naturally expect from the application". It gives no test. [5] (F)
- No source found tests a one-line UI prompt against a control. Reddit was not reachable, so
  direct developer complaints are thin here.

## DESIGN.md

- One Markdown file that Google defines as "a format specification for describing a visual
  identity to coding agents". The format is at version `alpha`. [6] (F)
- It covers colour, type, layout, shape, motion, voice and component style. No section covers
  user flows, screens or navigation. [6] (F)
- Claude Code loads `CLAUDE.md` or `AGENTS.md`, not `DESIGN.md`; one of them must point at it. [7]
  (F)
- It does keep an agent on style: off-style choices fell from 134 to 33 over 20 tasks [8]. In
  production code Atlassian found it weaker than its MCP server and skills, with about 92% more
  tokens than the MCP server, and says the results "should not be seen as conclusive" [9]. (F)
- With Nuxt UI, the theme and the official skill already hold the look. A `DESIGN.md` earns its
  place when a product has a brand voice and look of its own to protect. (O)

## How it was tested

- 32 apps, one build per arm and task, by Claude Opus 5.6 at medium effort in an empty Nuxt 4 and
  Nuxt UI project. No backend, no questions, no browser for the builder.
- "Today's setup" is the global `CLAUDE.md` with its skills. For chat, kanban and booking the
  line sat in the system prompt. For time off and files it sat in the project's `CLAUDE.md`.
- A list of 16 expected features per task was fixed before any app was opened.
- Claude Sonnet 5.5 used each app in a browser at desktop and phone width and scored it. It did
  not know the arm. The four arms with five tasks were scored twice, at most 1.5 points apart.

Limits:

- One build per cell. Trust the gap between about 10 and 14; ignore gaps of 1 or less.
- The feature lists reward completeness, so they favour lines that ask for it.
- The apps looked better too (3.3 to 4.0 out of 5), but that is the tester model's taste, not a
  person's.
- Not tested: other models, a large existing codebase, the `ux` and `ui` skills together with the
  line.

## Sources

1. https://lawsofux.com/jakobs-law/
2. https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
3. https://github.com/vietIT2002/enterprise-admin-ui-benchmark/blob/main/benchmark/runs/2026-11-07-compare-blind/COMPARE.md
4. https://anthropic.com/research/harness-design-long-running-apps
5. https://developers.openai.com/api/docs/guides/frontend-prompt
6. https://github.com/google-labs-code/design.md
7. https://code.claude.com/docs/en/memory
8. https://github.com/danbirman/drift-bench
9. https://www.atlassian.com/blog/how-we-build/atlassians-design-md-is-here-what-we-learned-testing-portable-design-context-in-practice
