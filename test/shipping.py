"""ship.py: the numbering rules, then the whole thing against a throwaway repository, with a stand-in for the build."""
import importlib.util, json, os, pathlib, subprocess, tempfile
root = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('ship', root / 'ship.py'); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
def stops(f, *a):
    try: f(*a)
    except S.Stop as e: return str(e)
    raise AssertionError(f'{f.__name__}{a} should have stopped')

for bad in ('2.30.0', 'v2.30', 'v2.30.0-beta', 'v2.30.0-beta.0', 'v2.30.0-beta.01', 'v02.30.0', 'v2.30.0-Beta.1', 'v2.30.0-rc.1', 'v2.30.0-beta.1 ', 'beta-2.29.0-31-Dec-1306'): assert not S.parse(bad), bad
T = ['v2.28.0', 'v2.29.0', 'v2.30.0-beta.1', 'v2.30.0-beta.9', 'v2.30.0-beta.10', 'v2.30.0-dev.3', 'something-else']
assert S.next_tag('beta', '2.30.0', T) == 'v2.30.0-beta.11'   # 10 is after 9
assert S.next_tag('dev', '2.30.0', T) == 'v2.30.0-dev.4'
assert S.next_tag('beta', '2.31.0', T) == 'v2.31.0-beta.1' and S.next_tag('dev', '2.30.0', []) == 'v2.30.0-dev.1'
assert 'past the last release' in stops(S.next_tag, 'beta', '2.29.0', T)
assert 'already builds towards' in stops(S.next_tag, 'beta', '2.29.1', T)
assert 'plain version' in stops(S.next_tag, 'beta', '2.30.0-beta.2', T)
assert S.latest_beta('2.30.0', T) == 'v2.30.0-beta.10' and 'No beta' in stops(S.latest_beta, '2.31.0', T)
assert [S.raised('2.30.4', p) for p in ('major', 'minor', 'patch')] == ['3.0.0', '2.31.0', '2.30.5']

with tempfile.TemporaryDirectory() as d:
    d = pathlib.Path(d); r = d / 'repo'; tools = d / 'tools'; tools.mkdir(); (d / 'key').write_text('')
    env = {**os.environ, 'PATH': f"{tools}:{os.environ['PATH']}", 'BETA_KEY': str(d / 'key'), 'GIT_CONFIG_GLOBAL': str(d / 'none'), 'GIT_CONFIG_NOSYSTEM': '1',
           **{f'GIT_{w}_{k}': v for w in ('AUTHOR', 'COMMITTER') for k, v in (('NAME', 'Test'), ('EMAIL', 'test@example.invalid'))}}
    env.pop('SHIP_TO', None); env['SHIP_WAIT'] = '5'
    def sh(*a, cwd=r): return subprocess.run(a, cwd=cwd, env=env, check=True, text=True, capture_output=True).stdout.strip()
    def ship(*a, **e): p = subprocess.run(['python3', 'ship.py', *a], cwd=r, env={**env, **e}, text=True, capture_output=True); return p.returncode, p.stdout + p.stderr
    def tool(name, text): (tools / name).write_text('#!/bin/bash\n' + text); (tools / name).chmod(0o755)
    def commit(text): (r / 'app').write_text(text); sh('git', 'add', '-A'); sh('git', 'commit', '-qm', text)
    tags = lambda: sorted(l.split('refs/tags/')[1] for l in sh('git', 'ls-remote', '--tags', 'origin').splitlines() if '^{}' not in l)
    def refuses(why, *a, **e): was = tags(); code, said = ship(*a, **e); assert code and why in said, said; assert tags() == was, 'tagged anyway'
    tool('aapt', 'cat "${@: -1}"'); tool('apksigner', f'echo "Signer #1 certificate SHA-256 digest: {S.SIGNED}"')
    sh('git', 'init', '-q', '--bare', '-b', 'main', str(d / 'hub.git'), cwd=d); sh('git', 'init', '-q', '-b', 'main', str(r), cwd=d); sh('git', 'remote', 'add', 'origin', str(d / 'hub.git'))
    (r / 'ship.py').write_text((root / 'ship.py').read_text()); (r / '.gitignore').write_text('dist/\n'); (r / 'version.json').write_text('{"name": "2.30.0", "code": 44}\n'); (r / 'test').mkdir()
    (r / 'test/run.sh').write_text('[ -z "${FAIL:-}" ] || exit 1\nmkdir -p dist; n=Beta; [ $1 = dev ] && n=Dev\necho "package: name=\'app.servings.$1\' versionCode=\'1\' versionName=\'${SAYS:-$BUILD_VERSION}\'" > dist/Lungebox-$n.apk\n[ -z "${EDIT:-}" ] || echo x >> app\n')
    commit('one'); sh('git', 'tag', 'v2.29.0'); sh('git', 'push', '-q', 'origin', 'main', 'v2.29.0')

    # GitHub: when an ask/ branch arrives, check it out elsewhere, answer it, and delete the branch
    hook = d / 'hub.git/hooks/post-receive'
    hook.write_text(f'''#!/bin/bash
unset GIT_DIR GIT_QUARANTINE_PATH
while read old new ref; do case $ref in refs/heads/ask/*) if [ $new != 0000000000000000000000000000000000000000 ]; then
rm -rf {d}/job; git clone -q {d}/hub.git {d}/job; cd {d}/job; git checkout -q $new; python3 ship.py answer ${{ref#refs/heads/ask/}} >> {d}/log 2>&1; git push -q origin :$ref; fi;; esac; done
'''); hook.chmod(0o755)
    def asks(what, why): was = tags(); (d / 'log').write_text(''); sh('git', 'push', '-q', 'origin', f'HEAD:refs/heads/ask/{what}'); assert why in (d / 'log').read_text(), (d / 'log').read_text(); assert tags() == was and 'ask/' not in sh('git', 'ls-remote', '--heads', 'origin')
    commit('two'); refuses("isn't on main", 'beta')
    assert ship('dev')[0] == 0 and tags() == ['v2.29.0', 'v2.30.0-dev.1']; refuses('already v2.30.0-dev.1', 'dev')
    asks('tag/v2.30.0', 'would be a release'); asks('tag/v2.30.0-beta.1', "isn't on main"); asks('tag/v2.30.0-dev.7', 'The next one is v2.30.0-dev.2'); asks('tag/v9', 'be asked for')
    sh('git', 'push', '-q', 'origin', 'main'); refuses('No beta', 'release', '--publish')
    refuses('test or the build failed', 'beta', FAIL='1'); refuses('The app says', 'beta', SAYS='2.29.0'); refuses('signing key', 'beta', BETA_KEY=str(d / 'gone'))
    refuses('code changed', 'beta', EDIT='1'); refuses('uncommitted', 'beta'); sh('git', 'checkout', '-q', 'app')
    tool('apksigner', 'echo "Signer #1 certificate SHA-256 digest: abc"'); refuses('different key', 'beta'); tool('apksigner', f'echo "Signer #1 certificate SHA-256 digest: {S.SIGNED}"')
    code, said = ship('beta'); assert code == 0 and (r / 'dist/Lungebox-2.30.0-beta.1.apk').exists() and 'v2.30.0-beta.1' in tags(), said
    commit('three'); sh('git', 'push', '-q', 'origin', 'main'); refuses('latest beta', 'release', '--publish'); assert ship('beta')[0] == 0 and 'v2.30.0-beta.2' in tags()
    refuses('version.json says', 'check-release', 'v2.31.0'); assert ship('check-release', 'v2.30.0')[0] == 0; asks('tag/v2.30.0', 'would be a release')
    was = tags(); code, said = ship('release'); assert code == 0 and 'Nothing has been published' in said and tags() == was
    refuses('', 'next'); assert ship('release', '--publish')[0] == 0 and 'v2.30.0' in tags(); refuses('past the last release', 'beta'); refuses('', 'release', '--publish'); refuses('', 'v2.31.0')
    assert ship('next')[0] == 0 and json.loads((r / 'version.json').read_text()) == {'name': '2.31.0', 'code': 45}
    old = {**env, 'GIT_COMMITTER_DATE': '2020-01-01T00:00:00Z'}   # tidy: merged and old goes; unmerged, recent, or only just started stays
    sh('git', 'checkout', '-q', 'version.json')
    for name, when, merged in (('done', old, True), ('fresh', env, True), ('unfinished', old, False)):
        sh('git', 'checkout', '-qb', name); (r / name).write_text(name); sh('git', 'add', '-A'); subprocess.run(['git', 'commit', '-qm', name], cwd=r, env=when, check=True); sh('git', 'push', '-q', 'origin', name); sh('git', 'checkout', '-q', 'main')
        if merged: sh('git', 'merge', '-q', '--no-ff', '--no-edit', name)
    sh('git', 'push', '-q', 'origin', 'main', 'main:started'); assert ship('tidy')[0] == 0
    assert sorted(l.split('refs/heads/')[1] for l in sh('git', 'ls-remote', '--heads', 'origin').splitlines()) == ['fresh', 'main', 'started', 'unfinished']
print('shipping ok')
