---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
metadata:
  credits:
    skill: implement
    author: Matt Pocock
    url: "https://github.com/mattpocock/skills/blob/main/skills/engineering/implement/SKILL.md"
    ref: 6634aff3416b6cd9cc6ac825ab68349096ff35eb
  requires:
    - skill: code-review
    - skill: tdd
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it (and its spec, if any) from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Load the `/tdd` skill where possible, at pre-agreed seams.

Run typechecking regularly and single test files regularly.

Run the full test suite once, at the end. Read the pre-commit hook and the config it calls to see who runs it:

- **The hook runs every test**: the commit is the full run.
- **The hook runs some tests, such as only the affected ones, or none**: run the full suite yourself, then commit.

Once done, commit your work to the current branch.

Then load the `/code-review` skill to review all commits made in this session. Commit any fixes on top.
