#!/usr/bin/env python3
"""
Queue Poster - native helper
============================
Chrome cannot start a program by itself. This tiny helper is what the extension talks to through Chrome's
"native messaging". setup-server.bat registers it once (current user only, no admin). After that the
"Start server" button in the extension panel can launch the keeper, and the extension can save your AI prompts
to prompts.json in its own folder.

It only answers a few fixed requests from THIS extension (Chrome checks the extension ID in the registration):
  start         start the keeper server (no window)        stop    stop it
  savePrompts   write prompts.json in the extension folder  ping    say hello
It never runs anything else and never reads your files.
"""
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
VERSION = '1.1'
MAX_PROMPTS_BYTES = 2 * 1024 * 1024


def read_message():
    raw = sys.stdin.buffer.read(4)
    if len(raw) < 4:
        return None
    n = struct.unpack('@I', raw)[0]
    body = sys.stdin.buffer.read(n)
    return json.loads(body.decode('utf-8'))


def send(obj):
    data = json.dumps(obj).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('@I', len(data)))
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def config():
    try:
        with open(os.path.join(HERE, 'nqp_host.json'), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def ext_dir():
    d = config().get('extDir') or os.path.join(HERE, '..', 'queue-poster')
    return os.path.abspath(d)


def port_of(msg):
    p = msg.get('port')
    return p if isinstance(p, int) and 1024 <= p <= 65535 else 8765


# Talk to localhost directly, ignoring any system proxy (a proxy could otherwise swallow 127.0.0.1).
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def ask_server(port, path='/ping', post=False, timeout=1.5):
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (port, path), method='POST' if post else 'GET',
                                 data=b'' if post else None, headers={'X-NQP': '1'})
    with _opener.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def alive(port):
    try:
        return bool(ask_server(port).get('keeper'))
    except Exception:
        return False


def log_tail(path, n=600):
    try:
        with open(path, 'rb') as f:
            return f.read()[-n:].decode('utf-8', 'replace').strip()
    except OSError:
        return ''


def start(port):
    if alive(port):
        return {'ok': True, 'already': True}
    keeper = os.path.join(HERE, 'nqp_keeper.py')
    if not os.path.exists(keeper):
        return {'ok': False, 'message': 'nqp_keeper.py was not found next to the helper.'}
    py = sys.executable
    logp = os.path.join(HERE, 'nqp_keeper.start.log')      # only start-up errors; the keeper keeps its own size-capped nqp_keeper.log
    kw = {}
    if os.name == 'nt':
        pyw = os.path.join(os.path.dirname(py), 'pythonw.exe')
        if os.path.exists(pyw):
            py = pyw                                           # no console window
        kw['creationflags'] = 0x00000008 | 0x00000200          # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    else:
        kw['start_new_session'] = True
    cmd = [py, keeper, '--supervised', '--port', str(port)]      # with the watchdog (restarts after a crash, never after Stop)
    try:
        with open(logp, 'wb') as lf:
            try:
                if os.name == 'nt':                            # leave Chrome's job object if allowed, so the server outlives it
                    subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, close_fds=True,
                                     **{'creationflags': kw['creationflags'] | 0x01000000})
                else:
                    subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, close_fds=True, **kw)
            except OSError:
                subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, close_fds=True, **kw)
    except OSError as e:
        return {'ok': False, 'message': 'Could not start Python: %s' % e}
    end = time.time() + 8
    while time.time() < end:
        if alive(port):
            return {'ok': True}
        time.sleep(0.25)
    return {'ok': False, 'message': 'The server did not answer on port %d.' % port,
            'log': log_tail(logp) or log_tail(os.path.join(HERE, 'nqp_keeper.log'))}


def stop(port):
    try:                                                       # the flag also ends the watchdog if the server itself is down
        with open(os.path.join(HERE, 'nqp_keeper.stop'), 'w') as f:
            f.write(str(time.time()))
    except OSError:
        pass
    try:
        ask_server(port, '/stop', post=True, timeout=3)
    except Exception:
        pass
    end = time.time() + 4
    while time.time() < end:
        if not alive(port):
            return {'ok': True}
        time.sleep(0.2)
    return {'ok': not alive(port)}


def save_prompts(data):
    d = ext_dir()
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {'ok': False, 'message': 'The extension folder was not found: ' + d}
    if not isinstance(data, dict) or not isinstance(data.get('prompts'), list):
        return {'ok': False, 'message': 'Nothing to save.'}
    prompts = []
    for p in data['prompts']:
        if isinstance(p, dict) and isinstance(p.get('title'), str) and isinstance(p.get('text'), str):
            prompts.append({'id': str(p.get('id', '')), 'title': p['title'], 'text': p['text']})
    body = json.dumps({'promptId': str(data.get('promptId', '')), 'prompts': prompts}, ensure_ascii=False, indent=2) + '\n'
    if len(body.encode('utf-8')) > MAX_PROMPTS_BYTES:
        return {'ok': False, 'message': 'The prompts are too large to save.'}
    target = os.path.join(d, 'prompts.json')                   # the name is fixed: nothing else can be written
    tmp = target + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(body)
    os.replace(tmp, target)
    return {'ok': True, 'path': target, 'n': len(prompts)}


def handle(msg):
    cmd = msg.get('cmd') if isinstance(msg, dict) else None
    if cmd == 'ping':
        return {'ok': True, 'host': VERSION, 'extDir': ext_dir()}
    if cmd == 'start':
        return start(port_of(msg))
    if cmd == 'stop':
        return stop(port_of(msg))
    if cmd == 'savePrompts':
        return save_prompts(msg.get('data'))
    return {'ok': False, 'message': 'Unknown request.'}


def main():
    if os.name == 'nt':
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    while True:
        try:
            msg = read_message()
        except Exception:
            return
        if msg is None:
            return
        try:
            send(handle(msg))
        except Exception as e:                                 # never crash: tell the extension what went wrong
            send({'ok': False, 'message': 'Helper error: %s' % e})


if __name__ == '__main__':
    main()
