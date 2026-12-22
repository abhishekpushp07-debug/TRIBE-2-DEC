# apps/web

The Next.js web app remains deferred (Android first, D-126). `node apps/web/build.ts` writes the static pages to `dist/`.

- `public/index.html` is the landing page of the P002-A.Q template. Its contents can be public. Include no account data, API calls,
  sign-in links or credentials.
- `public/staff/` is the live page of the staff (VD-913): whether people can watch right now, in nine figures. The files hold no
  data: every figure comes from our API after a staff sign-in, or from the watcher at another supplier
  (`scripts/drama/outside-page.ts`) when our API gives no answer. The build needs that watcher's address in `WATCHER_ORIGIN`;
  without it the page does without the watcher.
