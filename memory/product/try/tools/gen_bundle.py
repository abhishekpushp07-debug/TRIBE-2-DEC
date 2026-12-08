import os, re, shutil, zipfile, hashlib, glob
MEM="/app/memory/product"; OUT=f"{MEM}/TRIBE-BUILD-GUIDE"; TRY=f"{MEM}/try"
def rd(p): return open(p,encoding="utf-8").read()
readme=rd(f"{TRY}/README.md")
golden=readme.split("## 1.",1)[1].split("## 2.",1)[0]
reg=rd(f"{MEM}/plan/02-decision-register.md")
dec=reg[reg.index("- **D-122**"):reg.index("## Approvals for specific actions")]
phases=sorted(glob.glob(f"{OUT}/phases/P*.md"))
roadmap=rd(f"{OUT}/ROADMAP-100.md")
arch=rd(f"{TRY}/ARCHITECTURE-VERDICT.md")
parts=[]
parts.append("""# TRIBE: the complete build guide (new-project edition)
**One engine, four features (the shared engine, Classes, Micro-drama, Fan club), Android first. 100 phases, 3,328 pockets.**
Compiled by E3 on 2026-12-07 from the owner's four TRY books and the first build's measured lessons.

> **For a new agent:** read `START-HERE.md` first. This one file holds everything:
> - the rules;
> - the product;
> - the architecture;
> - the platform lessons;
> - the decisions;
> - the open owner items;
> - the operating method;
> - all 100 phases with every pocket.
>
> The zip next to this file adds the four books (PDF and page-marked text), the verbatim digests of all 111 features and 180 V3 units, the skills, the UI references, and the proven platform scripts.

## Contents
- Part 1: the owner's golden rules and the Diamond rules
- Part 2: the product (requirements)
- Part 3: the architecture
- Part 4: the Emergent platform playbook (measured lessons)
- Part 5: decisions in force
- Part 6: the owner's visit list (open items, each with a default)
- Part 7: how every phase is run
- Part 8: Galaxy Glass, the lucid UI design bible (all of the owner's UI references, the 36 interactions, the Muse UI Lab 36, the Sky palette, the 10 directions, the recipe)
- Part 9: the 100-phase roadmap
- Part 10: every phase, with every pocket
- Appendix: the sources map, and what the first build already proved
""")
parts.append("# Part 1: The owner's golden rules (verbatim) and the Diamond rules\n"+golden+"\n\n"+rd(f"{MEM}/DIAMOND-RULES.md"))
parts.append("# Part 2: The product\n"+rd(f"{MEM}/overview.md").replace("`try/","`").replace("try/ROADMAP-100.md","ROADMAP-100.md"))
parts.append("# Part 3: The architecture\n> In a new project there is no legacy app. Section 2 below records why the first build started the engine from zero; the target architecture in Section 4 is what you build.\n\n"+arch)
parts.append(rd(f"{OUT}/parts/04-platform-playbook.md"))
parts.append("# Part 5: Decisions in force (D-122 to D-152, from the first build)\n> These were decided under the owner's delegation. The owner may override any of them. In a new project, decisions about legacy, the shim or `/app/mobile` apply in spirit: re-measure first.\n\n"+dec)
parts.append("# Part 6: The owner's visit list\n"+rd(f"{TRY}/VISIT-LIST.md").split("\n",1)[1])
parts.append(rd(f"{OUT}/parts/07-operating-method.md"))
parts.append("# Part 8: Galaxy Glass, the lucid UI design bible (complete)\n"+rd(f"{TRY}/GALAXY-GLASS.md").split("\n",1)[1])
parts.append("# Part 9: The 100-phase roadmap\n"+roadmap.split("\n",1)[1])
body=["# Part 10: Every phase, with every pocket\n"]
for p in phases: body.append(rd(p).replace("# P","## P",1)+"\n---\n")
parts.append("\n".join(body))
parts.append("""# Appendix A: The sources map
| Need | Where (in the zip) |
|---|---|
| The four books, PDF | `books/ED03_PRODUCT.pdf`, `books/ED03_ENGINEERING.pdf`, `books/V3_TRY01_MISSION.pdf`, `books/V3_TRY02_ENGINEERING.pdf` |
| The same, page-marked text (`=== BOOK PAGE nnnn ===`) | `books/*.txt` |
| An ED03 feature's 8 pages, verbatim | `digest/features/<ID>.md` (index: `digest/ED03-index.json`) |
| A V3 unit's 5 pages from both books | `digest/v3-units/<ID>.md` (index: `digest/V3-index.json`) |
| A V3 build step | `digest/v3-steps/STEPnn.md` |
| Skills (TDD, Supabase/Postgres, React performance, Expo engineering, design review, UI libraries, media, security) | `skills/` |
| The owner's UI references (Liquid Glass, 36 interactions, Sky palette) | `ui-references/` |
| Proven platform scripts (pg-bootstrap, the shim, tests-first gate, scanners, evidence tools) | `reference-glue/` |
| First-build findings, ADR, phase reports and example specs | `first-build-lessons/` |
| The generators that produced this plan from the books | `tools/` |

# Appendix B: What the first build already proved (job tribe-campus-1, 2026-12-07)
- **P001:** the preview proof.
- **P002:** monorepo and contracts (commit `1a2735b`).
- **P003:** database spine (`8cd6a0a`).
- **P004:** command spine (`2e02d2a`).
- **P005:** test and evidence spine (`39656e9`).
- **P006:** Android shell (`f31d811`). An independent e2e passed 8/8.
- **P007:** A02 was half done (pockets E–Q, up to `914f680`).

The owner chose to build from zero in a new project. That repository remains a working reference.
""")
os.makedirs(OUT,exist_ok=True)
open(f"{OUT}/GUIDE.md","w").write("\n\n".join(parts))
open(f"{OUT}/START-HERE.md","w").write("""# START HERE: build Tribe from zero (paste this into the new agent's first message)

```
Build my app "Tribe" from zero, in this new project, by following my build guide exactly.
The guide is in my GitHub repo at memory/product/TRIBE-BUILD-GUIDE/. The zip TRIBE-BUILD-GUIDE.zip has everything: the books, digests, skills, UI references and proven scripts.
1) Pull or copy the folder TRIBE-BUILD-GUIDE into this project as /app/memory/product/TRIBE-BUILD-GUIDE/ and unzip TRIBE-BUILD-GUIDE.zip there.
2) Read GUIDE.md Parts 1–8 completely before anything else (Part 8 is the Galaxy Glass lucid UI design bible: every screen must follow it). Part 1 holds my golden rules, verbatim. Highlights:
   - be sensitive to what is built;
   - very small, perfect pockets;
   - never rush;
   - never stop work in the guise of a question;
   - ask me only when I visit, and keep the questions in VISIT-LIST.md with a default.
   Copy these rules into every memory file you write, so that every fork reads them first.
3) Build Android first (Expo React Native) on NestJS + one worker + PostgreSQL, exactly as the books say.
   Do the 100 phases in order (Part 9). In each phase, do every pocket A–Z in order (Part 10), tests first.
4) Before each phase, write its requirement.md and journeys.md. Dispatch the builder with the template in Part 7.5. Verify the claims yourself. Run an independent e2e tester after every feature phase and at every gate.
5) No production deploy until I say so. Money in sandbox only. Talk to me in simple Hinglish. Never say done without command output.
Start with P001 (re-measure the platform facts in Part 4).
```

## How the new agent gets this
- **GitHub:** this folder is committed in the repo, at `memory/product/TRIBE-BUILD-GUIDE/`. In the new job, use **Import from GitHub** (or ask the agent to clone the repo) and copy this folder in.
- **Files:**
  - `GUIDE.md`: everything in one file, about 2 MB;
  - `TRIBE-BUILD-GUIDE.zip`: GUIDE plus the books, digests, skills, references and scripts;
  - `phases/P001–P100.md`: one file per phase;
  - `ROADMAP-100.md`: the plan table.
""")
# bundle
B="/tmp/tribe-guide-bundle/TRIBE-BUILD-GUIDE"
if os.path.isdir("/tmp/tribe-guide-bundle"): shutil.rmtree("/tmp/tribe-guide-bundle")
os.makedirs(B)
shutil.copy(f"{TRY}/GALAXY-GLASS.md",f"{OUT}/GALAXY-GLASS.md")
for f in ["GUIDE.md","START-HERE.md","ROADMAP-100.md","GALAXY-GLASS.md"]: shutil.copy(f"{OUT}/{f}",B)
shutil.copytree(f"{OUT}/phases",f"{B}/phases")
os.makedirs(f"{B}/books")
for src,dst in [("product","ED03_PRODUCT"),("engineering","ED03_ENGINEERING"),("try01_v3","V3_TRY01_MISSION"),("try02_v3","V3_TRY02_ENGINEERING")]:
    if os.path.exists(f"/tmp/owner/books/{src}.pdf"): shutil.copy(f"/tmp/owner/books/{src}.pdf",f"{B}/books/{dst}.pdf")
for t in glob.glob(f"{MEM}/sources/books/*.txt"): shutil.copy(t,f"{B}/books/")
shutil.copytree(f"{TRY}/digest",f"{B}/digest")
shutil.copytree(f"{MEM}/skills",f"{B}/skills")
os.makedirs(f"{B}/ui-references")
shutil.copy(f"{MEM}/research/ui-inspiration-2026-12.md",f"{B}/ui-references/")
for extra in ["DESIGN.md"]: shutil.copy(f"{MEM}/{extra}",f"{B}/ui-references/DESIGN-superseded.md")
for im in glob.glob(f"{MEM}/research/sources/ui-inspiration-2026-12/*"): shutil.copy(im,f"{B}/ui-references/")
os.makedirs(f"{B}/reference-glue")
for s in ["pg-bootstrap.sh","gate.mjs","redlog.mjs","secret-scan.sh","scan-logs.mjs","numbers-lint.mjs","suite-check.mjs","strikes.mjs","evidence-pack.mjs","founder-check.mjs","contract-diff.mjs","restore-smoke.sh","slow-query-report.sh","cpu-quota.mjs","planted.mjs","rehearsal-report.mjs"]:
    if os.path.exists(f"/app/scripts/{s}"): shutil.copy(f"/app/scripts/{s}",f"{B}/reference-glue/")
shutil.copy("/app/backend/server.py",f"{B}/reference-glue/backend-server.py")
if os.path.exists("/app/gate.config.json"): shutil.copy("/app/gate.config.json",f"{B}/reference-glue/gate.config.example.json")
os.makedirs(f"{B}/first-build-lessons")
for ph in ["P001","P002","P003","P004","P005","P006","P007"]:
    d=f"{B}/first-build-lessons/{ph}"; os.makedirs(d)
    for f in ["findings.md","switch-over-adr.md","legacy.md","report.md","requirement.md","journeys.md","restatement.md","usage-contract.md"]:
        if os.path.exists(f"{TRY}/{ph}/{f}"): shutil.copy(f"{TRY}/{ph}/{f}",d)
shutil.copytree(f"{TRY}/tools",f"{B}/tools")
shutil.copy(f"{TRY}/ARCHITECTURE-VERDICT.md",f"{B}/first-build-lessons/")
man=["# MANIFEST (sha256)",""]
for root,_,files in os.walk(B):
    for fn in sorted(files):
        p=os.path.join(root,fn); man.append(f"{hashlib.sha256(open(p,'rb').read()).hexdigest()[:16]}  {os.path.getsize(p):>9}  {os.path.relpath(p,B)}")
open(f"{B}/MANIFEST.md","w").write("\n".join(man)+"\n")
z=f"{OUT}/TRIBE-BUILD-GUIDE.zip"
if os.path.exists(z): os.remove(z)
with zipfile.ZipFile(z,"w",zipfile.ZIP_DEFLATED,compresslevel=9) as zf:
    for root,_,files in os.walk(B):
        for fn in files:
            p=os.path.join(root,fn); zf.write(p,os.path.relpath(p,"/tmp/tribe-guide-bundle"))
print("files",len(man)-2,"zip MB",round(os.path.getsize(z)/1e6,1),"GUIDE.md MB",round(os.path.getsize(f"{OUT}/GUIDE.md")/1e6,2))
