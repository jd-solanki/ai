---
name: ui-prototype
description: Prototype a page with Matt Pocock's /prototype, held to /ux and /ui. It draws ideas from leading products first, then builds your pick with a data menu, a full render check and your verification before capture. A plain "prototype this" runs /prototype alone; type /ui-prototype for this.
argument-hint: "[page or question]"
disable-model-invocation: true
metadata:
  credits:
    skill: prototype
    author: Matt Pocock
    url: "https://github.com/mattpocock/skills/blob/main/skills/engineering/prototype/SKILL.md"
  requires:
    - skill: run-qa
    - skill: ui
    - skill: ux
    - skill: prototype
      source: mattpocock/skills
---

# UI prototype

`/prototype` answers "what should this page be?" with throwaway variants on the real
route. This skill draws those variants and builds only the pick, because a wrong drawing
costs minutes. It adds three things to the build: `/ux` and `/ui` hold it, `/ux`'s data menu
sits on the switcher, and the capture waits for a full render check and the user's
verification.

## Steps

### 1. Check the parts

Each must be present before anything is built. A skill is present when it is in your
available skills.

| Part | Install |
| --- | --- |
| `/prototype` | `npx skills add mattpocock/skills --skill prototype` |
| `/ux`, `/ui`, `/run-qa` | `npx skills add jd-solanki/ai --skill ux --skill ui --skill run-qa` |
| The library skill `/ui` names | its `component-libraries/` file says how |
| `playwright-cli` | `npm install -g @playwright/cli` |

**Done when** every part is present, or you stopped and gave the user the install command
for each missing one.

### 2. Draw

Invoke `/ux` and take its steps 1 and 2, because where a failure or an empty list shows is
structure too. Then find what exists before you invent:

1. **Jakob's law**: people expect this screen to work as it does in the products they
   already use. Open three to five leading products that have it, live or in their help
   pages. Show the user one table: what most of them do, where they differ, and a link for
   each.
2. **Our own parts**: name the project's component or page that already does each part of
   the screen. Extend one that falls short before you write a new one.
3. **Three ideas**, structurally different, each made from 1 and 2 and naming the product
   it follows. Draw them side by side, with your recommendation, on a canvas the user can
   write on, such as tldraw when a skill for it is available, or else in one HTML file of
   grey boxes.

The user's mixes ("B's header with C's list") are the next drawing. A question with no
structure to choose, such as how a chat scrolls, takes 1 and 2 straight to step 3.

**Done when** every part of the screen names the product it follows and our component, or says
why it has none, and the user picked one drawing when there was a structure to choose.

### 3. Build the pick

Invoke `/ui` and `/prototype`. Take `/prototype`'s UI branch with the pick as its only
variant, and run its steps up to and including the hand-over, holding it to `/ux`'s step 3
and `/ui`'s step 1. Build a second variant only for what a running screen alone can
answer, such as motion or density. A round judges structure, so `/ux`'s step 4 and `/ui`'s
render checks wait for step 4: polish spent on a variant the user drops is waste. Add:

- `/ux`'s data menu (its `references/states.md`) on the switcher. Mark the switcher
  `data-dev-tool`.
- Before each hand-over, **one scripted check**, the round's only one:
  - a `playwright-cli` script that walks what changed; keep it, and run it again next round;
  - `/run-qa`'s `scripts/render.mjs` with `?variant=<key>` in the URL,
    `--devices iphone-15,laptop --states typical`. Read only its `leads.json`, and fix each
    `wider than the device` and `under a fixed bar` lead, because a broken layout biases
    the user's judgement. A structure that cannot fit a phone without a redesign goes into
    the hand-over as a note.

A correction to the structure goes back to the drawing. Any other is the next round here.

**Done when** the user calls the variant final.

### 4. Full render check

Once, on the final variant: walk `/ux`'s step 4, then run `/ui`'s full render check,
`/run-qa render full <page-url>`, and fix each finding.

**Done when** both criteria hold.

### 5. Verify

Report what the check found and fixed, then wait. Check each correction the user makes on
the device and data state pairs it touched.

**Done when** the user says the prototype is verified.

### 6. Capture and clean up

Run `/prototype`'s capture and clean-up step as written. Two additions:

- the verdict lists the table of products and the render-check fixes beside the question, the
  pick and why;
- the data menu and its fixtures leave the work branch with the switcher and the other
  variants.

**Done when** `/prototype`'s capture is done, and the real page carries no switcher,
data menu or fixtures.
