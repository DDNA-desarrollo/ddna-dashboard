#!/usr/bin/env python3
"""GitHub runner sender for a forced-command Dashboard-only SSH key."""
import os
from pathlib import Path
import re
import subprocess


def main():
    command = os.environ['PIPELINE_COMMAND']
    revision = os.environ.get('PIPELINE_REVISION', '')
    if command not in ('qa', 'promote', 'rollback'):
        raise ValueError('Invalid pipeline command')
    if command == 'rollback':
        if revision:
            raise ValueError('Rollback takes no SHA')
    elif not re.fullmatch(r'[0-9a-f]{40}', revision):
        raise ValueError('Full SHA required')
    key = Path(os.environ['RUNNER_TEMP']) / 'ddna-dashboard-ci-key'
    key.write_text(os.environ['VPS_SSH_PRIVATE_KEY'] + '\n')
    key.chmod(0o600)
    try:
        remote = command + (' ' + revision if revision else '')
        subprocess.run([
            'ssh', '-F', '/dev/null', '-T', '-p', '22', '-i', str(key), '-o', 'IdentitiesOnly=yes',
            '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
            '-o', 'UserKnownHostsFile=' + str(Path(__file__).with_name('known_hosts')),
            '-o', 'ConnectTimeout=15', 'deploy@179.199.132.207', remote,
        ], check=True, timeout=2600)
    finally:
        key.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
