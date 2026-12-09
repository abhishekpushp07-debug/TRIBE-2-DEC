"""Cost of a Claude Code session's model calls at API list prices (D-202, plan/03-cost-plan.md K7).

Usage: python3 scripts/cost-report.py <session transcript dir> [--since YYYY-MM-DD]
The directory is the session's folder under ~/.claude/projects/<project>/; its subagents/
tree and the sibling <dir>.jsonl are read. Prints totals by day, model and job.
"""
import argparse, collections, glob, json, os, re

PRICE = {'opus': (4, 20, 0.20, 5), 'sonnet': (2, 10, 0.10, 2.5), 'haiku': (1, 5, 0.10, 1.25)}  # in, out, cache read, 5-min cache write; $ per million (1-hour writes: 2x in)
JOBS = [('build', 'build|builder|fix|rework|implement'), ('skeptic', 'verify|skeptic|refut'),
        ('review', 'review|lens|facts|break|simpl|spec:'), ('read', 'read|explore|scout|research|fact')]

def family(model):
    return next((k for k in PRICE if k in model), 'opus')

def job(label):
    return next((k for k, pat in JOBS if re.search(pat, label.lower())), 'other')

def calls(path):
    seen = {}
    for line in open(path):
        try: d = json.loads(line)
        except ValueError: continue
        m = d.get('message') or {}
        if d.get('type') == 'assistant' and isinstance(m, dict) and m.get('usage'):
            seen[m.get('id') or d.get('uuid')] = (m.get('model', '?'), m['usage'], d.get('timestamp', '')[:10])
    return seen.values()

def dollars(model, u):
    p = PRICE[family(model)]
    hour = (u.get('cache_creation') or {}).get('ephemeral_1h_input_tokens', 0) or 0  # 1-hour writes cost 2x input
    five = u.get('cache_creation_input_tokens', 0) - hour
    return (u.get('input_tokens', 0) * p[0] + u.get('output_tokens', 0) * p[1]
            + u.get('cache_read_input_tokens', 0) * p[2] + five * p[3] + hour * 2 * p[0]) / 1e6

def main():
    a = argparse.ArgumentParser(); a.add_argument('dir'); a.add_argument('--since', default='')
    o = a.parse_args(); rows = []; shape = []; parts = collections.Counter()
    for p in glob.glob(os.path.join(o.dir, 'subagents', '**', 'agent-*.jsonl'), recursive=True):
        meta = p[:-6] + '.meta.json'
        label = json.load(open(meta)).get('description', '') if os.path.exists(meta) else ''
        cs = [c for c in calls(p) if c[2] >= o.since]
        rows += [(day, family(m), job(label), dollars(m, u)) for m, u, day in cs]
        if cs:
            u0 = cs[0][1]; shape.append((u0.get('input_tokens', 0) + u0.get('cache_read_input_tokens', 0) + u0.get('cache_creation_input_tokens', 0), len(cs)))
        for m, u, _ in cs:
            if family(m) == 'opus':
                parts['cache reads'] += u.get('cache_read_input_tokens', 0) * 0.20; parts['output'] += u.get('output_tokens', 0) * 20
                parts['cache writes'] += u.get('cache_creation_input_tokens', 0) * 5 + ((u.get('cache_creation') or {}).get('ephemeral_1h_input_tokens', 0) or 0) * 3; parts['input'] += u.get('input_tokens', 0) * 4
    main_log = o.dir.rstrip('/') + '.jsonl'
    if os.path.exists(main_log):
        rows += [(day, family(m), 'orchestrator', dollars(m, u)) for m, u, day in calls(main_log)]
    rows = [r for r in rows if r[0] >= o.since]
    total = sum(r[3] for r in rows) or 1
    print(f'total ${total:,.0f}')
    for name, i in (('day', 0), ('model', 1), ('job', 2)):
        g = collections.Counter()
        for r in rows: g[r[i]] += r[3]
        print(name, ', '.join(f'{k} ${v:,.0f} ({100 * v / total:.0f}%)' for k, v in g.most_common()))
    sub = sum(parts.values()) or 1
    print('opus subagents', ', '.join(f'{k} {100 * v / sub:.0f}%' for k, v in parts.most_common()))
    if shape:
        ctx = sorted(x[0] for x in shape); turns = sorted(x[1] for x in shape)
        print(f'subagents {len(shape)}: first-call context median {ctx[len(ctx) // 2]:,} tokens; turns median {turns[len(turns) // 2]}, 90th percentile {turns[int(0.9 * len(turns))]}')

if __name__ == '__main__':
    main()
