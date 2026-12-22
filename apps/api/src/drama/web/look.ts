// The look of the web pages: the Night Calm colours of the app, one style for all pages. Nothing lies over the running picture but
// white outlines; glass is for the strip, the cards and the lists. Every button is 48 pixels high or more.

/** Outlines on a field of 24 by 24. */
export const ICONS = {
  play: "M7 4.5v15l12-7.5z",
  pause: "M8 5v14M16 5v14",
  next: "M6 5v14l10-7zM19 5v14",
  captions: "M3 6h18v12H3zM10.5 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
} as const;

/** The sign of the app (its launcher icon), for the tab of a browser. */
export const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="19 19 70 70" fill="none">
<rect x="19" y="19" width="70" height="70" rx="16" fill="#0A0D24"/><g transform="rotate(-25 54 54)">
<path d="M24 54A30 9 0 1 1 84 54" stroke="#B7CAFA" stroke-width="2.5"/><circle cx="54" cy="54" r="17" fill="#59BEFD"/>
<path d="M37 54C44 65 67 62 68 45A17 17 0 0 1 37 54" fill="#485487"/>
<path d="M24 54A30 9 0 0 0 84 54" stroke="#F5F7FF" stroke-width="3" stroke-linecap="round"/>
<circle cx="83.5" cy="54" r="4" fill="#FCA3A4"/></g></svg>`;

export const LOOK = `
:root{--void:#05060F;--deep:#0A0D24;--nebula:#1B1F4B;--action:#64C5FC;--text:#F5F7FF;--muted:#B7C3E8;--glass:#B7CAFA14;--rim:#FFFFFF2E;color-scheme:dark}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
html{background:var(--void);color:var(--text);font:400 16px/24px system-ui,"Noto Sans Devanagari",sans-serif;-webkit-text-size-adjust:100%}
body{min-height:100dvh;background:radial-gradient(60vmax 60vmax at 100% 100%,#4854B71F,#4854B700)}
a{color:inherit}
h1{font-size:26px;line-height:39px;font-weight:500;text-wrap:balance}
h2{font-size:20px;line-height:30px;font-weight:500}
button,.pill,summary{min-height:48px;min-width:48px;font:500 16px/24px inherit;font-family:inherit;color:var(--text);cursor:pointer;touch-action:manipulation}
button{background:none;border:0;border-radius:24px;padding:0 12px}
.pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 20px;border-radius:24px;border:1px solid var(--rim);background:var(--glass);text-decoration:none}
.pill.main{background:var(--action);border-color:var(--action);color:var(--void)}
:focus-visible{outline:3px solid var(--action);outline-offset:2px}
svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px #05060FB3)}
.stage{position:relative;height:100dvh;min-height:420px;overflow:hidden;touch-action:pan-x pinch-zoom;display:grid;grid-template-rows:1fr;justify-items:center;background:var(--void)}
.film{position:relative;height:100%;max-width:100%;aspect-ratio:9/16;overflow:hidden}
.film img,.film video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:top}
.film video{opacity:0;transition:opacity 140ms}
.film video.on{opacity:1}
video::cue{background:#05060FCC;color:#fff;font-size:20px;line-height:1.5}
.start{position:absolute;inset:0;display:grid;place-items:center}
.start svg{width:88px;height:88px;padding:24px 20px 24px 26px;border-radius:44px;background:#0A0D24B3;border:1px solid var(--rim)}
.top{position:absolute;inset:0 0 auto;display:flex;align-items:center;gap:8px;padding:max(8px,env(safe-area-inset-top)) 12px 24px;background:linear-gradient(#0A0D24B3,#0A0D2400)}
.top .mark{margin-right:auto;font-weight:600;font-size:20px;padding:12px 4px;text-decoration:none}
.strip{position:absolute;inset:auto 0 0;padding:56px 16px max(12px,env(safe-area-inset-bottom));background:linear-gradient(#0A0D2400,#0A0D24E0 56px);display:grid;justify-items:center}
.strip>*{width:100%;max-width:560px}
.strip p,.muted{color:var(--muted)}
.wait{position:absolute;inset:45% 0 auto;text-align:center}
.bar{display:flex;align-items:center;gap:4px}
.bar input{flex:1;min-width:80px;height:48px;accent-color:var(--action);background:none}
.bar button[aria-pressed=true]{color:var(--action)}
#toggle[data-name=pause] svg:first-child,#toggle[data-name=resume] svg:last-child{display:none}
.card{position:absolute;inset:0;margin:auto;width:min(92%,420px);height:fit-content;max-height:92%;overflow:auto;padding:24px;border-radius:24px;border:1px solid var(--rim);background:#0A0D24F2;display:grid;gap:16px;z-index:2}
.card .row{display:flex;flex-wrap:wrap;gap:12px}
.sheet{max-width:592px;margin:0 auto;padding:8px 16px 48px}
.sheet summary{display:flex;align-items:center;font-size:20px}
.sheet p{padding:4px 0 12px}
.sheet ol{list-style:none;padding:0;display:grid;gap:8px}
.sheet li a{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 16px;border-radius:16px;border:1px solid var(--rim);background:var(--glass);text-decoration:none}
.sheet li a span:nth-child(2){flex:1}
.sheet li a[aria-current=page]{border-color:var(--action)}
.notice{min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:20px;padding:24px;text-align:center}
.notice p{font-size:20px;line-height:30px;max-width:26em}
.note{display:none}
.note:target,noscript .note{display:grid;position:fixed;inset:0;z-index:3;background:var(--void)}
@media (min-width:900px){.watch{display:grid;grid-template-columns:minmax(0,1fr) 420px}.watch .sheet{height:100dvh;overflow:auto;padding-top:24px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;
