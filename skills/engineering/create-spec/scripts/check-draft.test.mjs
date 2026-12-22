// node --test .agents/skills/create-spec/scripts/check-draft.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseOwns, problems } from './check-draft.mjs'

const spec = `# feat(x): add x

## Problem

## Solution

## User stories

1. As a User, I want a.
2. As a User, I want b.

## Decisions

- **D1** A, not B: why.

## Technical shape

### Shared names

| Name | Introduced by |
| --- | --- |

## Sub-issues

\`\`\`mermaid
flowchart TD
# not a title inside a fence
\`\`\`

## Verification

**Agent, before the pull request**

- [ ] **V1** The flow works. Check: \`e2e/x.spec.ts\`
- [ ] The pull request body carries \`Closes o/r#1\`.

**Owner, after merge**

- [ ] It looks right.

## Out of scope
`

const afk = (owns, criterion = '- [ ] When a, b. Check: `x.test.ts`') => `
# feat(x): step

Part of #1 · branch spec/1 · Owns: ${owns}

## Where this fits

## What to build

## Shape for this step

## Not in this step

## Unhappy paths

## Acceptance criteria

${criterion}
`

const hitl = `
# chore(x): set up a key

Part of #1 · branch spec/1

## What the human does
`

void test('a complete draft has no problem', () => {
  assert.deepEqual(problems(spec + afk('stories 1 · D1') + afk('story 2 · V1') + hitl), [])
})

void test('an ID nobody owns is flagged', () => {
  assert.deepEqual(problems(spec + afk('stories 1-2 · D1') + afk('D1')), ['spec: no sub-issue owns V1'])
})

void test('a criterion without Check: is flagged, a wrapped one is read whole', () => {
  const wrapped = '- [ ] When a, b,\n  and c. Check: `x.test.ts`\n- [ ] A reply survives a closed tab.'
  assert.deepEqual(problems(spec + afk('stories 1, 2 · D1 · V1', wrapped) + afk('D1')), [
    'sub-issue 1 (AFK) "feat(x): step": criterion without "Check:": "A reply survives a closed tab."',
  ])
})

void test('missing sections, header and unknown IDs are flagged', () => {
  const bare = '\n# feat(x): old style\n\n## What to build\n\n## Acceptance criteria\n\n- [ ] Works.\n'
  const found = problems(spec.replace('## Out of scope\n', '') + bare + afk('stories 1, 2 · D1, D9 · V1'))
  assert.deepEqual(found, [
    'spec: missing section "## Out of scope"',
    'sub-issue 1 (AFK) "feat(x): old style": first line is not "Part of #<spec> · branch spec/<spec> · Owns: …"',
    'sub-issue 1 (AFK) "feat(x): old style": header line has no "Owns:"',
    'sub-issue 1 (AFK) "feat(x): old style": missing section "## Where this fits"',
    'sub-issue 1 (AFK) "feat(x): old style": missing section "## Shape for this step"',
    'sub-issue 1 (AFK) "feat(x): old style": missing section "## Not in this step"',
    'sub-issue 1 (AFK) "feat(x): old style": missing section "## Unhappy paths"',
    'sub-issue 1 (AFK) "feat(x): old style": criterion without "Check:": "Works."',
    'sub-issue 2 (AFK) "feat(x): step": owns D9, which the spec does not define',
  ])
})

void test('unnumbered decisions and agent checks are flagged', () => {
  const unnumbered = spec.replace('- **D1** A', '- A').replace('- [ ] **V1** The', '- [ ] The')
  assert.deepEqual(problems(unnumbered + afk('stories 1, 2')), [
    'spec: decision without a D ID: "A, not B: why."',
    'spec: agent check without a V ID: "The flow works. Check: `e2e/x.spec.ts`"',
  ])
})

void test('Owns reads ranges and both dashes', () => {
  assert.deepEqual([...parseOwns('Part of #1 · Owns: stories 1, 3–4 · D2 · V1-V3')], [
    'S1', 'S3', 'S4', 'D2', 'V1', 'V2', 'V3',
  ])
})
