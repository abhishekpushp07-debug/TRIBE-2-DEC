# P002-A.K and A.N · Public entry and fixture entry

The production listener starts AppModule. The former environment switch
is absent from the configuration registry. It only selects an executable
in the parent test harness and never reaches the child there. Test routes
live in src/testing, excluded by tsconfig.prod.json. The testing module
imports the same public module and reads the router through HttpAdapterHost.
The public ingress refuses the old header per R4. Neither entry accepts
that request header as a source of account budget keys.

The direct process check supplies the retired setting outside the harness
on purpose. The ordinary build and the separate preview build each started
on loopback, returned 404 NOT_FOUND at the stats path and refused the
reserved identity with 400 VALIDATION_FAILED. The compiled preview source
and configuration contained no test switch, stats route or probe module
reference. The three new checks failed before the change and passed after
it. The budget check uses synthetic request locals. It exercises the shared
account budget and IP-only guest requests.

The six process checks use the PostgreSQL fixture and a temporary clone.
They cover route parity, test validation, missing configuration, both
header paths, and in-flight drain through normal process exit. See the
[results](entry.log) and [five caught defects](../P002-A.K.mut-entry/mutations.json).

A separate test wrapper originally pulled the CommonJS source tree into
the ESM-only tooling check. The existing excluded probe module now serves
as the fixture entry itself. The red record names the earlier proposed
wrapper. No additional module or lint exemption was needed. The P004 test
webhook helpers and the hosted IP boundary remain separate work.
