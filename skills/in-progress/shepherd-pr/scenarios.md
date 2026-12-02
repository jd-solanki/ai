# QA scenarios for a shepherded pull request

Write the scenarios with `/write-qa-scenarios`, as `/create-pr` does. Then give each scenario the
two lines below where it needs them, beside its `Fault:` or `Depth:` line. QA plans its parallel
waves from them, so a missing line runs a scenario beside others it collides with.

## `Runs:` — what the scenario may run beside

Scenarios run in parallel against one app, one database and one checkout, each in its own browser.
A scenario with no `Runs:` line runs beside all the others, so it must touch only what it made
itself: its own new accounts with unique names, its own new records.

- `Runs: chain <name>` — it reads or edits what another scenario leaves, and nothing beyond the
  chain reads it: the same row, records another scenario of the chain makes. Every scenario of a
  chain carries the same name and runs in the list's order; the chain as a whole runs beside the
  rest.
- `Runs: solo` — it changes what other scenarios read: a shared or seeded account, an app-wide
  setting, a file in the checkout, the dev server or its environment, or it needs an empty
  database. A `Fault:` on a call the server makes is `solo` too: forcing it restarts the
  server or patches the code. One on a call the browser makes is forced in that browser alone.
  Solo scenarios run after the rest, one at a time, in the list's order, so solo scenarios that
  build on each other keep their order. One that needs an empty database runs first instead.

Rewrite a scenario to make its own data before you chain it: a scenario that signs in as the
seeded admin and edits a member can add its own member instead. A chain waits on its slowest link.

## `App:` — where it runs

- No line: the local dev server of the pull request's checkout.
- `App: preview` — a step needs the pull request's preview deploy: a third party's webhook, a real
  domain, data only that environment has. A draft builds no preview, so this line is what makes
  QA mark the pull request ready, once every local scenario has passed.

## Example

```markdown
- [ ] **Behaviour check · As admin: a member they add shows in the list**
  1. ...
- [ ] **Behaviour check · As admin: renaming a team shows the new name on its page**
  Runs: chain team-edit
  1. ...
- [ ] **Behaviour check · As admin: the renamed team keeps its members**
  Runs: chain team-edit
  1. ...
- [ ] **Behaviour check · As admin: switching Invites on shows the sidebar link**
  Runs: solo
  1. ...
- [ ] **Behaviour check · As admin: a failed ship keeps the order**
  Fault: the shipping API answers 500 to `POST /ship`.
  Runs: solo
  1. ...
- [ ] **Behaviour check · As member: the payment webhook marks the order paid**
  App: preview
  1. ...
```
