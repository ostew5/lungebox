#!/bin/bash
# The tests with no screens: what GitHub runs on a pull request, and the first part of run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 test/shipping.py
for t in connectors logic logic2 core more move carry cheat train gym reps effort readout report moves newmove limits form clips oneside sides logged ranks history tips icon swell pick sleep stages loud bar alarm clock ai fuzz; do node test/$t.js; done
