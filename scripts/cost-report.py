"""Cost of a Claude Code session's model calls at API list prices (D-202, plan/03-cost-plan.md K7).

Usage: python3 scripts/cost-report.py <session transcript dir> [--since DATE|ISO-UTC-TIME] [--until DATE|ISO-UTC-TIME] [--json]
The directory is the session's folder under ~/.claude/projects/<project>/; its subagents/
tree and the sibling <dir>.jsonl are read. Prints totals by day, model and job. A bare date is midnight in India (IST);
a time without a zone is UTC. BUDGET_ROOT overrides the repository root, whose unit list names the units (R25).
"""
import argparse, collections, csv, datetime as dt, glob, json, os, re, sys

# Prices (R1, R25) from the model table of the claude-api skill, claude-api/shared/models.md in the bundled skills of
# version 2.1.340, read on 10 Dec 2026 (IST). $ per million tokens: input, output, cache read, 5-minute cache write. A
# 1-hour write costs 2x input and a 5-minute write 1.25x; a cache read without a listed price costs 0.1x input (the same
# skill's shared/prompt-caching.md). One key per current model, matched exactly: no other model is priced as one of these.
PRICE = {'claude-opus-5-5': (4, 20, 0.20, 5), 'claude-sonnet-5-5': (2, 10, 0.10, 2.5),
         'claude-fable-5-2': (8, 40, 0.20, 10), 'claude-haiku-5-5': (0.10, 0.50, 0.01, 0.125)}
# The current Haiku's price when a call's prompt (input, cache reads and cache writes) passes 100,000 tokens.
LONG = {'claude-haiku-5-5': (100_000, (0.50, 2.50, 0.05, 0.625))}
JOBS = [('build', 'build|builder|fix|rework|implement'), ('skeptic', 'verify|skeptic|refut'),
        ('review', 'review|lens|facts|break|simpl|spec:'), ('read', 'read|explore|scout|research|fact')]
UNIT_JOB = re.compile(r'^((?:[A-Z]\d{2}|P\d{3})(?:-\d+)?|W0-tools):(\w+)')
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
ROOT = os.environ.get('BUDGET_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def units():
    """The units a description may name (R25): plan/crucial-units.csv's ids, the roadmap's gate and launch phases, W0-tools."""
    path = lambda p: os.path.join(ROOT, p)
    ids = {r['unit'] for r in csv.DictReader(open(path('plan/crucial-units.csv')))} if os.path.exists(path('plan/crucial-units.csv')) else set()
    road = open(path('memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md')).read() if os.path.exists(path('memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md')) else ''
    return ids | set(re.findall(r'^\| \[(P\d+)\]\([^)]*\) \| [^|]* \| (?:gate|launch) \|', road, re.M)) | {'W0-tools'}

def when(s):
    """A bare date is midnight in India (R26); a time without a zone is UTC (R2)."""
    t = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    return t if t.tzinfo else t.replace(tzinfo=IST if re.fullmatch(r'\d{4}-\d{2}-\d{2}', s) else dt.timezone.utc)

def family(model):
    k = next((k for k in PRICE if model == k), None)
    if k is None:
        sys.exit(print(f'no price for model {model}', file=sys.stderr) or 2)
    return k

def job(label):
    return next((k for k, pat in JOBS if re.search(pat, label.lower())), 'other')

def calls(path, lo, hi):
    seen = {}
    for line in open(path):
        try: d = json.loads(line)
        except ValueError: continue
        m = d.get('message') or {}
        if d.get('type') == 'assistant' and isinstance(m, dict) and m.get('usage') and 'timestamp' in d:
            seen[m.get('id') or d.get('uuid')] = (m.get('model', '?'), m['usage'], when(d['timestamp']))
    return [c for c in seen.values() if lo <= c[2] < hi and tokens(c[1])]

def tokens(u):
    return sum(u.get(k, 0) for k in ('input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'))

def dollars(model, u):
    k = family(model); p = PRICE[k]
    limit, long = LONG.get(k, (None, None))
    if limit is not None and u.get('input_tokens', 0) + u.get('cache_read_input_tokens', 0) + u.get('cache_creation_input_tokens', 0) > limit:
        p = long
    hour = (u.get('cache_creation') or {}).get('ephemeral_1h_input_tokens', 0) or 0  # 1-hour writes cost 2x input
    five = u.get('cache_creation_input_tokens', 0) - hour
    return (u.get('input_tokens', 0) * p[0] + u.get('output_tokens', 0) * p[1]
            + u.get('cache_read_input_tokens', 0) * p[2] + five * p[3] + hour * 2 * p[0]) / 1e6

def row(unit, jobname, c):
    return (c[2].astimezone(IST).date().isoformat(), unit, family(c[0]), jobname, c[1].get('output_tokens', 0), dollars(c[0], c[1]))

def main():
    a = argparse.ArgumentParser(); a.add_argument('dir'); a.add_argument('--since', default='1970-01-01'); a.add_argument('--until', default='9999-12-31'); a.add_argument('--json', action='store_true')
    o = a.parse_args(); lo, hi = when(o.since), when(o.until); rows = []; shape = []; parts = collections.Counter(); known = units()
    for p in glob.glob(os.path.join(o.dir, 'subagents', '**', 'agent-*.jsonl'), recursive=True):
        meta = p[:-6] + '.meta.json'
        label = json.load(open(meta)).get('description', '') if os.path.exists(meta) else ''
        cs = calls(p, lo, hi); hit = UNIT_JOB.match(label)
        if hit and hit.group(1) not in known:
            hit = None
        rows += [row(hit.group(1) if hit else 'unassigned', hit.group(2) if hit else job(label), c) for c in cs]
        if cs:
            u0 = cs[0][1]; shape.append((u0.get('input_tokens', 0) + u0.get('cache_read_input_tokens', 0) + u0.get('cache_creation_input_tokens', 0), len(cs)))
        for m, u, _ in cs:
            if family(m) == 'claude-opus-5-5':
                parts['cache reads'] += u.get('cache_read_input_tokens', 0) * 0.20; parts['output'] += u.get('output_tokens', 0) * 20
                parts['cache writes'] += u.get('cache_creation_input_tokens', 0) * 5 + ((u.get('cache_creation') or {}).get('ephemeral_1h_input_tokens', 0) or 0) * 3; parts['input'] += u.get('input_tokens', 0) * 4
    main_log = o.dir.rstrip('/') + '.jsonl'
    if os.path.exists(main_log):
        rows += [row('orchestrator', 'orchestrator', c) for c in calls(main_log, lo, hi)]
    if o.json:
        g = collections.defaultdict(lambda: [0, 0.0])
        for r in rows:
            g[r[:4]][0] += r[4]; g[r[:4]][1] += r[5]
        return print(json.dumps([dict(zip(('date', 'unit', 'model', 'job'), k), tokens=v[0], dollars=round(v[1], 6)) for k, v in sorted(g.items())]))
    total = sum(r[5] for r in rows) or 1
    print(f'total ${total:,.0f}')
    for name, i in (('day', 0), ('model', 2), ('job', 3)):
        g = collections.Counter()
        for r in rows: g[r[i]] += r[5]
        print(name, ', '.join(f'{k} ${v:,.0f} ({100 * v / total:.0f}%)' for k, v in g.most_common()))
    sub = sum(parts.values()) or 1
    print('opus subagents', ', '.join(f'{k} {100 * v / sub:.0f}%' for k, v in parts.most_common()))
    if shape:
        ctx = sorted(x[0] for x in shape); turns = sorted(x[1] for x in shape)
        print(f'subagents {len(shape)}: first-call context median {ctx[len(ctx) // 2]:,} tokens; turns median {turns[len(turns) // 2]}, 90th percentile {turns[int(0.9 * len(turns))]}')

if __name__ == '__main__':
    main()
