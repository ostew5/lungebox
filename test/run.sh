#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 build.py
for t in connectors logic logic2 core more carry train gym reps effort moves newmove limits form clips oneside sides tips swell pick sleep stages alarm ai fuzz; do node test/$t.js; done
python3 test/screens.py | tail -1
python3 test/clear.py | tail -1
python3 test/tips.py | tail -1
python3 test/web.py | tail -5
python3 test/wide.py | tail -1
python3 test/looks.py | tail -1
python3 test/service/fake.py
