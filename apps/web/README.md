# apps/web

The Next.js web app remains deferred (Android first, D-126). The static output
is `public/`: `index.html`, the start page, and `report.html`, where anybody
reports a copied name or face without an account (VD-714.01). The files can be
public. Include no account data, sign-in links or credentials. The report page
calls two public addresses of the API on the same origin; no other page calls it.
