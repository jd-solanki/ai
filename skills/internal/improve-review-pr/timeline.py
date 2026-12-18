"""Timeline of one review-pr run: python3 timeline.py <session.jsonl | export.json>

A Claude Code session's .jsonl, or a Core Loop chat saved with `coreloop chats export <chat id> > export.json`.
"""
import glob, json, os, re, sys
from datetime import datetime, timedelta

def ts(s): return datetime.fromisoformat(s.replace('Z', '+00:00'))

def claude_code(main):
    t0 = None; rows = []
    for line in open(main):
        try: e = json.loads(line)
        except ValueError: continue
        if not e.get('timestamp'): continue
        t = ts(e['timestamp']); t0 = t0 or t
        m = e.get('message') or {}; c = m.get('content')
        if e.get('type') == 'assistant' and isinstance(c, list):
            for b in c:
                if b.get('type') == 'tool_use' and b['name'] in ('Workflow', 'Write', 'Agent'):
                    rows.append((t, 'carrier ' + b['name'] + ' ' + str(b['input'].get('file_path') or b['input'].get('scriptPath') or '')[-60:]))
        if e.get('type') == 'user' and isinstance(c, str) and '<task-notification>' in c:
            rows.append((t, 'carrier notified: ' + ('workflow done' if 'workflow' in c.lower() else 'task done')))
    agents = []
    for meta in glob.glob(os.path.splitext(main)[0] + '/subagents/**/*.meta.json', recursive=True):
        d = json.load(open(meta)); p = meta.replace('.meta.json', '.jsonl')
        first = last = None; calls = 0; models = set(); efforts = set()
        for line in open(p):
            try: e = json.loads(line)
            except ValueError: continue
            if e.get('timestamp'): first = first or ts(e['timestamp']); last = ts(e['timestamp'])
            m = e.get('message') or {}
            if e.get('type') == 'assistant':
                if m.get('model'): models.add(m['model'].replace('claude-', ''))
                calls += sum(1 for b in (m.get('content') or []) if isinstance(b, dict) and b.get('type') == 'tool_use')
            if e.get('effort'): efforts.add(e['effort'])
        agents.append((first, last, d.get('description'), calls, '/'.join(sorted(models)), '/'.join(sorted(efforts))))
    return t0, t, rows, agents

TURN = re.compile(r'^\| `[^`]+` \| \w+ \| (\w+) \| `([^`]*)` \| (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d) UTC \| ([^|]*) \|')

def took(s):
    total = 0.0
    for n, unit in re.findall(r'([\d.]+)\s*(ms|h|m|s)', s):
        total += float(n) * {'ms': 0.001, 's': 1, 'm': 60, 'h': 3600}[unit]
    return timedelta(seconds=total)

def export_markdown(path):
    try: return json.load(open(path)).get('markdown')
    except (ValueError, AttributeError): return None

def core_loop(markdown):
    """Each `## Chat:` or `## Sub-agent:` section of the export is one agent, with its own turns table."""
    sections = []
    for line in markdown.splitlines():
        if line.startswith(('## Chat: ', '## Sub-agent: ')):
            sections.append({'label': line.split(': ', 1)[1], 'turns': [], 'calls': 0, 'models': set()})
        elif sections and line.startswith('##### Tool '):
            sections[-1]['calls'] += 1
        elif sections and (m := TURN.match(line)):
            start = ts(m[3].replace(' ', 'T') + 'Z')
            sections[-1]['turns'].append((start, start + took(m[4]), m[1]))
            sections[-1]['models'].add(m[2].replace('claude-', ''))
    carrier, subs = sections[0], [s for s in sections[1:] if s['turns']]
    t0 = carrier['turns'][0][0]
    end = max(e for s in sections for _, e, _ in s['turns'])
    rows = [(start, f'carrier turn {status}, {(e - start).total_seconds() / 60:.1f} min') for start, e, status in carrier['turns']]
    agents = [(s['turns'][0][0], max(e for _, e, _ in s['turns']), s['label'], s['calls'], '/'.join(sorted(s['models'])), '-') for s in subs]
    return t0, end, rows, agents

main = sys.argv[1]
markdown = export_markdown(main)
t0, end, rows, agents = core_loop(markdown) if markdown else claude_code(main)
print(f'start {t0:%H:%M:%S}  end {end:%H:%M:%S}  total {(end - t0).total_seconds() / 60:.1f} min')
for t, what in rows: print(f'  +{(t - t0).total_seconds() / 60:5.1f}  {what}')
print('agents:')
for first, last, label, calls, model, effort in sorted(agents):
    print(f'  +{(first - t0).total_seconds() / 60:5.1f} → +{(last - t0).total_seconds() / 60:5.1f}  {(last - first).total_seconds() / 60:5.1f} min  {calls:3d} calls  {model:12s} {effort:7s} {label}')
