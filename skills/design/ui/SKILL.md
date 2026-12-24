---
name: ui
description: How an app screen looks and holds up, built with the project's component library — visual hierarchy, colour, motion, how data renders, and a render check on every device and data state through /run-qa. Use when building or changing a page or component, choosing components from Nuxt UI or shadcn/ui, or reviewing how a screen looks.
metadata:
  credits:
    - skill: ui-craft
      author: Edu Calvo
      url: "https://github.com/educlopez/ui-craft"
    - skill: impeccable
      author: Paul Bakaus
      url: "https://github.com/pbakaus/impeccable"
    - skill: break-ui
      author: Emil Kowalski
      url: "https://github.com/emilkowalski/skills"
  requires:
    - skill: run-qa
    - skill: ux
---

# UI

The project's component library and its theme own the look: type, colour values,
spacing scale, radius, shadow, dark mode and component styling. This skill uses that look
as it is, and makes the screen read and hold: what stands out, where colour goes, how
data renders, and whether the screen survives every device and data state.

What the screen does, and in what order, is `/ux`'s. When `/ux` has run, its brief's
focal element and primary action are given.

## Component library

Load the row of [Component libraries](#component-libraries) that matches the project.
When building, query the library's docs with the `ctx7` CLI before writing a component:
which of its similar components fits, then that component's API. An audit skips it. With
no matching row, say so in your reply and take components from those docs alone.

**Override.** Where the docs show a toast for action feedback, `/ux`'s in-place rule wins:
feedback for the user's own action goes on or beside the control. A toast carries only
what happens away from the user's focus, or an Undo.

## Steps

### 1. Arrange

Build with the library's components, variants and theme tokens, and apply every
principle below. Load `references/motion.md` before adding or changing an animation or
transition.

Done when every principle that applies holds.

### 2. Render check

Run `/run-qa render quick <page-url>`. Fix each finding at its root, then run it again on the
device and data state pairs the fix touched.

Then try at phone width what its screenshots miss:

- focus each field and treat the bottom half of the screen as covered by the keyboard: the field
  and the Save button can still be reached;
- scroll to the end: the last item clears every fixed bar.

Done when the render check and both phone tries pass, or each finding left is reported to the user
as a decision with its options.

### 3. Full render check

Only for a prototype's final variant, a UI audit, or when the user asks: run
`/run-qa render full <page-url>`, and fix each finding as in step 2.

Done when the full render check passes, or each finding left is reported as a decision.

## Principles

- **The library's look.** Use its components, variants and semantic colour tokens as
  they are. Classes you add place things (flex, grid, gap, width); they never set a
  colour, font size, radius or shadow of their own.
- **Squint test.** The focal element dominates: squint, and one thing stands out. When
  something must stand out, quiet its competitors rather than making it louder.
- **Grey first.** Build in the theme's neutrals, and add colour only where `/ux` says
  something must stand out: a status that needs attention, a destructive action, the
  primary action. A colour on every state is noise, and colour is never the only
  signal.
- **Spacing before structure.** Group with spacing first. Add a card, border or divider
  only where spacing does not read as a group.
- **Like looks like.** Things that behave alike look alike, and things that behave
  differently look different. A button that does the same thing looks the same
  everywhere.
- **Structure carries meaning.** Numbering, dividers, labels and outlines say something
  about the content, or they go.
- **Touch first, hover extra.** Actions are visible by default; hide one until hover only
  under `@media (hover: hover)`. Tailwind 4 applies `hover:` and `group-hover:` only there,
  so `opacity-0 group-hover:opacity-100` never shows on a phone. A clickable card or row
  with a `hover:` style gets an `active:` one.
- **Clear of the edges.** Anything fixed to a screen edge adds `env(safe-area-inset-*)` to
  its padding, for the notch and the home bar; then set `viewport-fit=cover` in the
  viewport meta tag. Full-height surfaces use `dvh`, and a first screen that must fit uses
  `svh`, because `100vh` runs under the browser's toolbars.
- **Data renders whole.** Per field:
  - wrap names and titles the user needs to identify something;
  - end-truncate secondary metadata, with a way to see the full value;
  - middle-truncate file names, emails, paths and hashes, whose ends tell them apart;
  - clamp card previews;
  - show numbers, amounts and dates in full, always.

When a break has more than one right fix, report it to the user as a decision instead of
picking one.

## Component libraries

| Reference | Load when |
| --- | --- |
| `component-libraries/nuxt-ui.md` | `@nuxt/ui` is in `package.json` |
| `component-libraries/shadcn.md` | `components.json` is at the project root |
