#!/usr/bin/env python3
"""List the updates Renovate's Dependency Dashboard holds back with no pull request, or open some.

usage: waiting.py <owner/repo>                        list them, under the section that holds each
       waiting.py <owner/repo> --open <branch>...     tick their boxes, then wait up to 20 minutes
                                                      for their pull requests

exit 0: listed, or every named branch has a pull request.   3: no open Dependency Dashboard.
     4: a named branch has no box to tick.   5: timed out; prints the branches still without one.
"""
import json, re, subprocess, sys, time

BOX = re.compile(r'^\s*- \[ \] <!-- [a-z]+-branch=(\S+) -->(.*)$')

def gh(*args, stdin=None):
    return subprocess.run(['gh', *args], check=True, capture_output=True, text=True, input=stdin).stdout

def open_branches(repo):
    prs = json.loads(gh('pr', 'list', '-R', repo, '--author', 'app/renovate', '--state', 'open',
                        '--limit', '100', '--json', 'headRefName'))
    return {pr['headRefName'] for pr in prs}

def dashboard(repo):
    issues = json.loads(gh('api', '-X', 'GET', f'repos/{repo}/issues', '-f', 'state=open',
                           '-f', 'creator=renovate[bot]', '-f', 'per_page=100'))
    for issue in issues:
        if 'pull_request' not in issue and 'Dependency Dashboard' in issue['title']:
            return issue['number'], issue['body']
    print(f'{repo} has no open Dependency Dashboard')
    sys.exit(3)

def waiting(body, opened):
    """Map each branch without a pull request to its section and title."""
    found, section = {}, None
    for line in body.splitlines():
        if line.startswith('## '):
            section = line[3:].strip()
        box = BOX.match(line)
        if box and box.group(1) not in opened:
            found[box.group(1)] = (section, box.group(2).strip())
    return found

def tick(body, branches):
    return '\n'.join(
        line.replace('- [ ]', '- [x]', 1) if (box := BOX.match(line)) and box.group(1) in branches else line
        for line in body.split('\n'))

def main():
    repo, wanted = sys.argv[1], set(sys.argv[3:])
    number, body = dashboard(repo)
    found = waiting(body, open_branches(repo))
    if sys.argv[2:3] != ['--open']:
        section = None
        for branch, (held_by, title) in found.items():
            if held_by != section:
                section = held_by
                print(section)
            print(f'    {branch}  {title}')
        if not found:
            print('nothing waits')
        return 0
    if not wanted or wanted - found.keys():
        print('no box for:', ' '.join(sorted(wanted - found.keys())) or '(no branch named)')
        return 4
    gh('issue', 'edit', str(number), '-R', repo, '--body-file', '-', stdin=tick(body, wanted))
    deadline = time.time() + 20 * 60
    while time.time() < deadline:
        time.sleep(20)
        try:
            missing = wanted - open_branches(repo)
        except subprocess.CalledProcessError:
            continue  # A failed API call says nothing about Renovate: poll again.
        if not missing:
            print('opened:', ' '.join(sorted(wanted)))
            return 0
    print('no pull request within 20 minutes:', ' '.join(sorted(missing)))
    return 5

if __name__ == '__main__':
    sys.exit(main())
