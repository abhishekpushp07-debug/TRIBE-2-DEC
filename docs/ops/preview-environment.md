# Preview environment: mongod open-file limit (T15-R2)

## Why
- **The default limit is too low.** Preview `mongod` inherited supervisord's soft `RLIMIT_NOFILE` of **1024**
  (hard limit 1,048,576).
- **The full backend suite runs close to it.** It opens about 36 test databases' WiredTiger files and up to about
  270 connections, and its peak sample was 920 of 1024 open files.
- **What happens at the limit:**
  - mongod logs `Too many open files` while accepting connections (7,534 such lines at 17:33 on 2026-12-04);
  - it aborted once (`TooManyFilesOpen: error in creating eventfd`, 18:32:26), and supervisor restarted it;
  - tests then see `connection closed`. This was the source of the intermittent `connection closed` flakes.

## What was changed (preview only)
1. **`/etc/supervisor/supervisord.conf`, section `[supervisord]`:** added `minfds=64000`. At startup, supervisord
   raises its own soft open-file limit to at least this, and every program it starts inherits it, mongod included.
   - `/etc/supervisor/conf.d/supervisord.conf` is marked read-only, so it was **not** edited.
   - The mongod program line is unchanged: `/usr/bin/mongod --bind_ip_all`, with the default data directory and no
     other arguments.
2. **The running supervisord, without restarting it:** `prlimit --pid $(cat /var/run/supervisord.pid)
   --nofile=64000:1048576`. Programs it restarts from then on inherit 64000, so a mongod restart picks it up.
3. **Safe mongod restart:** a clean shutdown through `db.adminCommand({shutdown: 1})`. The log shows
   `mongod shutdown complete`, and supervisor's `autorestart` started it again with the new limit. Data was checked
   before and after (36 databases, the same document counts).
4. **Verify:**
   `grep "open files" /proc/$(pgrep -x mongod)/limits` should show `Max open files  64000  1048576  files`.

## Repeating on a fresh pod
Do this when no tests are running:
```
grep -q '^minfds=' /etc/supervisor/supervisord.conf || \
  sed -i '/^childlogdir=/a minfds=64000                                ; see /app/docs/ops/preview-environment.md' /etc/supervisor/supervisord.conf
prlimit --pid "$(cat /var/run/supervisord.pid)" --nofile=64000:1048576
cd /app/backend && python -c "import os; from dotenv import load_dotenv; load_dotenv('.env'); from pymongo import MongoClient; c=MongoClient(os.environ['MONGO_URL']); c.admin.command('shutdown')" || true
sleep 8; grep "open files" /proc/$(pgrep -x mongod)/limits
```
- The shutdown call ends with `AutoReconnect`; that is expected.
- If supervisord itself restarts, `minfds` applies by itself and the `prlimit` step is not needed.
- **Production is not affected.** Its database is managed separately; this is the preview pod only.

## Leak check (T15-R2)
`docs/evidence/tribe/phase-015/R2/results.md` has the open files and connections sampled through a full run.
