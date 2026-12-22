# P002-A.K · Configuration at boot

The API and worker previously accepted a whitespace-only required value and
inherited settings. The three registry tests failed at the preceding checkpoint.
They now pass against the compiled policy package.

Each scope runs in fresh Node processes with only synthetic settings. The
cases check an absent key, an empty string, whitespace and an inherited key.
Each must exit 78 with a single exact key-only event on stderr and no stdout.
The success case checks byte preservation, defaults and scope isolation.

## Reproduction

    node_modules/.bin/tsc -b packages/policy
    node scripts/suite.mjs --dir packages/policy/test --no-build

The registry has an existing lint exclusion. The package compiler checked it.
No database, network service or real environment file is needed. Independent
review, mutation evidence and the D-183 reduction of existing settings remain
open.
