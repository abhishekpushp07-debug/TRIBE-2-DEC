# apps/web

Static pages; the Next.js web app remains deferred (Android first, D-126). Everything under `public/` can be public:
no account data, no sign-in links, no credentials.

- `public/index.html`: the landing page of the preview.
- `public/legal/`: the rules, the grievance officer and the monthly reports for guests. They read `/api/v1/public/…` on their
  own address and open again without a network once they were read.
- `src/`: the programs of these pages. `npx tsc -p apps/web` writes them to `public/legal/*.js`, which is not kept in git;
  the host runs it before each release (`.do/app.yaml`).
