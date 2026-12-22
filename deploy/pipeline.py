#!/usr/bin/env python3
"""VPS-only Dashboard QA/promote/rollback controller (forced SSH command).

No arbitrary paths, images, services or shell commands are accepted from SSH.
Both environments share the image ID built once for QA.
"""
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = Path('/home/deploy/ddna-infra')
REPO = Path('/home/deploy/ddna-dashboard')
STATE = ROOT / 'cicd/dashboard-pipeline'
QA = 'ddna-dashboard-qa'
PROD = 'ddna-observatorio-candidate'
SHA = re.compile(r'[0-9a-f]{40}\Z')
QA_URL = 'https://qa.ddna.com.ar/observatorio'
PROD_URL = 'https://ddna.com.ar/observatorio'
QA_ORIGIN = 'https://qa.ddna.com.ar'
PROD_ORIGIN = 'https://ddna.com.ar'


def run(*args, timeout=300, cwd=None, env=None):
    return subprocess.check_output(args, cwd=cwd, env=env, text=True,
                                   stderr=subprocess.DEVNULL, timeout=timeout).strip()


def inspect(name):
    return json.loads(run('docker', 'inspect', name))[0]


def image_revision(image):
    data = json.loads(run('docker', 'image', 'inspect', image))[0]
    return data['Config']['Labels'].get('org.opencontainers.image.revision')


def image_source(image):
    data = json.loads(run('docker', 'image', 'inspect', image))[0]
    return data['Config']['Labels'].get('org.opencontainers.image.source')


def protected_snapshot(excluded):
    ids = run('docker', 'ps', '-q').split()
    if not ids:
        raise RuntimeError('No running services')
    containers = json.loads(run('docker', 'inspect', *ids))
    return {c['Name']: (c['Id'], c['Image'], c['State']['StartedAt'])
            for c in containers if c['Name'] != '/' + excluded}


def write_json(path, data):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as stream:
        json.dump(data, stream, indent=2)
        stream.write('\n')
        stream.flush()
        os.fsync(stream.fileno())
        temporary = Path(stream.name)
    temporary.chmod(0o600)
    temporary.replace(path)


def main_tip():
    line = run('git', '-C', str(REPO), 'ls-remote', 'origin', 'refs/heads/main', timeout=30)
    return line.split()[0]


def compose_files(name):
    label = inspect(name)['Config']['Labels']['com.docker.compose.project.config_files']
    paths = [Path(p) for p in label.split(',')]
    if not paths or any(not p.is_file() or not str(p).startswith('/home/deploy/') for p in paths):
        raise RuntimeError('Invalid active Compose topology')
    return paths


def compose_apply(name, service, image):
    if service not in ('dashboard', 'dashboard_qa'):
        raise ValueError('Unapproved service')
    files = compose_files(name)
    overlay = STATE / ('compose-' + service + '.json')
    origin = PROD_ORIGIN if service == 'dashboard' else QA_ORIGIN
    write_json(overlay, {'services': {service: {'image': image, 'environment': {'APP_ORIGIN': origin}}}})
    cmd = ['docker', 'compose']
    for path in dict.fromkeys([*files, overlay]):
        cmd += ['-f', str(path)]
    run(*cmd, 'config', '--quiet', timeout=30)
    run(*cmd, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', service, timeout=180)


def wait(name, image, url, timeout=180):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            current = inspect(name)
            if current['Image'] != image or current['State']['Health']['Status'] != 'healthy':
                raise RuntimeError('Container not ready')
            bodies = {}
            for suffix in ('/', '/login', '/repositorio', '/api/health'):
                with urllib.request.urlopen(url + suffix, timeout=8) as response:
                    if response.status != 200:
                        raise RuntimeError('HTTP not ready')
                    bodies[suffix] = response.read()
            health = json.loads(bodies['/api/health'])
            if health.get('checks', {}).get('supabase') != 'connected':
                raise RuntimeError('Supabase is not connected')
            if name == QA and b'AMBIENTE QA' not in bodies['/login']:
                raise RuntimeError('QA identity missing')
            return current
        except (OSError, KeyError, ValueError, RuntimeError, subprocess.CalledProcessError):
            time.sleep(3)
    raise RuntimeError('Readiness timeout')


def metadata(container, sha, url):
    return {'sha': sha, 'image': container['Image'], 'container': container['Id'],
            'started': container['State']['StartedAt'],
            'health': container['State']['Health']['Status'], 'url': url + '/'}


def qa(revision):
    if main_tip() != revision:
        raise RuntimeError('QA only accepts current main')
    qa_env = ROOT / 'secrets/dashboard-qa.env'
    if not (ROOT / 'compose.dashboard-qa.yml').is_file() or not qa_env.is_file():
        raise RuntimeError('QA configuration missing')
    qa_keys = {line.split('=', 1)[0].strip() for line in qa_env.read_text().splitlines()
               if line and not line.startswith('#') and '=' in line}
    if qa_keys != {'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'}:
        raise RuntimeError('QA runtime contains unexpected credentials')
    if shutil.disk_usage(ROOT).free < 4 * 1024**3:
        raise RuntimeError('Require 4 GiB free')
    run('git', '-C', str(REPO), 'fetch', 'origin', 'main', timeout=90)
    if run('git', '-C', str(REPO), 'rev-parse', 'FETCH_HEAD') != revision:
        raise RuntimeError('Fetched revision drift')
    existing = None
    try:
        existing = inspect(QA)
    except subprocess.CalledProcessError:
        pass
    tag = 'ddna-dashboard:qa-' + revision
    if not image_exists(tag):
        with tempfile.TemporaryDirectory(prefix='dashboard-source-', dir=STATE) as directory:
            archive = subprocess.Popen(['git', '-C', str(REPO), 'archive', revision], stdout=subprocess.PIPE)
            subprocess.run(['tar', '-x', '-C', directory], stdin=archive.stdout, check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            archive.stdout.close()
            if archive.wait() != 0:
                raise RuntimeError('Source archive failed')
            env = os.environ.copy()
            for line in (ROOT / 'secrets/dashboard-https-build.env').read_text().splitlines():
                if line and not line.startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    if key in ('NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'):
                        env[key] = value.strip().strip('"').strip("'")
            if not all(env.get(k) for k in ('NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY')):
                raise RuntimeError('Public build environment missing')
            run('docker', 'build', '--build-arg', 'SOURCE_REVISION=' + revision,
                '--build-arg', 'NEXT_PUBLIC_BASE_PATH=/observatorio',
                '--build-arg', 'NEXT_PUBLIC_SUPABASE_URL', '--build-arg', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
                '-t', tag, directory, timeout=1800, env=env)
    image = run('docker', 'image', 'inspect', tag, '--format', '{{.Id}}')
    if image_revision(image) != revision:
        raise RuntimeError('OCI revision mismatch')
    if image_source(image) != 'https://github.com/DDNA-desarrollo/ddna-dashboard':
        raise RuntimeError('OCI source mismatch')
    previous = existing['Image'] if existing else None
    protected = protected_snapshot(QA)
    base = QA if existing else PROD
    files = compose_files(base)
    qa_compose = ROOT / 'compose.dashboard-qa.yml'
    if qa_compose not in files:
        files.append(qa_compose)
    overlay = STATE / 'compose-dashboard_qa.json'
    write_json(overlay, {'services': {'dashboard_qa': {'image': image, 'environment': {'APP_ORIGIN': QA_ORIGIN}},
                                     'dashboard': {'image': inspect(PROD)['Image']}}})
    cmd = ['docker', 'compose']
    for path in dict.fromkeys([*files, overlay]):
        cmd += ['-f', str(path)]
    run(*cmd, 'config', '--quiet', timeout=30)
    try:
        run(*cmd, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', 'dashboard_qa', timeout=180)
        current = wait(QA, image, QA_URL)
        if protected_snapshot(QA) != protected:
            raise RuntimeError('Unrelated service changed during QA deploy')
        result = metadata(current, revision, QA_URL)
        result['status'] = 'passed'
        write_json(STATE / 'qa-passed.json', result)
        return result
    except BaseException:
        if previous:
            overlay = STATE / 'compose-dashboard_qa.json'
            write_json(overlay, {'services': {'dashboard_qa': {'image': previous, 'environment': {'APP_ORIGIN': QA_ORIGIN}}}})
            run(*cmd, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', 'dashboard_qa', timeout=180)
            wait(QA, previous, QA_URL)
        raise


def image_exists(tag):
    try:
        run('docker', 'image', 'inspect', tag, '--format', '{{.Id}}')
        return True
    except subprocess.CalledProcessError:
        return False


def promote(revision):
    receipt = json.loads((STATE / 'qa-passed.json').read_text())
    source = inspect(QA)
    if receipt['status'] != 'passed' or receipt['sha'] != revision or source['Image'] != receipt['image']:
        raise RuntimeError('SHA not validated in current QA')
    run('git', '-C', str(REPO), 'fetch', 'origin', 'main', timeout=90)
    if subprocess.run(['git', '-C', str(REPO), 'merge-base', '--is-ancestor',
                       revision, 'FETCH_HEAD'], stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL).returncode != 0:
        raise RuntimeError('QA revision is not integrated in main')
    if image_revision(source['Image']) != revision:
        raise RuntimeError('QA OCI revision mismatch')
    if image_source(source['Image']) != 'https://github.com/DDNA-desarrollo/ddna-dashboard':
        raise RuntimeError('QA OCI source mismatch')
    wait(QA, source['Image'], QA_URL)
    old = inspect(PROD)
    protected = protected_snapshot(PROD)
    before = metadata(old, image_revision(old['Image']), PROD_URL)
    image = source['Image']
    if old['Image'] == image:
        return {'status': 'already-running', 'qa': receipt, 'production': before}
    archive = STATE / ('previous-' + old['Image'].split(':')[1] + '.tar')
    if not archive.exists():
        if shutil.disk_usage(ROOT).free < 4 * 1024**3:
            raise RuntimeError('Require 4 GiB free for rollback archive')
        temporary = archive.with_suffix('.tar.partial')
        try:
            with temporary.open('wb') as destination:
                subprocess.run(['docker', 'save', old['Image']], stdout=destination, check=True,
                               stderr=subprocess.DEVNULL, timeout=600)
                destination.flush()
                os.fsync(destination.fileno())
            temporary.chmod(0o600)
            temporary.replace(archive)
        finally:
            temporary.unlink(missing_ok=True)
    changed = False
    try:
        changed = True
        compose_apply(PROD, 'dashboard', image)
        current = wait(PROD, image, PROD_URL)
        if protected_snapshot(PROD) != protected:
            raise RuntimeError('Unrelated service changed during promotion')
        result = {'status': 'passed', 'qa': receipt,
                  'production': metadata(current, revision, PROD_URL), 'previous': before}
        write_json(STATE / 'production-latest.json', result)
        return result
    except BaseException:
        if changed:
            compose_apply(PROD, 'dashboard', old['Image'])
            wait(PROD, old['Image'], PROD_URL)
        raise


def rollback_production():
    record = json.loads((STATE / 'production-latest.json').read_text())
    old = inspect(PROD)
    if old['Image'] != record['production']['image']:
        raise RuntimeError('Out-of-order rollback refused')
    previous = record['previous']['image']
    if not image_exists(previous):
        archive = STATE / ('previous-' + previous.split(':')[1] + '.tar')
        run('docker', 'load', '-i', str(archive), timeout=600)
    compose_apply(PROD, 'dashboard', previous)
    restored = wait(PROD, previous, PROD_URL)
    result = {'status': 'rolled-back', 'production': metadata(restored, image_revision(previous), PROD_URL)}
    write_json(STATE / 'rollback-latest.json', result)
    return result


if __name__ == '__main__':
    os.umask(0o077)
    if 'SSH_ORIGINAL_COMMAND' in os.environ:
        if len(sys.argv) != 2 or sys.argv[1] not in ('qa', 'promote,rollback'):
            raise SystemExit('Invalid forced command policy')
        allowed = set(sys.argv[1].split(','))
        command = os.environ['SSH_ORIGINAL_COMMAND']
    else:
        allowed = {'qa', 'promote', 'rollback'}
        command = ' '.join(sys.argv[1:])
    match = re.fullmatch(r'(qa|promote) ([0-9a-f]{40})|rollback', command)
    action = match[1] if match and match[1] else 'rollback'
    if not match or action not in allowed:
        raise SystemExit('Invalid deploy command')
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (ROOT / 'cicd/deploy.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            result = qa(match[2]) if match[1] == 'qa' else promote(match[2]) if match[1] == 'promote' else rollback_production()
            print(json.dumps(result))
        except BaseException as error:
            print('Dashboard pipeline failed: ' + type(error).__name__, file=sys.stderr)
            raise SystemExit(1)
