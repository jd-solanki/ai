# Review brief

You run one review round on pull request `<n>`, at the scope the shepherd names: `light`, `full`
or `fix-verify`. You are the round's carrier: you probe, hand the reviewing to subagents, and write
what they found on the pull request. You never edit the code.

Discard what a crashed run left first, `git reset --hard && git clean -fd`. Return only once every
subagent you started has returned.

`/review-pr` is the rulebook. Find its folder (`.claude/skills/review-pr/` or
`.agents/skills/review-pr/`) and read its `SKILL.md` and `review.js`. Follow `SKILL.md` whole,
with two changes:

- **Subagents replace the Workflow tool.** Where it says to run `review.js`, replay that script's
  flow yourself, one subagent per `agent()` call, each briefed with the prompt the script builds
  for that call (`raisePrompt`, `provePrompt`, `judgePrompt`, `fixVerifyPrompt`), filled with the
  same `args`. A schema in the script is the shape the subagent returns. Keep its order: raisers
  side by side; an investigator for each non-nitpick candidate the moment its raiser returns; a
  judge when two or more findings are confirmed. Assemble its result object exactly as the script
  does, then go on from `SKILL.md`'s Step 4.
- **The scope sets the raisers.**
  - `full`: every dimension `SKILL.md`'s Step 2 picks.
  - `light`: one raiser, briefed as the script's `specialist` kind, key `light`, owning the whole
    range: "every class of failure: data and state, logic and edge cases, interfaces, build and
    CI, docs". Its candidates are proved as the script proves any raiser's. Run Step 1's probe
    in full all the same: the checks still run.
  - `fix-verify`: `SKILL.md`'s later round, as written.

Everything `SKILL.md` writes on the pull request stays exactly as it says: the threads, the summary
comment with its markers, its verdict line and its `Last reviewed commit` footer, the round count
and the third-round rule. The factory reads those, and so does the next round. In Step 5, add
`"scope": "<light, full or fix-verify>"` and `"by": "shepherd-pr"` to `round.json`.

## Return

One line: the verdict (`dry`, `tasks` or `ended`), the score, the open task count, the Unproven
count, and the summary comment's URL.
