---
name: ui-prototype
description: Prototype a page with Matt Pocock's /prototype, held to /ux and /ui, with a data menu, a full render check and your verification before capture. A plain "prototype this" runs /prototype alone; type /ui-prototype for this.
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
route. This skill runs it as written and adds four things: leading products and our own
parts shape every variant, `/ux` and `/ui` hold it, `/ux`'s data menu sits on the switcher,
and the capture waits for a full render check and the user's verification.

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

### 2. Find what exists

Invoke `/ux` and take its steps 1 and 2, because where a failure or an empty list shows is
structure too. Then look before you invent:

1. **Jakob's law**: people expect this screen to work as it does in the products they
   already use. Open three to five leading products that have it, live or in their help
   pages. Show the user one table: what most of them do, where they differ, and a link for
   each.
2. **Our own parts**: name the project's component or page that already does each part of
   the screen. Extend one that falls short before you write a new one.

**Done when** every part of the screen names the product it follows and our component, or says
why it has none.

### 3. Prototype

Invoke `/ui` and `/prototype`. Take `/prototype`'s UI branch, and run its steps up to and
including the hand-over. Make every variant from what step 2 found, and hold it to `/ux`'s
step 3 and `/ui`'s step 1. A round judges structure, so `/ux`'s step 4 and `/ui`'s render
checks wait for step 4: polish spent on a variant the user drops is waste. Add:

- `/ux`'s data menu (its `references/states.md`) on the switcher, beside the variant
  arrows. Mark the switcher `data-dev-tool`.
- Before each hand-over, **one scripted check** on every variant, the round's only one:
  - a `playwright-cli` script that walks what changed; keep it, and run it again next round;
  - `/run-qa`'s `scripts/render.mjs` with `?variant=<key>` in the URL,
    `--devices iphone-15,laptop --states typical`. Read only its `leads.json`, and fix each
    `wider than the device` and `under a fixed bar` lead, because a broken layout biases
    the user's pick. A structure that cannot fit a phone without a redesign goes into the
    hand-over as a note on that variant.

The user's mixes ("B's header with C's list") are the next round.

**Done when** the user names one variant as final.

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
