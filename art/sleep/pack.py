"""Puts the trained network where the app reads it.   python pack.py OUT.json   (writes core/stages-net.js, and test/stages.json for checking the app's arithmetic)"""
import sys,json,pathlib
r=pathlib.Path(__file__).resolve().parents[2]; n=json.load(open(sys.argv[1]))
(r/'core/stages-net.js').write_text("'use strict';\n/* Written by art/sleep/pack.py. How it was trained and how well it did is in art/sleep/README.md. */\nconst STAGE_NET = "+json.dumps(n,separators=(',',':'))+';\n')
c=pathlib.Path(sys.argv[1]+'.check.json')
if c.exists(): (r/'test/stages.json').write_text(c.read_text())
