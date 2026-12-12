# Head rulings on P001-A.O aim (a7d8f93)
O1 (server source): accepted. Build v1.14.0's tagged source from the Go module proxy, with Sum and GoModSum checked against sum.golang.org before the build, then `go mod verify`, then the binary's sha256 printed. The toolchain go1.26.9 also comes through the Go proxy (the golang.org/toolchain module, checked by sum.golang.org). GOPATH, GOMODCACHE, GOCACHE and the toolchain all live under `<scratch>/o-work`. The spec says plainly: "built from the tagged source, not the release binary". No environment change is proposed (github.com stays as it is). If any step fails, R1 fails honestly: the visit item and OA text go in, R2 to R8 read "moved to a LiveKit Cloud sandbox", and O closes.
O2 (grants): accepted. sub-A sets canPublishData false as the docs advise; sub-A-min keeps the brief's exact two grants.
O3 (an honest machine, as F4): the Go toolchain download, the build and the runs (R2 to R8) wait for a quiet machine. The head says when, after the CRUCIAL final runs. Allowed now:
- T002, the documented reads (N's format, one grep per fact);
- T003, the tool commit;
- a dry run of R3 alone, tokens decoded and needing no server;
- one reachability check each, for proxy.golang.org (the v1.14.0 .info and the toolchain module's .info) and sum.golang.org (one lookup), each printing only the HTTP code.
