// Step 11's view of the app: the light mesh as person.js unpacks it, the rigs, and the poses the swell data is worked out on. Writes work/swell_dump.json.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../../..');
let src = fs.readFileSync(path.join(root, 'ui/person.js'), 'utf8').replace("if (typeof module !== 'undefined') module.exports = root.LungeBody;", "if (typeof module !== 'undefined') module.exports = root.LungeBody; root.LungeBody._x = {unpack, rig, solve, coronal, pack, DATA};");
const mod = {exports: {}}; new Function('module', 'exports', 'require', src)(mod, mod.exports, require);
const L = mod.exports, X = L._x, U = X.unpack(), D = X.DATA, M = require(path.join(root, 'core/moves.js'));
const MOVES_USED = {curl: ['dumbbells', 'Biceps'], overhead_press: ['barbell', 'Shoulders']};
const out = {bones: D.bones, index: [...U.index], bone: [...U.bone], weight: [...U.weight], bodies: {}};
for (const b of ['male', 'female']) {
  const g = U.bodies[b], R = X.rig(b), keep = p => ({Q: p.Q, H: p.H}), poses = {};
  for (const [m, [load, main]] of Object.entries(MOVES_USED)) {
    const spec = M.cleanSpec({movement: m, load, main: [main], helping: []});
    poses[m] = [0, 0.5, 1].map(t => keep(X.solve(R, M.solvePose(spec, t), {...L.hands(spec), ...M.handOpts(spec, t), rom: M.JOINT_LIMITS[b]})));
  }
  const r = L.poses.relaxed(0); poses.relaxed = [keep(X.solve(R, r.J, r.opts))];
  out.bodies[b] = {P: [...g.P], N: [...g.N], C: [...X.coronal(g, U, R)], J: g.J, poses};
}
fs.mkdirSync(path.join(__dirname, '../work'), {recursive: true});
fs.writeFileSync(path.join(__dirname, '../work/swell_dump.json'), JSON.stringify(out));
