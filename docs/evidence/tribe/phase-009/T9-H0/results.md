# T9-H0 · Skills export bundle regenerated (2026-12-03)
- Tool: `docs/evidence/tribe/phase-009/tools/skills_bundle.py` (no earlier generator was in the repo).
- Format check (measured): from the old bundle's own 14-file list, the only differences are later content edits
  (golden rule 8, the INDEX rows of the 2 new skills). 95 of the old 108 manifest rows are byte-identical.
- Output (measured): one-file now has 16 files, adding `skills/free-assets` and `skills/ui-libraries` in INDEX order.
  MANIFEST has 132 rows. The zip has 134 entries and is gitignored (`**/*.zip`), as before; the download page serves it from disk.
- The bundle reflects the working tree, including E3's uncommitted product docs (`phase9/`, HANDOFF, STATUS,
  decision register). This commit doesn't commit those docs.
