#!/usr/bin/env python3
"""
Queue Poster - one-time server setup
====================================
Run this ONCE (double-click setup-server.bat on Windows). No admin rights needed: it only writes to your own user
account. It registers a tiny helper so the "Start server" button in the extension panel can launch the keeper.

  python setup-server.py               set up (finds the extension ID by itself)
  python setup-server.py --id <ID>     use this extension ID (copy it from chrome://extensions)
  python setup-server.py --remove      undo everything this script did

The extension must already be loaded in Chrome (chrome://extensions -> Developer mode -> Load unpacked).
"""
import argparse
import json
import os
import re
import struct
import subprocess
import sys
from pathlib import Path

NAME = 'com.queueposter.keeper'
HERE = Path(__file__).resolve().parent
WIN = os.name == 'nt'
MAC = sys.platform == 'darwin'


def browsers():
    """(label, user-data dir, where the native-messaging registration goes: registry key on Windows, folder elsewhere)"""
    home = Path.home()
    if WIN:
        la = Path(os.environ.get('LOCALAPPDATA') or (home / 'AppData' / 'Local'))
        return [
            ('Chrome', la / 'Google/Chrome/User Data', r'Software\Google\Chrome\NativeMessagingHosts'),
            ('Edge', la / 'Microsoft/Edge/User Data', r'Software\Microsoft\Edge\NativeMessagingHosts'),
            ('Brave', la / 'BraveSoftware/Brave-Browser/User Data', r'Software\BraveSoftware\Brave-Browser\NativeMessagingHosts'),
            ('Chromium', la / 'Chromium/User Data', r'Software\Chromium\NativeMessagingHosts'),
        ]
    if MAC:
        s = home / 'Library/Application Support'
        return [(n, s / d, s / d / 'NativeMessagingHosts') for n, d in
                [('Chrome', 'Google/Chrome'), ('Edge', 'Microsoft Edge'), ('Brave', 'BraveSoftware/Brave-Browser'), ('Chromium', 'Chromium')]]
    c = home / '.config'
    return [(n, c / d, c / d / 'NativeMessagingHosts') for n, d in
            [('Chrome', 'google-chrome'), ('Edge', 'microsoft-edge'), ('Brave', 'BraveSoftware/Brave-Browser'), ('Chromium', 'chromium')]]


def same_path(a, b):
    try:
        return os.path.normcase(os.path.realpath(a)) == os.path.normcase(os.path.realpath(b))
    except OSError:
        return False


def find_ids(ext_dir):
    """Chrome records every unpacked extension (with its folder) in each profile's Preferences. Look ours up."""
    found = {}
    for label, udir, _ in browsers():
        if not udir.is_dir():
            continue
        for prof in sorted(p for p in udir.iterdir() if p.is_dir() and (p.name == 'Default' or p.name.startswith('Profile '))):
            for fn in ('Secure Preferences', 'Preferences'):
                try:
                    j = json.loads((prof / fn).read_text(encoding='utf-8'))
                except (OSError, ValueError):
                    continue
                for eid, v in ((j.get('extensions') or {}).get('settings') or {}).items():
                    path = v.get('path') if isinstance(v, dict) else None
                    if path and re.fullmatch(r'[a-p]{32}', eid) and same_path(path, ext_dir):
                        found.setdefault(eid, []).append('%s / %s' % (label, prof.name))
    return found


def write_launcher():
    py = sys.executable
    if WIN and py.lower().endswith('pythonw.exe'):
        py = py[:-11] + 'python.exe'
    host = HERE / 'nqp_host.py'
    if WIN:
        p = HERE / 'nqp_host.bat'
        p.write_text('@echo off\r\n"%s" "%s" %%*\r\n' % (py, host), encoding='utf-8')
    else:
        p = HERE / 'nqp_host.sh'
        p.write_text('#!/bin/sh\nexec "%s" "%s" "$@"\n' % (py, host), encoding='utf-8')
        p.chmod(0o755)
    return p


def self_test(launcher):
    msg = json.dumps({'cmd': 'ping'}).encode()
    try:
        r = subprocess.run([str(launcher)], input=struct.pack('@I', len(msg)) + msg, capture_output=True, timeout=20)
        n = struct.unpack('@I', r.stdout[:4])[0]
        return json.loads(r.stdout[4:4 + n].decode()).get('ok') is True
    except Exception as e:
        print('   (self-test problem: %s)' % e)
        return False


def register(manifest_path, only_existing=True):
    done = []
    for n, (label, udir, target) in enumerate(browsers()):
        if only_existing and not udir.is_dir():
            continue
        if not only_existing and n:                     # no browser folder found at all: register Chrome only
            break
        if WIN:
            import winreg
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, target + '\\' + NAME) as k:
                winreg.SetValueEx(k, '', 0, winreg.REG_SZ, str(manifest_path))
        else:
            Path(target).mkdir(parents=True, exist_ok=True)
            (Path(target) / (NAME + '.json')).write_text(manifest_path.read_text(encoding='utf-8'), encoding='utf-8')
        done.append(label)
    return done


def unregister():
    done = []
    for label, udir, target in browsers():
        if WIN:
            import winreg
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, target + '\\' + NAME)
                done.append(label)
            except OSError:
                pass
        else:
            f = Path(target) / (NAME + '.json')
            if f.exists():
                f.unlink()
                done.append(label)
    return done


def main():
    ap = argparse.ArgumentParser(description='Queue Poster one-time server setup')
    ap.add_argument('--id', action='append', default=[], help='extension ID (from chrome://extensions); repeatable')
    ap.add_argument('--ext', help='the queue-poster extension folder (default: ../queue-poster)')
    ap.add_argument('--remove', action='store_true', help='undo the setup')
    ap.add_argument('--no-prompt', action='store_true', help='never ask questions (exit with an error instead)')
    a = ap.parse_args()

    if a.remove:
        gone = unregister()
        for f in ('nqp_host.bat', 'nqp_host.sh', 'nqp_host.json', NAME + '.json'):
            try:
                (HERE / f).unlink()
            except OSError:
                pass
        print('Removed the registration' + (' (%s)' % ', '.join(gone) if gone else ' (nothing was registered)') + '.')
        return 0

    ext = Path(a.ext).resolve() if a.ext else (HERE.parent / 'queue-poster').resolve()
    if not (ext / 'manifest.json').exists():
        print('The extension folder was not found: %s\nKeep the two folders (queue-poster and queue-poster-keeper) side by side, or use --ext.' % ext)
        return 1
    print('Extension folder: %s' % ext)

    ids = [i.strip() for i in a.id if i.strip()]
    for i in ids:
        if not re.fullmatch(r'[a-p]{32}', i):
            print('"%s" is not a valid extension ID (32 letters a-p).' % i)
            return 1
    if not ids:
        found = find_ids(ext)
        for eid, where in found.items():
            print('Found the extension: %s  (%s)' % (eid, ', '.join(where)))
        ids = list(found)
    if not ids:
        print('\nCould not find the extension in Chrome. Make sure it is loaded: chrome://extensions -> Developer mode -> Load unpacked -> the queue-poster folder.')
        if a.no_prompt or not sys.stdin or not sys.stdin.isatty():
            return 1
        eid = input('Or paste the extension ID here (shown under "Queue Poster" on chrome://extensions): ').strip()
        if not re.fullmatch(r'[a-p]{32}', eid):
            print('That is not a valid ID. Nothing was changed.')
            return 1
        ids = [eid]

    launcher = write_launcher()
    (HERE / 'nqp_host.json').write_text(json.dumps({'extDir': str(ext)}, indent=2), encoding='utf-8')
    manifest = HERE / (NAME + '.json')
    manifest.write_text(json.dumps({
        'name': NAME,
        'description': 'Queue Poster: starts the keeper server and saves the AI prompts file',
        'path': str(launcher),
        'type': 'stdio',
        'allowed_origins': ['chrome-extension://%s/' % i for i in ids],
    }, indent=2), encoding='utf-8')

    ok = self_test(launcher)
    browsers_done = register(manifest) or register(manifest, only_existing=False)
    print('\nRegistered for: %s' % ', '.join(browsers_done))
    print('Helper self-test: %s' % ('OK' if ok else 'FAILED (is Python installed for this user?)'))
    print('\nDone. Open the extension panel and press "Start server". You do not need to run this again\n(unless you move the folders, or load the extension from a different folder).')
    return 0 if ok else 2


if __name__ == '__main__':
    sys.exit(main())
