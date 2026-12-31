"""Makes a build and tags it. The only way tags are made: nobody types a version.
   python3 ship.py dev                 the next v2.30.0-dev.N, from any branch, after the logic tests
   python3 ship.py beta                the next v2.30.0-beta.N, from main, after every test
   python3 ship.py release             checks the latest beta could be released as v2.30.0, and stops there
   python3 ship.py release --publish   tags it, and GitHub publishes the website and the Android app. Only when Oliver has said yes
   python3 ship.py next [major|minor|patch]   after a release: raises version.json to the version worked on next
version.json holds the version being worked towards; the numbers after it are counted from the tags on GitHub.
Finished apps go to dist/, or to the folder named by SHIP_TO. BETA_KEY says where the signing key for dev and beta is."""
import json, os, pathlib, re, shutil, subprocess, sys
root = pathlib.Path(__file__).resolve().parent
KINDS = {'dev': dict(package='app.servings.dev', apk='Lungebox-Dev.apk', tests='quick'),
         'beta': dict(package='app.servings.beta', apk='Lungebox-Beta.apk', tests='all')}
SIGNED = 'cbec32fa0675c155485180972175c9cd788e56200e0061ecffa37a53f3cc7cf0'   # the key both are signed with. An app signed with any other wouldn't install over the last

class Stop(Exception): pass
def need(ok, why):
    if not ok: raise Stop(why)

# --- the rules, with nothing but text and numbers in them (test/shipping.py)
def parse(tag):
    """v2.30.0-beta.2 → ((2, 30, 0), 'beta', 2). None for anything that isn't exactly one of our names."""
    m = re.fullmatch(r'v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(dev|beta)\.([1-9]\d*))?', tag)
    return m and (tuple(int(x) for x in m.group(1, 2, 3)), m.group(4) or 'release', int(m.group(5) or 0))

def target(version, tags):
    """The version being worked towards, which has to be past every release."""
    at = parse('v' + version); need(at and at[1] == 'release', f'version.json says {version}, which is not a plain version such as 2.30.0.')
    out = [t[0] for t in map(parse, tags) if t and t[1] == 'release']
    need(not out or at[0] > max(out), f"{version} isn't past the last release, {'.'.join(map(str, max(out or [(0,)])))}. Run: python3 ship.py next")
    ahead = [t[0] for t in map(parse, tags) if t and t[0] > at[0]]
    need(not ahead, f"There are already builds towards {'.'.join(map(str, max(ahead or [(0,)])))}, which is past {version}.")
    return at[0]

def next_tag(kind, version, tags):
    v = target(version, tags); n = max([t[2] for t in map(parse, tags) if t and t[:2] == (v, kind)], default=0) + 1
    return f'v{version}-{kind}.{n}'

def latest_beta(version, tags):
    v = target(version, tags); found = [(t[2], tag) for tag in tags if (t := parse(tag)) and t[:2] == (v, 'beta')]
    need(found, f'No beta of {version} has been made yet.'); return max(found)[1]

def raised(version, part):
    a, b, c = parse('v' + version)[0]; return {'major': f'{a + 1}.0.0', 'minor': f'{a}.{b + 1}.0', 'patch': f'{a}.{b}.{c + 1}'}[part]

# --- git, the build and the tag
def run(*a, **k): return subprocess.run([str(x) for x in a], cwd=root, check=True, text=True, stdout=subprocess.PIPE, **k).stdout.strip()
def ok(*a): return subprocess.run([str(x) for x in a], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
def version(): return json.loads((root / 'version.json').read_text())

def state():
    """The tags on GitHub and the commit here. Local tags are never trusted."""
    need(not run('git', 'status', '--porcelain'), 'There are uncommitted changes. Commit them first.')
    run('git', 'fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main')
    tags = {}
    for line in run('git', 'ls-remote', '--tags', 'origin').splitlines():
        sha, ref = line.split('\t'); name = ref.removeprefix('refs/tags/')
        if name.endswith('^{}'): tags[name[:-3]] = sha   # what an annotated tag points at, listed after the tag itself
        else: tags[name] = sha
    return tags, run('git', 'rev-parse', 'HEAD')

def on_main(sha): return ok('git', 'merge-base', '--is-ancestor', sha, 'origin/main')

def push_tag(tag, sha, note):
    local = ok('git', 'rev-parse', '--verify', f'refs/tags/{tag}')
    need(not local, f'{tag} exists here but not on GitHub. Someone made it by hand: look at it, then remove it with git tag -d {tag}')
    run('git', 'tag', '-a', tag, sha, '-m', note)
    try: run('git', 'push', '--quiet', 'origin', f'refs/tags/{tag}')   # GitHub refuses a tag that's already there
    except subprocess.CalledProcessError: run('git', 'tag', '-d', tag); raise Stop(f'GitHub refused {tag}, so nothing was tagged.')

def check_apk(apk, kind, name):
    """The finished file says what the tag will say."""
    k = KINDS[kind]; m = re.search(r"package: name='([^']*)' versionCode='(\d+)' versionName='([^']*)'", run('aapt', 'dump', 'badging', apk)); need(m, 'The app has no version in it.')
    need(m[1] == k['package'] and m[3] == name, f'The app says it is {m[1]} {m[3]}, not {k["package"]} {name}.')
    signed = re.search(r'SHA-256 digest: (\w+)', run('apksigner', 'verify', '--print-certs', apk, stderr=subprocess.DEVNULL))[1]
    need(signed == SIGNED, "The app is signed with a different key, so it wouldn't install over the last one.")
    return m[2]

def build(kind):
    k = KINDS[kind]; tags, sha = state(); tag = next_tag(kind, version()['name'], tags); name = tag[1:]
    if kind == 'beta': need(on_main(sha), "This commit isn't on main. A beta is made from main.")
    same = [t for t, s in tags.items() if s == sha and (p := parse(t)) and p[1] == kind]; need(not same, f'This commit is already {", ".join(same)}.')
    need(pathlib.Path(os.environ.get('BETA_KEY', root / 'beta.keystore')).exists(), 'The signing key is missing. Set BETA_KEY to where it is kept.')
    print(f'Testing and building {name}', flush=True)
    done = subprocess.run(['bash', 'test/run.sh', kind, k['tests']], cwd=root, env={**os.environ, 'BUILD_VERSION': name, 'TZ': 'Australia/Brisbane'})
    need(done.returncode == 0, 'A test or the build failed, so nothing was tagged.')
    code = check_apk(root / 'dist' / k['apk'], kind, name)
    need(run('git', 'rev-parse', 'HEAD') == sha and not run('git', 'status', '--porcelain'), 'The code changed while it was being tested, so nothing was tagged.')
    out = pathlib.Path(os.environ.get('SHIP_TO', root / 'dist')) / f'Lungebox-{name}.apk'; need(not out.exists(), f'{out} is already there.')
    push_tag(tag, sha, f'Lungebox {name}, version code {code}'); shutil.copyfile(root / 'dist' / k['apk'], out)
    print(f'{tag} is commit {sha[:7]}\n{out}')

def release(publish):
    tags, sha = state(); v = version()['name']; beta = latest_beta(v, tags)
    need(tags[beta] == sha, f'What is released is the latest beta, {beta} ({tags[beta][:7]}), and this is {sha[:7]}. Check that commit out, or make a new beta.')
    need(on_main(sha), "This commit isn't on main.")
    if not publish: return print(f'{beta} ({sha[:7]}) can be released as v{v}. Nothing has been published. With a yes from Oliver, run: python3 ship.py release --publish')
    push_tag(f'v{v}', sha, f'Lungebox {v}'); print(f'v{v} is tagged on {sha[:7]}. GitHub is testing it, then publishes it.')

def bump(part):
    tags, _ = state(); now = version(); need(f"v{now['name']}" in tags, f"{now['name']} hasn't been released yet, so there is nothing to raise.")
    new = {'name': raised(now['name'], part), 'code': now['code'] + 1}
    (root / 'version.json').write_text(json.dumps(new) + '\n'); print(f"version.json now says {new['name']}. Commit it.")

def main(a):
    if a in (['dev'], ['beta']): build(a[0])
    elif a in (['release'], ['release', '--publish']): release(len(a) == 2)
    elif a[:1] == ['next'] and (a[1:] or ['minor']) in (['major'], ['minor'], ['patch']): bump((a[1:] or ['minor'])[0])
    else: sys.exit(__doc__)
if __name__ == '__main__':
    try: main(sys.argv[1:])
    except Stop as e: sys.exit(f'Stopped: {e}')
    except subprocess.CalledProcessError as e: sys.exit(f"Stopped: {' '.join(e.cmd[:3])} failed.")
