---
name: capture-media
description: >
  Take screenshots or record a video of a page in the running app, saved as files: a showcase of a
  change for a pull request body, or proof of a behaviour check. Picks the media, records it with
  playwright-cli, hides personal data, and fits each video under GitHub's 10 MB limit with ffmpeg.
  Use when asked for screenshots or a video of a page or flow, or when a pull request or a QA run
  needs media.
metadata:
  requires:
    - skill: ux
---

# Capture media

You capture what the browser shows and save it as files in a folder the caller names. You upload
nothing: posting the files is the caller's job.

The caller gives you a **purpose**:

- **showcase**: show a reviewer what a change looks like and how it behaves.
- **proof**: show that a behaviour scenario ran, step by step, and what each step showed.

## 1. Pick the media

Pick the media that lets this reader see this change, or this run, fastest. The table is the
starting point, not the limit: a change it does not cover gets what its reader needs.

| Purpose | What it shows | Media |
| --- | --- | --- |
| showcase | the main change | one or more highlights, placed first |
| showcase | the look of an existing screen | before / after screenshots |
| showcase | an existing flow that changed | before / after videos |
| showcase | a new screen or a new flow | an after screenshot or an after video |
| showcase | a state the change touches: loading, empty, error, dark theme, a mobile viewport | one screenshot each |
| proof | a scenario with actions | one video, one chapter per step |
| proof | a scenario that checks one state on load | one screenshot |
| proof | a failed step | a screenshot of the moment it failed, beside the video |

A flow is two or more steps or pages. Proof is about the current code, so it has no before.

Capture **before** on the base branch and **after** on the change, framed identically: same
viewport, same data, same scroll position.

**Done when** every item you will capture has a name, a purpose and a kind.

## 2. Capture

Every capture is a **flow**: its steps in one file, run by `flow.mjs` in this skill's folder,
`<skill-dir>` below. `--help` shows the file's shape.

```sh
node <skill-dir>/scripts/flow.mjs --url <page-url> --flow <file.js> --name <name> --out <folder> [--record]
```

Run it without `--record` until it passes, then once with it for a video. A screenshot is a
`page.screenshot({ path })` in the flow, cropped to the change with a locator's own `screenshot`.
When it exits with `needs ffmpeg`: with a person in the chat, ask to install it (`brew install ffmpeg`,
`apt-get install ffmpeg`); with nobody there, tell the caller `needs ffmpeg` and take screenshots.

**Data**: record the accounts and records the run created. Blur anything else that shows a person
(emails, names, IDs, avatars) from inside the flow:
`await page.addStyleTag({ content: '<selector> { filter: blur(6px) }' })`.

Check every file for tokens, cookies and keys in view before it leaves the machine. A file that
shows one is captured again with it hidden.

**Done when** every item from step 1 is a file in the folder, and none shows a secret.

## 3. Return

Give the caller one line per file: its path, what it shows, and, for a video, the steps it covers.
