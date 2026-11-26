# Skill variants and hierarchy, and how wording picks a skill (2026-11-19)

**Summary**

1. The model picks a skill from its name and description alone; neither Claude Code nor Cursor matches keywords on its side.
2. Claude Code has no parent/child skill. What exists: arguments, reference files, plugin and directory prefixes, and one skill telling the model to call the Skill tool for another.
3. `disable-model-invocation: true` takes the description out of context and blocks every model call, including one made from inside another skill and subagent preloading.
4. Every model-invocable skill costs a listing entry on every turn, plugin or not. The listing has a budget, and once it overflows the least-used skills lose their descriptions first.
5. The sources compose skills in three ways: a thin skill that calls the Skill tool (mattpocock), one skill that branches on an argument or reference file (ponytail, prototype), and an orchestrator that hands children to subagents (Cursor's thermos).

Sources were read on 2026-11-19. Docs pages carry no commit, so they are cited by URL. Repos were shallow-cloned at these commits:

| Repo                     | Commit                                                                      |
| ------------------------ | --------------------------------------------------------------------------- |
| DietrichGebert/ponytail  | `96608e078b2d5ea607c5c3b8b5a54d1c1fba6846`                                  |
| mattpocock/skills        | `5863806dd4e15c63174bee4e7515a4256792ecfa`                                  |
| cursor/plugins           | `e58dd043600587dbaf58ba315e7f2b38373eeb43`                                  |
| agentskills/agentskills  | `83021e2be457a9b6679148719c1f6074f0ad975e`                                  |
| anthropics/skills        | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba`                                  |
| this repo (working tree) | `372cfb1`, with uncommitted edits to `run-qa-scenarios` and `capture-media` |

## 1. Claude Code docs

`code.claude.com/docs/en/slash-commands.md` returns the same page as `skills.md`. Custom commands have been merged into skills ([skills][cc-skills]).

### Frontmatter

All of these come from the frontmatter table ([cc-fm]):

- `name`: the command name. It defaults to the directory name.
- `description`: "Claude uses this to decide when to apply the skill." If it is missing, Claude Code uses the first line of the body.
- `when_to_use`: appended to `description` in the listing. The two together are cut at 1,536 characters.
- `argument-hint`: shown in autocomplete, e.g. `[issue-number]`.
- `arguments`: names for positional arguments, used as `$name`.
- `disable-model-invocation`: Claude cannot load the skill on its own. It also cannot be preloaded into subagents, and a scheduled task cannot run it.
- `user-invocable: false`: hidden from the `/` menu. Only Claude can invoke the skill.
- `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context: fork`, `agent`, `background`, `hooks`, `paths`, `shell`, `metadata`, `license`, `compatibility`.
- `paths`: Claude loads the skill on its own only while it works on files that match the globs.

Outside Claude Code (claude.ai uploads, the Skills API) only six fields are allowed: `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`. Any other key is a hard error ([cc-outside]).

### Arguments

- `$ARGUMENTS` is the whole argument string. `$ARGUMENTS[N]` and `$N` are positional, and `$name` comes from `arguments` ([cc-subs]).
- If no placeholder takes the arguments, Claude Code appends `ARGUMENTS: <value>` to the end of the body ([cc-args]).
- "Both you and Claude can pass arguments when invoking a skill" ([cc-args]). So the model can pick a variant by argument when it calls the Skill tool.
- A user can stack up to six skills at the start of one terminal message, e.g. `/write-tests /fix-issue 123`. Through `-p` or the SDK only the first skill loads ([cc-stack]).

### How the model chooses

- By default, "Description in context, full skill loads when invoked" ([cc-who]).
- With `disable-model-invocation: true`: "Description not in context". If Claude tries to call the skill and the user's message does not contain `/name` as a separate word, "Claude Code blocks the call" ([cc-who]).
- `/name` after plain text does not run the skill. It gives Claude permission to run it for that message ([cc-where]).
- `user-invocable: false` keeps the description in context and lets only Claude invoke the skill ([cc-who]).
- If a skill does not trigger: put the words users say in the description, or rephrase the request. If it triggers too often: make the description more specific, or set `disable-model-invocation` ([cc-trouble]).
- Platform guidance: write the description in the third person, because it is injected into the system prompt. Include both what the skill does and when to use it, because "Claude uses it to choose the right Skill from potentially 100+" ([plat-bp]).

### Context cost

- The listing holds every skill name. Descriptions share a budget of 1% of the context window. On overflow, "Claude Code drops descriptions starting with the skills you invoke least" ([cc-budget]).
- `skillOverrides` in settings can set a skill to `on`, `name-only`, `user-invocable-only` or `off`. It does not apply to plugin skills ([cc-overrides]).
- `/skill-doctor` shows what each skill costs per turn and which skills were never invoked ([cc-unused]).
- The platform docs put metadata at about 100 tokens per skill, always loaded. The body loads on trigger, and resources load on demand ([plat-overview]).
- An invoked skill stays in the conversation. After compaction, each re-attached skill keeps its first 5,000 tokens, within a 25,000-token total ([cc-lifecycle]).

### Nesting and namespacing

- Skill locations are `.../skills/<skill-name>/SKILL.md` ([cc-where-load]). The docs describe no category folder between `skills/` and the skill folder for Claude Code. Whether Claude Code scans deeper: **unverified**.
- In a monorepo, a nested `apps/web/.claude/skills/deploy/` that clashes with a root `deploy` becomes `/apps/web:deploy`. Claude sees both, "with an instruction to invoke the one whose directory holds the files it's working on" ([cc-monorepo]).
- In `.claude/commands/`, a subfolder becomes a prefix: `frontend/component.md` turns into `/frontend:component` ([cc-name]).
- Plugin skills are named `/plugin-name:skill-name`. The bare `/skill-name` also works unless another command uses it ([cc-name]).
- When a plugin skill and a non-plugin skill share a name, both load, "because plugin skills are namespaced" ([cc-resolve]).
- Permission rules can gate skills by name or by prefix, e.g. `Skill(review-pr *)` ([cc-restrict]).

### Plugins

- A plugin is a directory with a `.claude-plugin/plugin.json`. It can hold skills, agents, hooks, a hooks module, MCP servers, LSP servers, monitors and more ([plugins], [components]).
- "For each skill, agent, and command that Claude can invoke on its own, the name and description are in Claude's context on every turn", even in sessions that use nothing from the plugin ([plugins]).
- Plugin skills live in `skills/<dir>/SKILL.md`. The manifest key `skills` adds extra directories. Commands in `commands/db/migrate.md` become `/my-plugin:db:migrate` ([components]).
- Plugin agents can sit in subfolders, and `agents/review/security.md` becomes `my-plugin:review:security`. This is the only recursive, hierarchical name in a plugin's docs. Skills get no such nesting ([components]).
- `${CLAUDE_PLUGIN_ROOT}` lets every skill in a plugin read files shared across the plugin ([cc-subs]).

### Skills and subagents

- With `context: fork`, a skill runs as a subagent task. It does not see the conversation history ([cc-fork]).
- A subagent's `skills` field preloads the full text of up to 32 skills. A subagent can still call other skills through the Skill tool. "You can't preload skills that set `disable-model-invocation: true`" ([subagents]).

### Skill calling skill

The Claude Code docs do not describe one skill invoking another in so many words. It follows from two documented rules: while a skill runs, Claude keeps the Skill tool, and the tool blocks any `disable-model-invocation` skill unless the user typed its name ([cc-who], [cc-restrict]). mattpocock's repo states the consequence outright (section 3).

## 2. DietrichGebert/ponytail

**Levels are one skill reading an argument, backed by hooks.**

- `skills/ponytail/SKILL.md` declares `argument-hint: "[lite|full|ultra|off]"`. Its description ends with "Levels: lite, full (default), ultra." The body holds one Levels table ([pt-skill]).
- A `UserPromptSubmit` hook reads the user's prompt. On `/ponytail <level>` or `/ponytail:ponytail <level>` it writes the level to a flag file ([pt-tracker], [pt-hooks]).
- A `SessionStart` hook re-injects the skill body, filtered to the active level. It drops table rows and examples whose label names another level ([pt-instr]).
- So the level outlives the turn because of the hook, not the skill. A model-initiated Skill call with an argument would not reach the prompt hook. This is inferred from the hook reading `data.prompt`.

**Siblings are separate skills joined only by name.**

- The siblings are `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain` and `ponytail-help`. Each is its own folder under `skills/`, with its own model-facing description ([pt-review], [pt-audit]).
- `ponytail-review` is scoped to "a change", and its triggers are "review this", "review my PR". `ponytail-audit` is scoped to "a whole repo", and its triggers are "audit this codebase", "find bloat".
- Neither sibling reads a shared file. Their rubrics are near-duplicate prose that differs line by line (compare [pt-review] with [pt-audit]).
- The only cross-copy check covers `AGENTS.md` and its per-host rule copies, not the skills ([pt-copies], [pt-contrib]).
- The shared prefix once caused a bug. The hook matched `/ponytail-review` as a `/ponytail` level and latched a "review" mode for the session (#736). The fix compares the exact command `/ponytail` ([pt-tracker]).
- `ponytail-help` is a hand-written card that lists levels and sibling skills ([pt-help]).
- Packaging: one Claude Code plugin named `ponytail` ([pt-plugin]). Siblings are therefore also reachable as `/ponytail:ponytail-review`. The help card names `$ponytail:ponytail-review` for Codex ([pt-help]).

## 3. mattpocock/skills

**The invocation rule.** `.agents/invocation.md` ([mp-inv]) splits skills by who can reach them:

- User-invoked: `disable-model-invocation: true`, plus `policy.allow_implicit_invocation: false` for Codex. Its description is a human-facing one-liner with no trigger list.
- Model-invoked: the default. Its description keeps "rich trigger phrasing".
- The test for model-invoked is "could the model usefully reach for this autonomously?"
- Invariant: "A user-invoked skill may invoke model-invoked skills, but it can never reach another user-invoked skill."
- If a step needs a user-invoked skill, the text says "tell the user to run `/setup-matt-pocock-skills`". It never makes a Skill tool call.

**How one skill calls another** ([mp-inv]):

- The operative wording is "Call the Skill tool with "grilling"". It is not a bare `/name` and not a `../other-skill/FILE.md` link, because naming the tool "gets a higher hit rate".
- One skill per call: "Call the Skill tool twice, for "grilling" and "domain-modeling"".
- Shared reference docs "live inside the skill that owns them". Other skills reach them by invoking that skill.

**Thin wrappers.**

- `grill-with-docs` is user-invoked, and its whole body is one line: "Call the Skill tool twice, for "grilling" and "domain-modeling"" ([mp-gwd]).
- `grill-me` is the same with only "grilling" ([mp-gm]).
- `grilling` itself is model-invoked, with triggers ("uses any 'grill' trigger phrases") ([mp-grilling]).
- So the human-facing variants are user-invoked wrappers, and the shared core is one model-invoked skill.

**Other skills call shared vocabulary skills.**

- `improve-codebase-architecture` calls `codebase-design`.
- `implement` calls `tdd`.
- `retro` calls `writing-for-agents`.
- `wayfinder` calls `grilling` and `domain-modeling`.
- Sources: [mp-ica], [mp-impl], [mp-retro], [mp-way].

**Variants as branches inside one skill.**

- `prototype` is model-invoked. Its body picks a branch file from the question: `LOGIC.md` for "Does this logic feel right?", `UI.md` for "What should this look like?" ([mp-proto]).
- It warns: "The two branches produce very different artifacts, so getting this wrong wastes the whole prototype."
- If the user is not reachable, it picks by the surrounding code and states the assumption.

**A router.**

- `ask-matt` is user-invoked: "A router over the skills in this repo" ([mp-ask]).
- It names skills as plain `/name` labels for a human to pick from. It invokes nothing ([mp-inv]).
- Repo rule: re-sync `ask-matt` whenever a user-reachable skill changes, because a stale map "is a router that lies" ([mp-claude]).

**Setup skill.**

- `setup-matt-pocock-skills` is user-invoked ([mp-setup]).
- Skills that cannot work without its config carry an explicit pointer to it. Skills that only get sharper with it mention the docs vaguely, to stay "token-light" ([mp-adr1]).

**Folders and namespace.**

- Skills sit in bucket folders: `skills/engineering/<name>/`. The plugin manifest lists each promoted skill path one by one ([mp-plugin], [mp-adr2]).
- The local dev script flattens buckets by symlinking every `SKILL.md` folder into `~/.claude/skills/` ([mp-link]).
- They will not rename skills to dodge harness built-ins. Namespaced invocation (`/mattpocock-skills:code-review`) is their answer ([mp-collide]).
- They also add no guards against subagents re-invoking skills: "The harness should be responsible" ([mp-recurse]).

## 4. cursor/plugins (and Cursor docs)

**Plugin shape.**

- Each plugin is a root folder with `.cursor-plugin/plugin.json`. A root `marketplace.json` lists them ([cu-readme]).
- Manifest keys include `skills`, `rules`, `agents`, `commands`, `hooks` and `mcpServers`. Each takes a path, a glob or an array ([cu-schema]).
- Setting a key replaces the default folder scan ([cursor-plugins-ref]).
- Plugin MCP servers get a `plugin-<plugin>-<server>` prefix ([cursor-plugins-ref]). The docs name no prefix for plugin skills. Whether Cursor namespaces skills from different plugins: **unverified**.

**Skill semantics in Cursor** ([cursor-skills]):

- "The agent is presented with available skills and decides when they are relevant."
- `disable-model-invocation: true` means the skill "is only included when explicitly invoked via `/skill-name`".
- `name` must match the folder.
- Unlike Claude Code, Cursor walks the skills root recursively. "The category folder is purely organizational", and identity comes from the folder that holds `SKILL.md`.
- A nested `.cursor/skills/` in a subfolder is auto-scoped to files under it.
- A skill can also run as a Custom Mode that stays on for the session.

**Rules** have three modes: Always, Agent Decides and Manual. Skills appear under Agent Decides ([cursor-plugins]).

**An orchestrator with children: `thermos`.**

- `thermos`, `thermo-nuclear-review` and `thermo-nuclear-code-quality-review` are all `disable-model-invocation: true` ([cu-thermos]).
- `thermos` does not call the child skills. It launches two subagents from `agents/` in parallel, each with `subagent_type`, then merges their findings ([cu-thermos]).
- Each agent file says "Load the `thermo-nuclear-review` skill… and follow its SKILL.md exactly". Each adds a fallback: "If that skill is not available…" ([cu-thermo-agent]).
- In Claude Code, that load would be blocked for a `disable-model-invocation` skill (section 1). Whether Cursor allows it: **unverified**.

**A mode skill with playbooks: `pstack`.**

- `poteto-mode` is user-invoked. It matches the task to a playbook and opens `playbooks/<title>.md`. There are 22 of them, e.g. `bug-fix.md`, `feature.md` ([cu-poteto]).
- `dyl-stack` is a second plugin "layered on pstack". Its `/dyl-mode` routes through pstack's playbooks ([cu-dyl]).

**Close to our case: `cursor-team-kit`.**

- It ships `control-ui` ("local UI verification, screenshots, accessibility snapshots…"), `verify-this` (VERIFIED / NOT VERIFIED / INCONCLUSIVE on a claim) and `run-smoke-tests` ([cu-teamkit]).
- All three are model-invocable, and each description leads with a different verb and object.

## 5. Agent Skills spec and anthropics/skills

**The spec.**

- `anthropics/skills/spec/agent-skills-spec.md` now only points to agentskills.io ([an-spec]).
- `name` is 1 to 64 lowercase characters and hyphens, and "must match the parent directory name". `description` is 1 to 1,024 characters ([as-spec]).
- Progressive disclosure: metadata (about 100 tokens) for all skills at startup, the body on activation, resources as needed ([as-spec]).
- "Keep file references one level deep from `SKILL.md`" ([as-spec]). The platform docs give the reason: Claude may only `head` a file reached through another reference ([plat-bp]).
- The spec defines no hierarchy, variant or parent field.

**Client guide** ([as-client]):

- Discovery means subdirectories holding a `SKILL.md`, with a suggested depth bound of 4 to 6 levels.
- On a same-scope name collision, first-found or last-found is fine, with a warning.
- Hide skills that opted out of model activation, rather than listing them and blocking them at activation.
- Most clients "rely on the model's own judgment as the activation mechanism, rather than implementing harness-side trigger matching".

**Writing descriptions** ([as-desc]):

- "The description carries the entire burden of triggering."
- Use imperative phrasing ("Use this skill when…"). Focus on user intent. Be "pushy". Keep it concise.
- Test with near-miss negatives: "queries that share keywords or concepts with your skill but actually need something different".
- Simple one-step requests may not trigger any skill.
- This differs from the platform docs' "always write in third person" ([plat-bp]).

**Scoping** ([as-bp]):

- "Skills scoped too narrowly force multiple skills to load for a single task, risking overhead and conflicting instructions. Skills scoped too broadly become hard to activate precisely."

**anthropics/skills.**

- `skill-creator` says Claude tends to "undertrigger" skills and recommends "pushy" descriptions. It has a description optimiser that scores trigger rate on held-out queries ([an-creator]).
- Its marketplace groups one repo's skills into several plugins by listing skill paths, e.g. `document-skills` and `example-skills`, without moving folders ([an-market]).
- `pdf` keeps variants as reference files: "If you need to fill out a PDF form, read FORMS.md" ([an-pdf]).

## Patterns for our checks

### Today

- `/run-qa-scenarios` is model-invocable. Its description says "Run QA on a change… Use when asked to QA, test by hand, try or verify a change" ([our-rqs]).
- `/ui` is model-invocable. Its description says "QA across devices and data states… reviewing or QA-ing how a screen looks" ([our-ui]).
- `/review-pr` is `disable-model-invocation: true`. Its Rendered surface is a dimension prompt inside it, not a skill ([our-rpr]).
- `/verify-pr` is user-invoked and calls `/run-qa-scenarios` ([our-vpr]).
- So two always-listed descriptions both use the trigger word "QA". The third check is not in the listing at all.

Each pattern below gives its evidence for (a) which skill the model auto-invokes, (b) context cost, and (c) whether one skill can invoke another.

### P1. Distinct words in separate skills (baseline)

Keep three skills. Give each description a different lead verb and object, and drop the shared trigger word from all but one.

- (a) Matching is only on the description ([cc-who], [as-client]). Near-miss negatives are the documented test for overlap ([as-desc]). cursor-team-kit's `control-ui` / `verify-this` / `run-smoke-tests` do this ([cu-teamkit]).
- (b) Each model-invocable skill keeps one entry on every turn ([plugins], [cc-budget]).
- (c) Unchanged. Model-invocable skills stay callable from others.
- Trade-off: no structure to keep in sync. It relies on wording holding up, and there is no way to see why a pick went wrong short of evals (`claude plugin eval`, `skill-creator`; [cc-trouble], [an-creator]).

### P2. One skill, variants by argument or branch file

For example, one check skill takes `behaviour | render | surface`, with each variant in a reference file. This is like ponytail levels ([pt-skill]) and prototype's `LOGIC.md` / `UI.md` ([mp-proto]).

- (a) One description must cover all variants. The model picks the skill, then the body picks the branch from `$ARGUMENTS` or the question. prototype warns that a wrong branch wastes the run ([mp-proto]).
- (b) One listing entry instead of three. Branch files cost nothing until they are read ([plat-overview]).
- (c) Callers can pass the argument ("Both you and Claude can pass arguments"; [cc-args]). `disable-model-invocation` is all-or-nothing per skill, so the variants cannot differ in who may invoke them ([cc-fm]).
- Trade-off: ponytail needed hooks to make a level persist, and the prompt hook only sees what the user typed ([pt-tracker]). The skill name gains a branch step. The repo's `/ui` and `/review-pr` already own other jobs, so merging their checks would move text out of them.

### P3. Parent router with children

A router skill names or calls child skills: ask-matt ([mp-ask]), thermos ([cu-thermos]), poteto-mode playbooks ([cu-poteto]).

- (a) Model-invocable children still compete with the router in the listing. `user-invocable: false` hides a child from the `/` menu only. Its description stays in context ([cc-who]).
- (b) No frontmatter gives "hidden from the listing but callable by a skill". `disable-model-invocation` does both: it hides the skill and blocks the call ([cc-who], [cc-restrict]). The other route is per-user `skillOverrides: name-only`, which does not reach plugin skills ([cc-overrides]). Or children can be plain reference files rather than skills (P2).
- (c) The router can call model-invocable children with "Call the Skill tool with …" ([mp-inv]). It cannot call `disable-model-invocation` children. Neither can a subagent preload one ([subagents]). thermos routes around this with subagents but still asks them to load the skill, with a fallback ([cu-thermo-agent]).
- Trade-off: the router is one more entry, and one more map to keep true ([mp-claude]). A user-invoked router (ask-matt) never auto-fires, so it does not help the model pick.

### P4. Plugin namespace

Ship the checks as one plugin, e.g. `/<plugin>:qa`, `/<plugin>:render`.

- (a) The prefix changes the command name. The docs say nothing about it changing how the model matches, and the bare `/name` still works ([cc-name]). Effect on model choice: **unverified**.
- (b) No saving. Every model-invocable skill in an enabled plugin is listed every turn ([plugins]). `skillOverrides` cannot trim plugin skills ([cc-overrides]).
- (c) The Skill tool reaches plugin skills by `plugin:skill`. That form appears in the Skill tool's own description in this session. The docs only say plugin skills "can also run as a command", so the calling form is **unverified** in the docs. Cursor documents no skill prefix (**unverified**; [cursor-plugins-ref]).
- Trade-off: this repo ships skills through the skills CLI. A plugin is a second way to distribute them, and it forks the names (`/plugin:x` vs `/x`). mattpocock uses the namespace only to escape name clashes ([mp-collide], [mp-adr2]).

### P5. Shared reference skill

The three checks share one vocabulary skill: what counts as a QA scenario, a render check, a rendered surface. Each check calls it, like `codebase-design` and `grilling` in [mp-ica] and [mp-gwd].

- (a) The shared skill has its own description and can auto-fire. With `user-invocable: false` it is hidden from the `/` menu and still listed for the model ([cc-who]).
- (b) One more entry. Each check's body shrinks by whatever moves out.
- (c) Works only if the shared skill is model-invocable ([mp-inv], [cc-who]). Inside a plugin, `${CLAUDE_PLUGIN_ROOT}` can share files without a skill ([cc-subs]). ponytail shares nothing and keeps near-duplicate rubrics ([pt-review], [pt-audit]).
- Trade-off: it sharpens the words, but it does not by itself stop two checks from both matching "QA".

### P6. Sibling naming (`<family>-<job>`)

For example `check-behaviour`, `check-render`, `check-surface`, like `ponytail-*` ([pt-review]) and `thermo-nuclear-*` ([cu-thermos]).

- (a) Names are always in the listing, even when descriptions are dropped for budget ([cc-budget]). A shared stem tells the model they are related. The rest of the description must still separate them. ponytail's siblings differ by scope: "a change" vs "a whole repo" ([pt-review], [pt-audit]).
- (b) Same as P1: one entry each.
- (c) Unchanged. Each is an independent skill.
- Trade-off: a prefix is not a mechanism. ponytail's hook once read `/ponytail-review` as `/ponytail` (#736; [pt-tracker]). Renames touch every caller that names the skill.

### Other levers found

- `paths` loads a skill on its own only for matching files. That could scope a render check to `.vue`/`.css` ([cc-fm]). `/review-pr` already probes those paths ([our-rpr]).
- `when_to_use` adds trigger phrases inside the 1,536-character cap ([cc-fm]).
- `context: fork` runs a check as a subagent task with no conversation history ([cc-fork]).
- A user can stack skills at the terminal (`/review-pr /ui`). That is the one documented way to load a `disable-model-invocation` skill alongside another ([cc-stack]).

[cc-skills]: https://code.claude.com/docs/en/skills
[cc-fm]: https://code.claude.com/docs/en/skills#frontmatter-reference
[cc-outside]: https://code.claude.com/docs/en/skills#using-skill-frontmatter-outside-claude-code
[cc-subs]: https://code.claude.com/docs/en/skills#available-string-substitutions
[cc-args]: https://code.claude.com/docs/en/skills#pass-arguments-to-skills
[cc-stack]: https://code.claude.com/docs/en/skills#stack-several-skills-in-one-message
[cc-who]: https://code.claude.com/docs/en/skills#control-who-invokes-a-skill
[cc-where]: https://code.claude.com/docs/en/skills#where-you-write-the-skills-name
[cc-trouble]: https://code.claude.com/docs/en/skills#troubleshooting
[cc-budget]: https://code.claude.com/docs/en/skills#skill-descriptions-are-cut-short
[cc-overrides]: https://code.claude.com/docs/en/skills#override-skill-visibility-from-settings
[cc-unused]: https://code.claude.com/docs/en/skills#find-unused-skills
[cc-lifecycle]: https://code.claude.com/docs/en/skills#skill-content-lifecycle
[cc-where-load]: https://code.claude.com/docs/en/skills#choose-where-skills-load
[cc-monorepo]: https://code.claude.com/docs/en/skills#load-skills-in-monorepos-and-subdirectories
[cc-name]: https://code.claude.com/docs/en/skills#how-a-skill-gets-its-command-name
[cc-resolve]: https://code.claude.com/docs/en/skills#resolve-skills-that-share-a-name
[cc-restrict]: https://code.claude.com/docs/en/skills#restrict-claudes-skill-access
[cc-fork]: https://code.claude.com/docs/en/skills#run-skills-in-a-subagent
[subagents]: https://code.claude.com/docs/en/sub-agents#preload-skills-into-subagents
[plugins]: https://code.claude.com/docs/en/plugins
[components]: https://code.claude.com/docs/en/plugins/components
[plat-overview]: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview
[plat-bp]: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
[pt-skill]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/skills/ponytail/SKILL.md
[pt-review]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/skills/ponytail-review/SKILL.md
[pt-audit]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/skills/ponytail-audit/SKILL.md
[pt-help]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/skills/ponytail-help/SKILL.md
[pt-tracker]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/hooks/ponytail-mode-tracker.js
[pt-instr]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/hooks/ponytail-instructions.js
[pt-hooks]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/hooks/claude-codex-hooks.json
[pt-copies]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/scripts/check-rule-copies.js
[pt-contrib]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/.github/CONTRIBUTING.md
[pt-plugin]: https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/.claude-plugin/plugin.json
[mp-inv]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.agents/invocation.md
[mp-adr1]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.agents/adr/0001-explicit-setup-pointer-only-for-hard-dependencies.md
[mp-adr2]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.agents/adr/0002-ship-as-a-claude-code-plugin.md
[mp-gwd]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/grill-with-docs/SKILL.md
[mp-gm]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/productivity/grill-me/SKILL.md
[mp-grilling]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/productivity/grilling/SKILL.md
[mp-ica]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/improve-codebase-architecture/SKILL.md
[mp-impl]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/implement/SKILL.md
[mp-retro]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/retro/SKILL.md
[mp-way]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/wayfinder/SKILL.md
[mp-proto]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/prototype/SKILL.md
[mp-ask]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/ask-matt/SKILL.md
[mp-setup]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/engineering/setup-matt-pocock-skills/SKILL.md
[mp-claude]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/CLAUDE.md
[mp-plugin]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.claude-plugin/plugin.json
[mp-link]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/scripts/link-skills.sh
[mp-collide]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.out-of-scope/harness-name-collisions.md
[mp-recurse]: https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/.out-of-scope/subagent-recursion.md
[cu-readme]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/README.md
[cu-schema]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/schemas/plugin.schema.json
[cu-thermos]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/thermos/skills/thermos/SKILL.md
[cu-thermo-agent]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/thermos/agents/thermo-nuclear-review-subagent.md
[cu-poteto]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/pstack/skills/poteto-mode/SKILL.md
[cu-dyl]: https://github.com/cursor/plugins/blob/e58dd043600587dbaf58ba315e7f2b38373eeb43/dyl-stack/README.md
[cu-teamkit]: https://github.com/cursor/plugins/tree/e58dd043600587dbaf58ba315e7f2b38373eeb43/cursor-team-kit/skills
[cursor-skills]: https://cursor.com/docs/skills
[cursor-plugins]: https://cursor.com/docs/plugins
[cursor-plugins-ref]: https://cursor.com/docs/reference/plugins
[as-spec]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/specification.mdx
[as-client]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/client-implementation/adding-skills-support.mdx
[as-desc]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/skill-creation/optimizing-descriptions.mdx
[as-bp]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/skill-creation/best-practices.mdx
[an-spec]: https://github.com/anthropics/skills/blob/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/spec/agent-skills-spec.md
[an-creator]: https://github.com/anthropics/skills/blob/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/skill-creator/SKILL.md
[an-market]: https://github.com/anthropics/skills/blob/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/.claude-plugin/marketplace.json
[an-pdf]: https://github.com/anthropics/skills/blob/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/pdf/SKILL.md
[our-rqs]: ../../skills/in-progress/run-qa-scenarios/SKILL.md
[our-ui]: ../../skills/in-progress/ui/SKILL.md
[our-rpr]: ../../skills/in-progress/review-pr/SKILL.md
[our-vpr]: ../../skills/in-progress/verify-pr/SKILL.md
