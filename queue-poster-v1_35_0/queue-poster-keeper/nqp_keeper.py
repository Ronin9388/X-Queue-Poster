#!/usr/bin/env python3
"""
Queue Poster - keeper
==========================
A small local helper (Python 3.8+, standard library only, no admin rights, no pip).

What it does
  It is only a server on 127.0.0.1 (this computer only). It NEVER starts Chrome, never opens a
  window and never touches a Chrome profile. The extension, running in YOUR own Chrome profile,
  connects to it (a 20 second "long poll"). That steady traffic keeps the extension's background
  worker awake, and the keeper answers each poll with a "refresh" request whenever one is needed:

    - an x.com tab was put to sleep by Chrome (Memory Saver)      -> refresh at once
    - optional: every N minutes (--refresh-min N)                  -> refresh on a timer

  On a refresh the extension wakes its x.com tabs in the background and stops Chrome from
  discarding them again. It does not open windows, change tabs you are using, or take focus.

The extension works fine without it. Close this window and you are back to normal behaviour.

Started from the extension panel ("Start server") it runs without a window. "Stop" in the panel (or closing this
window, if you started it by hand) ends it.
"""
import argparse, json, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

VERSION = '2.1'
HOLD = 20            # seconds a poll waits before answering "nothing to do"
GONE = 45            # seconds without a poll = extension not connected
MIN_GAP = 60         # never send two automatic refreshes closer than this (seconds)


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


class Keeper:
    def __init__(self, refresh_min):
        self.refresh_min = refresh_min
        self.cv = threading.Condition()
        self.cmds = []
        self.last_poll = 0.0
        self.x = 0
        self.disc = 0
        self.connected = False
        self.last_refresh = time.time()

    def status(self):
        with self.cv:
            ago = time.time() - self.last_poll if self.last_poll else None
            return {'ok': True, 'keeper': VERSION, 'extension': bool(ago is not None and ago < GONE),
                    'xTabs': self.x, 'discarded': self.disc, 'lastPoll': None if ago is None else round(ago)}

    def _decide(self):           # called with the lock held
        now = time.time()
        if now - self.last_refresh < MIN_GAP or 'refresh' in self.cmds:
            return
        if self.disc > 0:
            self.cmds.append('refresh'); self.last_refresh = now
            log('%d x.com tab(s) are asleep. Asking the extension to refresh.' % self.disc)
        elif self.refresh_min and now - self.last_refresh >= self.refresh_min * 60:
            self.cmds.append('refresh'); self.last_refresh = now
            log('Timed refresh (every %d min).' % self.refresh_min)

    def poll(self, x, disc):
        with self.cv:
            if not self.connected:
                self.connected = True
                log('Extension connected.')
            self.x, self.disc, self.last_poll = x, disc, time.time()
            end = time.time() + HOLD
            while True:
                self._decide()
                if self.cmds or time.time() >= end:
                    break
                self.cv.wait(1.0)
            out, self.cmds = self.cmds, []
            self.last_poll = time.time()
            return {'ok': True, 'keeper': VERSION, 'cmds': out}

    def watch(self):             # logs when the extension goes away
        while True:
            time.sleep(5)
            with self.cv:
                if self.connected and time.time() - self.last_poll > GONE:
                    self.connected = False
                    log('Extension not connected (Chrome closed, or "Use the keeper" is off).')


def serve(k, port, stop):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, obj, code=200):
            b = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def _local(self):
            host = (self.headers.get('Host') or '').split(':')[0].lower()
            return host in ('127.0.0.1', 'localhost')       # blocks DNS-rebinding tricks

        def do_POST(self):
            if not self._local():
                return self._send({'error': 'forbidden'}, 403)
            # A custom header cannot be sent by an ordinary web page without a CORS preflight, which this server never allows.
            # So only the extension (or a command line tool) can stop it.
            if urlparse(self.path).path == '/stop' and self.headers.get('X-NQP') == '1':
                self._send({'ok': True, 'stopping': True})
                log('Stop requested from the extension.')
                stop.set()
            else:
                self._send({'error': 'not found'}, 404)

        def do_GET(self):
            if not self._local():
                return self._send({'error': 'forbidden'}, 403)
            u = urlparse(self.path)
            q = parse_qs(u.query)

            def num(n):
                v = (q.get(n) or ['0'])[0]
                return min(999, int(v)) if v.isdigit() else 0
            if u.path in ('/', '/ping'):
                self._send(k.status())
            elif u.path == '/poll':
                self._send(k.poll(num('x'), num('disc')))
            else:
                self._send({'error': 'not found'}, 404)

    try:
        srv = ThreadingHTTPServer(('127.0.0.1', port), H)
    except OSError:
        log('Port %d is already in use. Is the keeper already running? (use --port to change it)' % port)
        sys.exit(1)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log('Keeper listening on http://127.0.0.1:%d (this computer only). It never opens Chrome.' % port)
    return srv


def main():
    ap = argparse.ArgumentParser(description='Queue Poster keeper (server only, never opens Chrome)')
    ap.add_argument('--port', type=int, default=8765, help='address the extension talks to (default 8765)')
    ap.add_argument('--refresh-min', type=int, default=0, help='also ask for a refresh every N minutes (default 0 = only when a tab is asleep)')
    a = ap.parse_args()
    k = Keeper(a.refresh_min)
    stop = threading.Event()
    srv = serve(k, a.port, stop)
    threading.Thread(target=k.watch, daemon=True).start()
    log('Waiting for the extension. In its settings check "Use the keeper".')
    try:
        while not stop.wait(1.0):
            pass
        time.sleep(0.3)                  # let the "stopping" answer reach the extension
        srv.shutdown()
    except KeyboardInterrupt:
        pass
    log('Stopped.')


if __name__ == '__main__':
    main()
