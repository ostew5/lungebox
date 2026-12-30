"""Puts body_src.js and data/swell.json into ui/person.js, keeping the mesh and textures already packed there. For changes that don't
touch the mesh or textures, so the whole pipeline doesn't have to run again."""
import os, json; HERE = os.path.dirname(os.path.abspath(__file__)); APP = HERE + '/../../../ui/person.js'
src, old = open(HERE + '/body_src.js').read(), open(APP).read()
a = old.index('const DATA = ') + len('const DATA = '); D, _ = json.JSONDecoder().raw_decode(old[a:])
D['swell'] = json.load(open(HERE + '/../data/swell.json'))
open(APP, 'w').write(src.replace('/*DATA*/null', json.dumps(D, separators=(',', ':'))))
