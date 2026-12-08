#!/bin/bash
# P004: export clone URLs from /tmp/p004_clone.json without printing them.
export CL_USER=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("/tmp/p004_clone.json")).urls.app_user)')
export CL_WORKER=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("/tmp/p004_clone.json")).urls.app_worker)')
export CL_MIG=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("/tmp/p004_clone.json")).urls.migrator)')
export PROBE_SECRET=TEST_p004_secret_t1
