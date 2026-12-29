# The Mac's Claude sign-in inside an OrbStack machine

Researched and measured 2026-12-24 with Claude Code 2.1.358 and OrbStack 2.2.5; a snapshot, true as of that date.
Evidence: **(M)** measured here; **(F)** fetched and read; **(I)** inferred by the author. Numbers point to [Sources](#sources).
Every test but the one under [Settled with the real sign-in](#settled-with-the-real-sign-in) used made-up tokens and a fake Anthropic server.

```mermaid
flowchart LR
  K["Mac Keychain<br/>access token + renewal token"] -->|"share-login, every 0.5 s,<br/>only when it changed"| F["machine: ~/.claude/.credentials.json<br/>access token only"]
  C["Claude Code on the Mac,<br/>the only one that renews"] <--> K
  F --> R["Every run, new or running"]
```

## Summary

- **Feed the machine the short-lived half.** A small loop on the Mac copies the current account's access token from
  the Keychain into the machine whenever the entry changes. The renewal token stays on the Mac.
- A running session uses the new token on its next request, with no restart. (M) So a new sign-in or a `claude-use`
  switch reaches every run, new or running, in about half a second.
- 8 loops of `claude -p` ran through 10 renewals that killed the old token at once: 76 requests were refused and
  retried, and all 1,461 calls succeeded. (M)
- The owner signs in nowhere, and saves and shares nothing. One more terminal runs on the Mac.
- No supported switch keeps the Mac's sign-in in a file, and no first-party feature fits. [1][3][10] (F)

## 1. Ways to hand Claude Code a subscription sign-in

The first four are in order of precedence, highest first. [1] (F)

| Way                          | Subscription?                                  | Changes while a session runs?           | What it costs                                       |
| ---------------------------- | ---------------------------------------------- | --------------------------------------- | --------------------------------------------------- |
| `ANTHROPIC_AUTH_TOKEN`       | no, a gateway's token                          | no                                      | Remote Control, `/schedule`, connectors off [4] (F) |
| `apiKeyHelper`               | no                                             | yes: every 5 min, or on a 401 [3] (F)   | as above                                            |
| `CLAUDE_CODE_OAUTH_TOKEN`    | yes                                            | **no**: "for the whole session" [2] (F) | Remote Control, connectors (F, for `setup-token`)   |
| `.credentials.json`          | yes                                            | **yes, on the next request** (M)        | nothing seen, with the full scopes kept             |
| `ANTHROPIC_BASE_URL` + proxy | yes, with a sign-in in the session too [5] (F) | the proxy decides                       | Remote Control off [2] (F)                          |

- `apiKeyHelper` output is sent as an API key and a bearer token, without the OAuth `anthropic-beta` value (M). A
  subscription request without that value fails with a 401. [5] (F)
- The file works with **no renewal token in it**: Claude Code sends the access token, even past the file's own
  `expiresAt`, and never tries to renew. (M)
- A refused session rereads the file and retries for about 1.5 s. A new token 0.3, 0.8 or 1.5 s later saved the turn;
  one 3 s later did not. (M) To the factory that is a `StopFailure`, a crashed run.
- `CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR` and `CLAUDE_CODE_HOST_CREDS_FILE` are in the binary (M) but not in the docs.

## 2. The Keychain entry

- **Name.** `Claude Code-credentials`, plus `-` and the first 8 hex digits of the SHA-256 of the `CLAUDE_CONFIG_DIR`
  path. (M) The default account has two entries of that name here, and a lookup without `-a "$USER"` finds the stale one. (M)
- **Shape.** On Linux, `claudeAiOauth` with `accessToken`, `refreshToken`, `expiresAt`, `scopes`, `subscriptionType` and
  `rateLimitTier`. (M) MCP sign-ins and plugin secrets share the store [3][6] (F), so copy that one object only.
- **Life.** An access token lasts about 8 hours [4] (F); the entry in use here was unchanged after 4 h 45 min. (M) The
  whole sign-in ends too, on a date that use does not extend and `claude auth status --text` prints. [1] (F)
- **Who renews.** Any Claude Code process that runs in the token's last 5 minutes, or later: at 4 minutes left it
  renewed, at 6 it did not. (M) If none runs, nobody does.
- **Two sides cannot both renew.** "A refresh token works once, because the exchange replaces it." [2] (F) A refused one
  clears the saved sign-in (M), and the docs say not to copy a saved login to another machine. [6] (F) Users report
  that a renewal also kills the old _access_ token, minutes before its end. [9] (F)
- **Several sessions on one side** share a lock: four on one expired login made one renewal. (M)
- **No switch puts the sign-in in a file on the Mac.** The file is only the fallback for a Keychain that refuses a write,
  and the login moves back at the next write. [1][6] (F) Users report that the Keychain is read first when both exist, and
  that Mac Claude Code deletes the file a Linux container was using. [9] (F) So sharing the real folder fails.

## 3. What lets a script read the entry

- **The entry's access list.** Each entry trusts `/usr/bin/security` to decrypt, marked "don't-require-password", with
  the partition `apple-tool:`. (M) So a script that calls `security` gets no prompt. (I)
- **An unlocked keychain.** This one has no timeout (M), so it stays open from login to logout. (I)
- **The user's context.** A user's processes search the login keychain; the system's search only the System one. [7] (F)
  So a LaunchAgent can read it and a LaunchDaemon cannot. (I) Herdr's service already runs from launchd here. (M)

## 4. First-party features, and the terms

| Feature                              | Why not                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Desktop SSH sessions [10] (F) | The same idea: Desktop signs the remote in and renews while connected. But a person starts each session, and Desktop has its own sign-in |
| Self-hosted environments [10] (F)    | Team and Enterprise beta, for cloud sessions queued by claude.ai                                                                         |
| Dev containers [10] (F)              | Sign in once per container volume, or `setup-token`                                                                                      |
| Docker Sandboxes [10] (F)            | Its proxy adds an API key as `x-api-key`; a Claude OAuth sign-in is offered only for its cloud                                           |

OAuth is for "ordinary use of Claude Code", and an end user may sign in "to the unmodified Claude Code binary with their
own Claude subscription". But "developers may not collect, store, or intermediate Claude.ai credentials or session
tokens", in the rule on products that serve other users. [8] (F) One owner, one Mac and the unmodified program reads as
allowed, though no page names this case. A proxy that adds the token looks closer to what the rule forbids. (I)

## Options that obey the rules, ranked

|                             | 1. Feed the file                                | 2. Proxy on the Mac                                                                                            | 3. Token in a variable                                        |
| --------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Steps                       | loop: read, strip, write into the machine       | server on the Mac swaps in the token; a tunnel through `--isolate-network`; a placeholder login in the machine | the same loop, and `sessionCommand` reads the token at launch |
| The owner                   | keeps one terminal open                         | the same, for two programs                                                                                     | the same                                                      |
| Account switch, new run     | next request                                    | next request                                                                                                   | yes                                                           |
| Account switch, running run | next request, on the new account                | next request                                                                                                   | never                                                         |
| After the token's life      | nothing: the Mac renews, the loop copies        | nothing                                                                                                        | every run crossing a renewal dies                             |
| Risk                        | a run can read a token good for 8 hours at most | most code; the terms; Remote Control off                                                                       | runs of up to 10 hours                                        |

Ruled out: renewing in the machine (signs the Mac out), `apiKeyHelper` (no subscription), sharing the folder (section 2).

## Recommendation: option 1

`apps/software-factory/share-login`, run on the Mac.

- **`machine`:** drop `$keep/claude` and `CLAUDE_CONFIG_DIR=/keep/claude`, so the machine uses its own `~/.claude`. Write
  `{"hasCompletedOnboarding":true}` to `~/.claude.json`: without it the first session stops at the theme picker, signed in
  or not. (M) Trusting each clone stays a step. (M) `/keep/gh` is a separate sign-in this does not cover.
- **`sessionCommand`:** delete `t=$(cat … .oauth-token …); [ -n "$t" ] && export CLAUDE_CODE_OAUTH_TOKEN="$t";`. A file left
  there outranks the sign-in for a whole session. The account half finds no state file in the machine and does nothing.
- **Do not renew with `claude auth status`.** It waits 8 s, and lost the new login when the answer took 14 s. `claude -p
/usage` saved that one and lost a 40 s one. (M) A lost one means a sign-in on the Mac; the bug is open. [9] (F)
- **If the loop stops,** runs fail at the next renewal, within 8 hours. Start it with `hc`, as the server is.
- **One file, so one account at a time.** After a switch, a running session's history goes on under the new account, and
  the client allows it. (M) Each write replaces the file, so an MCP sign-in made in the machine is lost. (I)

## Settled with the real sign-in

2026-12-25, 01:23 to 01:31, with the owner's leave: `share-login` ran on the real Keychain entry, across one renewal. (M)

- The Keychain read gave no prompt, and the real server takes the access token alone.
- The Mac renewed at 01:25:20, five minutes before the end, and the machine had the new token in the same second.
- 97 small calls, one every 5 seconds: none failed, 72 of them on the new token. One session of 28 tool calls ran across the renewal.
- The Mac stayed signed in.

2026-12-29, 16:46: a `claude-use` on the Mac while a run worked in the machine. (M)

- The machine had the new account's token in the same minute. A new session there showed the new account's weekly use, not the old one's.
- The run went on: 28 calls of its subagents in the next five minutes, none failed. The new account's weekly use rose from 53% to 54%, and the old one's stayed at 28%.
- Claude Code keeps the account's name in `~/.claude.json`, apart from the token, so `share-login` copies `oauthAccount` too.

## Sources

1. [Authentication](https://code.claude.com/docs/en/authentication): precedence, credential management, end dates, FETCHED
2. [Environment variables](https://code.claude.com/docs/en/env-vars), FETCHED
3. [Settings reference](https://code.claude.com/docs/en/settings-reference): `apiKeyHelper`, `pluginConfigs`; no key names Keychain storage, FETCHED
4. [Changelog](https://code.claude.com/docs/en/changelog): 2.1.86 (8 hours), 2.1.139 (features off), FETCHED
5. [Gateway protocol](https://code.claude.com/docs/en/llm-gateway-protocol#request-headers), [LLM gateways](https://code.claude.com/docs/en/llm-gateway#subscriptions-and-gateways), FETCHED
6. [Troubleshoot login](https://code.claude.com/docs/en/troubleshoot-install#not-logged-in-or-token-expired), FETCHED
7. Apple [TN3137: On Mac keychains](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains); `man security`, FETCHED
8. [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), FETCHED
9. anthropics/claude-code issues, all users' reports: [#95822](https://github.com/anthropics/claude-code/issues/95822) (open), [#78020](https://github.com/anthropics/claude-code/issues/78020), [#10039](https://github.com/anthropics/claude-code/issues/10039), [#12869](https://github.com/anthropics/claude-code/issues/12869), FETCHED
10. [Desktop SSH](https://code.claude.com/docs/en/desktop-ssh), [self-hosted environments](https://code.claude.com/docs/en/self-hosted-environments), [dev containers](https://code.claude.com/docs/en/devcontainer); Docker Sandboxes [credential injection](https://docs.docker.com/sandboxes/credentials/injection/) and `sbx secret set --help`, FETCHED
