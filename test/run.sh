#!/bin/bash
# test/run.sh [android|beta|dev] [all|quick]   which app to build and test, and whether to stop after the logic tests
set -euo pipefail
cd "$(dirname "$0")/.."
python3 build.py web "${1:-android}"
bash test/logic.sh
if [ "${2:-all}" = quick ]; then exit; fi
python3 test/screens.py | tail -1
python3 test/clear.py | tail -1
python3 test/tips.py | tail -1
python3 test/cheat.py | tail -1
python3 test/clock.py | tail -1
python3 test/burst.py | tail -1
python3 test/rankcard.py | tail -1
python3 test/web.py | tail -5
python3 test/wipe.py | tail -1
python3 test/wide.py | tail -1
python3 test/report.py | tail -1
python3 test/logged.py | tail -1
python3 test/history.py | tail -1
python3 test/looks.py | tail -1
python3 test/bar.py | tail -1
python3 test/count.py | tail -1
python3 test/addin.py | tail -1
python3 test/service/fake.py
