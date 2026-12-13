"""Budget tools (GODS-PLAN.md Rules 21-24; spec R4-R8): log, target, caps, forecast, share.

Usage: python3 scripts/budget.py log --dir <transcript dir> --since <time> --until <time> | target <unit dir> | caps | forecast | share
BUDGET_ROOT overrides the repository root (tests use it).
"""
import argparse, csv, collections, glob, json, os, re, subprocess, sys
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('BUDGET_ROOT') or os.path.dirname(HERE)
LEDGER = os.path.join(ROOT, 'plan', 'cost-ledger.csv')
LOCK = os.path.join(ROOT, 'plan', '.cost-ledger.lock')  # R24: held by one log at a time, made with O_EXCL; in .gitignore
FIELDS = ['date', 'unit', 'model', 'job', 'tokens', 'dollars', 'note']
START = '2026-12-10'  # the count starts at 2026-12-09T18:30:00Z, 10 Dec in India

def die(msg, code=2):
    sys.exit(print(msg, file=sys.stderr) or code)

def read(path):
    path = os.path.join(ROOT, path)
    return open(path).read() if os.path.exists(path) else ''

def ledger():
    return list(csv.DictReader(open(LEDGER)))

def when(s):
    """A bare date is midnight in India (R26), as in cost-report.py; a time without a zone is UTC."""
    t = datetime.fromisoformat(s.replace('Z', '+00:00'))
    return t if t.tzinfo else t.replace(tzinfo=timezone(timedelta(hours=5, minutes=30)) if re.fullmatch(r'\d{4}-\d{2}-\d{2}', s) else timezone.utc)

def money(x):
    return f'{x:,.2f}'.removesuffix('.00')

def log(o):
    """R4, R24: under the lock, refuses a window that overlaps one logged for the same transcript folder, then appends."""
    try:
        os.close(os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
    except FileExistsError:
        die('refused: another log holds plan/.cost-ledger.lock; if none is running, remove it')
    try:
        logged(o)
    finally:
        os.remove(LOCK)

def logged(o):
    name = os.path.basename(os.path.normpath(o.dir))  # the note names the folder, never its full path
    window = re.compile(r'window (\S+)\.\.(\S+) dir (.+)$')
    for r in ledger():
        m = window.search(r['note'])
        if m and m.group(3) == name and when(o.since) < when(m.group(2)) and when(m.group(1)) < when(o.until):
            die(f'refused: the window {o.since}..{o.until} overlaps {m.group(1)}..{m.group(2)}, already logged for {name}')
    p = subprocess.run([sys.executable, os.path.join(HERE, 'cost-report.py'), o.dir, '--json', '--since', o.since, '--until', o.until], capture_output=True, text=True)
    if p.returncode:
        die(p.stderr.strip(), p.returncode)
    with open(LEDGER, 'a', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        for r in json.loads(p.stdout):
            w.writerow([r['date'], r['unit'], r['model'], r['job'], r['tokens'], round(r['dollars'], 4), f'window {o.since}..{o.until} dir {name}'])

HEAD = ('[head]', '[head-band]')  # P001-A.CRUCIAL R7 (D-208, D-210): the head's tags; an [overview] line counts for neither side

def task_lines(paths):
    """R26, P001-A.CRUCIAL X5: the task lines of each tasks file, read by scripts/task-lines.mjs, the reader of the crucial
    check: an id (T7a too) and the builder tags right after it."""
    try:
        p = subprocess.run(['node', os.path.join(HERE, 'task-lines.mjs'), *paths], capture_output=True, text=True)
    except FileNotFoundError:  # X17: no node on PATH
        die('budget.py: node is not on PATH, and scripts/task-lines.mjs needs it to read the task lines', 2)
    if p.returncode:
        die(p.stderr.strip(), 2)
    return [json.loads(l) for l in p.stdout.splitlines()]

def target(d):
    hands = head = 0
    for t in task_lines([os.path.join(d, 'tasks.md')]):
        if len(t['tags']) != 1:
            die(f"task line {t['id']} carries {len(t['tags'])} builder tags, not one" if t['tags'] else f"untagged task line: {t['id']}")
        tag = t['tags'][0]
        head += tag in HEAD; hands += tag == '[hands]'  # [overview]: Rule 22 already counts the card and reviews
    s = re.search(r'Slices: (\d+) ordinary, (\d+) crucial', open(os.path.join(d, 'plan.md')).read())
    if not s:
        die('no "Slices: <n> ordinary, <n> crucial" line in plan.md')
    ordinary, crucial = int(s.group(1)), int(s.group(2))
    reviews = 2 * ordinary + 6 * crucial + (3 if crucial else 0)
    return 0.7 * hands + 1.4 * head + 1.5 * reviews + 21

def units():
    """(id, wave number, default target) for every unit: the CSV's, the gates and launch of the roadmap, and W0-tools."""
    out = [(r['unit'], int(r['wave'][1:]), 80 if r['crucial'] == 'yes' else 52) for r in csv.DictReader(open(os.path.join(ROOT, 'plan/crucial-units.csv')))]
    for m in re.finditer(r'^\| \[(P\d+)\]\([^)]*\) \| (?:W(\d)|Launch)[^|]* \| (gate|launch) \|', read('memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md'), re.M):
        out.append((m.group(1), 10 if m.group(3) == 'launch' else int(m.group(2)), 150 if m.group(3) == 'launch' else 70))
    return out + [('W0-tools', 0, 410)]

def caps(o):
    by = collections.Counter()
    for _, wave, t in units():
        by[wave] += t
    for w in range(10):
        print(f'wave {w} ${by[w]:,}')
    print(f'launch ${by[10]:,}')
    total = sum(by.values())
    print(f'total ${total:,}\nreserve ${10000 - total:,}')

def forecast(o):
    """R7, R23: spent + the remaining units' targets times the ratio over done units with ledger rows + W0-tools' rest."""
    rows = ledger()
    spent = sum(float(r['dollars']) for r in rows if r['date'] >= START)
    done = {m.group(1) for m in re.finditer(r'^\|\s*(\S+)\s*\|[^|]*\|[^|]*\|\s*done\s*\|', read('plan/MAP.md'), re.M)}
    left = tgt_done = meas_done = tools = 0; no_rows = []
    for u, _, default in units():
        if u == 'W0-tools':  # never in the map and never in the ratio: what is left of its cap
            tools = max(0, default - sum(float(r['dollars']) for r in rows if r['unit'] == u)); continue
        dirs = [d for d in glob.glob(os.path.join(ROOT, 'specs', f'*-{u}')) if all(os.path.exists(os.path.join(d, f)) for f in ('tasks.md', 'plan.md'))]
        t = target(dirs[0]) if dirs else default
        mine = [float(r['dollars']) for r in rows if r['unit'] == u]
        if u not in done:
            left += t
        elif mine:
            tgt_done += t; meas_done += sum(mine)
        else:
            no_rows.append(u)
    total = spent + left * (meas_done / tgt_done if tgt_done else 1) + tools
    print(f'forecast ${money(total)} (spent ${money(spent)}, left ${money(left + tools)} at target)')
    if no_rows:
        print(f'no ledger rows: {", ".join(no_rows)}', file=sys.stderr)
    return 3 if total > 10000 else 0

def share(o):
    heads = hands = 0
    files = sorted(glob.glob(os.path.join(ROOT, 'specs', '*', 'tasks.md')))
    for t in task_lines(files) if files else []:
        if t['done'] and len(t['tags']) == 1:  # a line without exactly one builder tag fails R4 and counts for neither side
            heads += t['tags'][0] in HEAD; hands += t['tags'][0] == '[hands]'
    rows = ledger()
    build = [r for r in rows if r['job'] == 'build']
    head_tok = sum(int(r['tokens']) for r in build if r['model'].startswith('claude-opus'))
    all_tok = sum(int(r['tokens']) for r in build)
    def line(name, a, b):
        pct = 100 * a / b if b else 0
        print(f'{name}: head {a:,} of {b:,} ({pct:.0f}%)' + ('' if 28 <= pct <= 32 else ' OUT'))
    line('built tasks', heads, heads + hands)
    line('builder tokens', head_tok, all_tok)
    by = collections.Counter()
    for r in rows:
        by[r['model']] += float(r['dollars'])
    total = sum(by.values()) or 1
    print('dollars: ' + ', '.join(f'{k} ${v:,.0f} ({100 * v / total:.0f}%)' for k, v in by.most_common()))

def main():
    a = argparse.ArgumentParser(); s = a.add_subparsers(dest='cmd', required=True)
    l = s.add_parser('log'); l.add_argument('--dir', required=True); l.add_argument('--since', required=True); l.add_argument('--until', required=True)
    s.add_parser('target').add_argument('dir')
    for c in ('caps', 'forecast', 'share'):
        s.add_parser(c)
    o = a.parse_args()
    if o.cmd == 'target':
        print(f'target ${target(o.dir):,.2f}')
    else:
        return globals()[o.cmd](o)

if __name__ == '__main__':
    sys.exit(main())
