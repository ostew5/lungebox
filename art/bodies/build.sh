#!/bin/sh
# Rebuilds everything from the MakeHuman CC0 base. Needs numpy scipy numba opencv pillow bpy playwright.
cd "$(dirname "$0")" && mkdir -p work tmp && for i in 1_base 2_unwrap 3_dense 4_sculpt 5_low 6_bake 7_pack 8_poses; do echo "== $i"; python3 src/s$i.py || exit 1; done
rm -f tmp/uv2.png; [ "$1" = nosheets ] || python3 src/s9_sheets.py
