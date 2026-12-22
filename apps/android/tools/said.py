"""Print every test of the phone in the form the other suites use, so that one program counts them all."""

import html
import re
import sys
from pathlib import Path

for file in sorted(Path(sys.argv[1]).glob("TEST-*.xml")):
    for name, whole in re.findall(r'<testcase name="([^"]*)"[^>]*?(/?)>', file.read_text()):
        print("✔" if whole else "✖", html.unescape(name), "(0ms)")
