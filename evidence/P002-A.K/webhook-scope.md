# P002-A.K · P004 webhook fixture boundary

Both settings are now local to the excluded probe entry, which keeps
the previous defaults. The two mock helpers moved from the command
module to the test harness. Comparing their source against 2f50d7d
confirmed that both function bodies are byte-identical. Importing
the harness requires neither an initialized database nor a Nest app.

The three scope assertions in [the run log](webhook-scope.log) failed
before the move and passed after it. The separate preview build also
passed the public export assertion. Its compiled API and the compiled
config registry contained none of the two setting or two helper names.
The doubles report listed the markers only in the command tests and
the harness. The existing P004 inbox case passed on a disposable local
PostgreSQL clone with a current template.

The meter script now imports the same test harness. Its syntax passed.
The full load exercise was outside this change. No provider calls or
production data were involved. The [entry receipt](../P002-A.K.mut-entry/mutations.json)
binds the new registry. Independent review remains open.
