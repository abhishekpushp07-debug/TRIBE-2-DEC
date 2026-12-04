"""Flags CLI wrapper for T10-A: adds one test feature with requires_migrations, isolated in a scratch flags DB."""
import os
import sys

os.environ["FLAGS_DB_NAME"] = "tscheck_t10_flags"  # set before cli._db loads .env (dotenv never overrides)
sys.path.insert(0, "/app/backend")
from modules.platform_flags import cli, registry  # noqa: E402

registry.BY_KEY["tscheck.gate_probe"] = registry._f("tscheck.gate_probe", "tscheck gate probe", "tscheck",
                                                   audience="test", requires_migrations=("tscheck.9001_gate_probe",))
sys.exit(cli.main(sys.argv[1:]))
