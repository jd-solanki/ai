# The software factory: a short guide

You put a label on GitHub. An agent does the job. This page tells you how to start the factory, how to see its jobs, and
what to do when something is wrong.

```mermaid
flowchart LR
  L["You put a label<br/>on GitHub"] --> F["Factory<br/>in the box"]
  F --> J["Agent job"]
  J --> P["Pull request,<br/>review, fix, QA"]
  J -.->|"you watch"| H["Herdr on your Mac,<br/>or on your phone"]
```

**The box** is a Linux machine inside OrbStack, with the name `factory`. The jobs run in there, not on your Mac.

## Start it, and see if it runs

Open a terminal in the `ai` folder and run:

```bash
pnpm box
```

This one command does two things. It starts each part that is not running. Then it shows you what runs:

```text
Factory in the box: running
Factory on the Mac: running
  factory/t7  agent:review nuxtstart#782  working  Checking the fixes
Jobs in the box: 1
```

You can run it as often as you like. It never stops a job. **Run it once after each restart of your Mac or of OrbStack.**

## See what an agent does

**In Herdr on your Mac:** look at the list **Agents** on the left. A job in the box has the word `factory` beside it. Click
it. The closed group **factory** under **Spaces** holds the same jobs.

**In any terminal:** take the name from `pnpm box` and run:

```bash
hc attach factory/t7
```

You see the job live, and you can type to the agent. To leave, press `ctrl` and `\` together. The job goes on.

## On your phone

1. Open a terminal of your Mac in the Herdr app.
2. Type `hc` and press Enter.
3. Pick a job that starts with `factory/`.

## Give it a job

Put one of these labels on GitHub. The next steps start by themselves.

| You want                | Label             | Put it on             |
| ----------------------- | ----------------- | --------------------- |
| Build a spec            | `agent:implement` | the issue of the spec |
| Review a pull request   | `agent:review`    | the pull request      |
| Fix what a review found | `agent:fix`       | the pull request      |
| Try the app by hand     | `agent:verify`    | the pull request      |

When a job needs you, the pull request gets the label `agent:handed-back` and a comment.

## Which factory does which repo

The box takes `nuxtstart` and `herdr-app-config`. The factory on the Mac takes the others. Start that one with `pnpm factory`,
and keep its terminal open.

## When something is wrong

| You see                                                           | Do this                                                                    |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| A label does nothing                                              | Run `pnpm box`. Then take the label off and put it on again.               |
| A label like `agent:reviewing` stays, but `pnpm box` shows no job | The job is lost. Take that label off, and put `agent:review` on again.     |
| A job does nothing for a long time                                | Open it with `hc attach`. It may wait for an answer on the screen.         |
| `docker` or OrbStack does not answer                              | Open the lid of your Mac. Then run `pnpm box`.                             |
| Nothing helps                                                     | Run `orb restart factory`, then `pnpm box`. This ends all jobs in the box. |

**Keep the charger in while the lid is closed.** Without it, the box stops until you open the lid.

## Stop it

```bash
hc kill factory/factory-server
```

Do this only when `pnpm box` shows no jobs. A job that still runs is then not followed by the next step.
