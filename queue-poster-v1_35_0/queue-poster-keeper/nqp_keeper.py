#!/usr/bin/env python3
"""
Queue Poster - keeper  v3.0
===========================
A small local helper (Python 3.8+, standard library only, no admin rights, no pip).

What it is
  A server on 127.0.0.1 (this computer only). It NEVER starts Chrome, never opens a window and never touches a
  Chrome profile. The extension, running in YOUR own Chrome profile, connects to it (a 20 second "long poll").
  That steady traffic keeps the extension's background worker awake, and the keeper answers each poll with a
  "refresh" request when a sleeping x.com tab needs waking. The extension works fine without the keeper.

New in 3.0 (everything is under your control, and every automatic part has an off switch)
  - Stop / Pause / Resume from: the extension panel (Stop), the status page http://127.0.0.1:8765/status,
    or the .bat files (stop-keeper.bat, pause-keeper.bat, resume-keeper.bat).
  - Watchdog: if the keeper CRASHES it is restarted (with a growing delay). A deliberate Stop is never undone.
  - Start with Windows (your user only, no admin): startup-on.bat / startup-off.bat or the status page.
  - Optional keep-awake (the PC will not go to sleep while the keeper runs, not paused, extension connected).
  - Optional Windows notifications, a size-capped log file and a "recent events" list on the status page.

Command line (see README.txt):  python nqp_keeper.py --help
"""
import argparse, collections, html, json, os, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import urllib.request

VERSION = '3.0'
HERE = os.path.dirname(os.path.abspath(__file__))
CFG_PATH = os.path.join(HERE, 'nqp_keeper.json')
LOG_PATH = os.path.join(HERE, 'nqp_keeper.log')
STOP_FLAG = os.path.join(HERE, 'nqp_keeper.stop')     # written by "stop": tells the watchdog not to restart
LOG_MAX = 512 * 1024
HOLD = 20            # seconds a poll waits before answering "nothing to do"
GONE = 45            # seconds without a poll = extension not connected
MIN_GAP = 60         # never send two automatic refreshes closer than this (seconds)
EXIT_BUSY = 3        # the port is already in use (keeper already running): the watchdog must not loop
WIN = os.name == 'nt'
DEFAULTS = {'keepAwake': False, 'notify': True, 'refreshMin': 0}
EVENTS = collections.deque(maxlen=100)
_log_lock = threading.Lock()
CFG = dict(DEFAULTS)


# ---------------------------------------------------------------- log / config
def log(*a):
    line = time.strftime('%H:%M:%S') + ' ' + ' '.join(str(x) for x in a)
    EVENTS.append(time.strftime('%Y-%m-%d ') + line)
    with _log_lock:
        try:
            if os.path.exists(LOG_PATH) and os.path.getsize(LOG_PATH) > LOG_MAX:      # size cap: keep one old copy
                try:
                    os.replace(LOG_PATH, LOG_PATH + '.1')
                except OSError:
                    pass
            with open(LOG_PATH, 'a', encoding='utf-8') as f:
                f.write(time.strftime('%Y-%m-%d ') + line + '\n')
        except OSError:
            pass
        try:
            if sys.stdout and sys.stdout.isatty():                                    # by hand in a window
                print(line, flush=True)
        except Exception:
            pass


def load_cfg():
    c = dict(DEFAULTS)
    try:
        with open(CFG_PATH, encoding='utf-8') as f:
            j = json.load(f)
        if isinstance(j, dict):
            if isinstance(j.get('keepAwake'), bool): c['keepAwake'] = j['keepAwake']
            if isinstance(j.get('notify'), bool): c['notify'] = j['notify']
            if isinstance(j.get('refreshMin'), int) and 0 <= j['refreshMin'] <= 1440: c['refreshMin'] = j['refreshMin']
    except (OSError, ValueError):
        pass
    return c


def save_cfg(c):
    tmp = CFG_PATH + '.tmp'
    try:
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(c, f, indent=2)
        os.replace(tmp, CFG_PATH)
    except OSError as e:
        log('Could not save settings:', e)


# ---------------------------------------------------------------- notifications (Windows toast, no admin)
_toast_last = {}
_TOAST_PS = r'''
$t=$env:NQP_T; $m=$env:NQP_M
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType=WindowsRuntime] | Out-Null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast><visual><binding template="ToastText02"><text id="1"></text><text id="2"></text></binding></visual></toast>')
$n = $x.GetElementsByTagName('text')
$n.Item(0).AppendChild($x.CreateTextNode($t)) | Out-Null
$n.Item(1).AppendChild($x.CreateTextNode($m)) | Out-Null
$id = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).Show([Windows.UI.Notifications.ToastNotification]::new($x))
'''


def toast(key, title, msg, force=False):
    """Shows a Windows notification. Silent failure; never more than one per key per 10 minutes."""
    if not WIN or not (CFG['notify'] or force):
        return
    now = time.time()
    if now - _toast_last.get(key, 0) < 600 and not force:
        return
    _toast_last[key] = now
    try:
        env = dict(os.environ, NQP_T=title, NQP_M=msg)           # passed by environment: nothing is ever pasted into a command
        subprocess.Popen(['powershell', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', _TOAST_PS],
                         env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         creationflags=0x08000000)
    except Exception:
        pass


# ---------------------------------------------------------------- start with Windows (current user, no admin)
def startup_dir():
    ap = os.environ.get('APPDATA')
    return os.path.join(ap, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup') if ap else None


def startup_file():
    d = startup_dir()
    return os.path.join(d, 'QueuePosterKeeper.vbs') if d else None


def _pyw():
    py = sys.executable
    if WIN:
        w = os.path.join(os.path.dirname(py), 'pythonw.exe')
        if os.path.exists(w):
            return w
    return py


def startup_state():
    if not WIN:
        return {'supported': False, 'on': False, 'how': ''}
    f = startup_file()
    if f and os.path.exists(f):
        return {'supported': True, 'on': True, 'how': 'Startup folder'}
    try:
        r = subprocess.run(['schtasks', '/Query', '/TN', 'QueuePosterKeeper'], capture_output=True, timeout=10, creationflags=0x08000000)
        if r.returncode == 0:
            return {'supported': True, 'on': True, 'how': 'Task Scheduler'}
    except Exception:
        pass
    return {'supported': True, 'on': False, 'how': ''}


def startup_set(on, how='folder', port=8765):
    """Returns (ok, message). 'folder' needs no admin. 'task' (Task Scheduler) is tried only when asked for."""
    if not WIN:
        return False, 'Start with Windows only works on Windows.'
    f = startup_file()
    if not on:
        msg = []
        try:
            if f and os.path.exists(f):
                os.remove(f); msg.append('Startup entry removed')
        except OSError as e:
            return False, 'Could not remove the startup entry: %s' % e
        try:
            r = subprocess.run(['schtasks', '/Delete', '/TN', 'QueuePosterKeeper', '/F'], capture_output=True, timeout=10, creationflags=0x08000000)
            if r.returncode == 0: msg.append('scheduled task removed')
        except Exception:
            pass
        return True, (', '.join(msg) or 'Nothing was set up') + '.'
    cmd_args = '--supervised --port %d' % port
    keeper = os.path.join(HERE, 'nqp_keeper.py')
    if how == 'task':
        tr = '"%s" "%s" %s' % (_pyw(), keeper, cmd_args)
        try:
            r = subprocess.run(['schtasks', '/Create', '/TN', 'QueuePosterKeeper', '/TR', tr, '/SC', 'ONLOGON', '/RL', 'LIMITED', '/F'],
                               capture_output=True, timeout=20, creationflags=0x08000000)
        except Exception as e:
            return False, 'Task Scheduler could not be used: %s' % e
        if r.returncode == 0:
            return True, 'Scheduled task created (runs when you log in).'
        return False, 'Task Scheduler refused (it may need admin). Use the Startup folder instead.'
    if not f:
        return False, 'Could not find your Startup folder.'
    vbs = 'CreateObject("Wscript.Shell").Run """%s"" ""%s"" %s", 0, False\r\n' % (_pyw(), keeper, cmd_args)
    try:
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'w', encoding='utf-8') as fh:
            fh.write(vbs)
    except OSError as e:
        return False, 'Could not write the startup entry: %s' % e
    return True, 'The keeper will start when you log in to Windows.'


# ---------------------------------------------------------------- the keeper
class Keeper:
    def __init__(self):
        self.cv = threading.Condition()
        self.cmds = []
        self.last_poll = 0.0
        self.x = 0
        self.disc = 0
        self.connected = False
        self.last_refresh = time.time()
        self.paused_until = 0.0          # 0 = running, inf = paused until resumed
        self.started = time.time()
        self.supervised = False
        self.awake = False
        self.quit = False

    # --- pause
    def is_paused(self):
        if self.paused_until and time.time() >= self.paused_until:
            self.paused_until = 0.0
            log('Pause is over. Resumed.')
        return bool(self.paused_until)

    def pause(self, minutes):
        with self.cv:
            self.paused_until = time.time() + minutes * 60 if minutes and minutes > 0 else float('inf')
            self.cmds = []
        log('Paused' + (' for %d min.' % minutes if minutes and minutes > 0 else ' until you resume.'))
        toast('pause', 'Queue Poster keeper', 'Paused' + (' for %d min' % minutes if minutes else ' until you resume'))

    def resume(self):
        with self.cv:
            was = bool(self.paused_until)
            self.paused_until = 0.0
            self.last_refresh = time.time()
        if was:
            log('Resumed.')
            toast('resume', 'Queue Poster keeper', 'Resumed')

    # --- status
    def status(self):
        with self.cv:
            paused = self.is_paused()
            ago = time.time() - self.last_poll if self.last_poll else None
            until = self.paused_until
            return {'ok': True, 'keeper': VERSION, 'extension': bool(ago is not None and ago < GONE),
                    'xTabs': self.x, 'discarded': self.disc, 'lastPoll': None if ago is None else round(ago),
                    'paused': paused, 'pausedFor': (None if not paused or until == float('inf') else max(0, round(until - time.time()))),
                    'supervised': self.supervised, 'keepAwake': CFG['keepAwake'], 'awakeNow': self.awake,
                    'notify': CFG['notify'], 'refreshMin': CFG['refreshMin'], 'uptime': round(time.time() - self.started),
                    'startup': startup_state(), 'pid': os.getpid()}

    # --- decisions
    def _decide(self):           # called with the lock held
        if self.is_paused():
            return
        now = time.time()
        if now - self.last_refresh < MIN_GAP or 'refresh' in self.cmds:
            return
        if self.disc > 0:
            self.cmds.append('refresh'); self.last_refresh = now
            log('%d x.com tab(s) are asleep. Asking the extension to refresh.' % self.disc)
        elif CFG['refreshMin'] and now - self.last_refresh >= CFG['refreshMin'] * 60:
            self.cmds.append('refresh'); self.last_refresh = now
            log('Timed refresh (every %d min).' % CFG['refreshMin'])

    def poll(self, x, disc):
        with self.cv:
            if not self.connected:
                self.connected = True
                log('Extension connected.')
            self.x, self.disc, self.last_poll = x, disc, time.time()
            end = time.time() + HOLD
            while True:
                self._decide()
                if self.cmds or time.time() >= end or self.quit:
                    break
                self.cv.wait(1.0)
            out, self.cmds = self.cmds, []
            self.last_poll = time.time()
            return {'ok': True, 'keeper': VERSION, 'cmds': [] if self.is_paused() else out, 'paused': self.is_paused()}

    def watch(self):             # logs / notifies when the extension goes away
        while not self.quit:
            time.sleep(5)
            with self.cv:
                if self.connected and time.time() - self.last_poll > GONE:
                    self.connected = False
                    log('Extension not connected (Chrome closed, or "Use the keeper" is off).')
                    if not self.is_paused():
                        toast('gone', 'Queue Poster keeper', 'The extension is not connected. Is Chrome closed?')

    def awake_loop(self):        # keep-awake needs ONE thread that sets and later clears the state
        if not WIN:
            return
        try:
            import ctypes
            k32 = ctypes.windll.kernel32
        except Exception:
            return
        ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
        on = False
        while not self.quit:
            ago = time.time() - self.last_poll if self.last_poll else 1e9
            want = CFG['keepAwake'] and not self.is_paused() and ago < GONE
            if want != on:
                k32.SetThreadExecutionState((ES_CONTINUOUS | ES_SYSTEM_REQUIRED) if want else ES_CONTINUOUS)
                on = self.awake = want
                log('Keep-awake ' + ('ON: the PC will not sleep.' if on else 'off: the PC may sleep again.'))
            time.sleep(2)
        k32.SetThreadExecutionState(ES_CONTINUOUS)


# ---------------------------------------------------------------- web server
STATUS_HTML = r'''<!doctype html><html><head><meta charset="utf-8"><title>Queue Poster keeper</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:15px/1.5 system-ui,Segoe UI,sans-serif;margin:0;background:#0f1419;color:#e7e9ea}
main{max-width:640px;margin:0 auto;padding:20px}
h1{font-size:20px;margin:0 0 4px}.sub{color:#8b98a5;margin-bottom:16px}
.card{background:#16202a;border:1px solid #2f3b47;border-radius:12px;padding:14px 16px;margin-bottom:14px}
.state{font-size:18px;font-weight:700}.ok{color:#00ba7c}.warn{color:#ffd400}.bad{color:#f4212e}
button{font:inherit;border:0;border-radius:999px;padding:7px 16px;margin:4px 6px 0 0;cursor:pointer;background:#1d9bf0;color:#fff}
button.sec{background:#2f3b47}button.red{background:#f4212e}
label{display:block;margin:6px 0}.k{color:#8b98a5}
pre{white-space:pre-wrap;word-break:break-word;font:12px/1.5 ui-monospace,Consolas,monospace;margin:0;max-height:260px;overflow:auto}
</style></head><body><main>
<h1>Queue Poster keeper</h1><div class="sub" id="ver">...</div>
<div class="card"><div class="state" id="state">...</div><div id="detail" class="k"></div>
<div><button id="bPause" class="sec">Pause 1 hour</button><button id="bPause0" class="sec">Pause until I resume</button>
<button id="bResume">Resume</button><button id="bStop" class="red">Stop the keeper</button></div></div>
<div class="card"><b>Options</b>
<label><input type="checkbox" id="cStartup"> Start with Windows <span class="k" id="hStartup"></span></label>
<label><input type="checkbox" id="cAwake"> Keep this PC awake while the extension is connected</label>
<label><input type="checkbox" id="cNotify"> Windows notifications</label>
<label>Also refresh X tabs every <input type="number" id="nRef" min="0" max="1440" style="width:70px"> min (0 = only when a tab is asleep)</label></div>
<div class="card"><b>Recent events</b><pre id="ev"></pre></div>
</main><script>
const H={'X-NQP':'1'};const $=i=>document.getElementById(i);
async function post(p){try{await fetch(p,{method:'POST',headers:H})}catch(e){}load()}
function dur(s){s=Math.round(s);if(s<60)return s+' s';if(s<3600)return Math.round(s/60)+' min';return (s/3600).toFixed(1)+' h'}
async function load(){
 try{const j=await (await fetch('/status.json',{cache:'no-store'})).json();
  $('ver').textContent='keeper '+j.keeper+(j.supervised?' · watchdog on':' · no watchdog')+' · running '+dur(j.uptime);
  const s=$('state');
  if(j.paused){s.textContent='Paused'+(j.pausedFor!=null?' ('+dur(j.pausedFor)+' left)':'');s.className='state warn'}
  else if(j.extension){s.textContent='Running - extension connected';s.className='state ok'}
  else{s.textContent='Running - waiting for the extension';s.className='state warn'}
  $('detail').textContent='x.com tabs: '+j.xTabs+' (asleep: '+j.discarded+')'+(j.keepAwake?' · keep-awake '+(j.awakeNow?'active':'armed'):'');
  $('cStartup').checked=j.startup.on;$('cStartup').disabled=!j.startup.supported;$('hStartup').textContent=j.startup.supported?(j.startup.on?'('+j.startup.how+')':''):'(Windows only)';
  $('cAwake').checked=j.keepAwake;$('cNotify').checked=j.notify;if(document.activeElement!==$('nRef'))$('nRef').value=j.refreshMin;
  $('ev').textContent=(await (await fetch('/events',{cache:'no-store'})).json()).slice(-40).reverse().join('\n');
 }catch(e){$('state').textContent='Stopped (or not reachable)';$('state').className='state bad';$('detail').textContent='Start it from the extension panel.'}
}
$('bPause').onclick=()=>post('/pause?min=60');$('bPause0').onclick=()=>post('/pause?min=0');$('bResume').onclick=()=>post('/resume');
$('bStop').onclick=async()=>{if(confirm('Stop the keeper? It will not restart by itself.')){await post('/stop');setTimeout(load,1500)}};
$('cStartup').onchange=e=>post('/startup?on='+(e.target.checked?1:0));
$('cAwake').onchange=e=>post('/config?keepAwake='+(e.target.checked?1:0));
$('cNotify').onchange=e=>post('/config?notify='+(e.target.checked?1:0));
$('nRef').onchange=e=>post('/config?refreshMin='+encodeURIComponent(e.target.value));
load();setInterval(load,3000);
</script></body></html>'''


def serve(k, port, stop):
    own = ('http://127.0.0.1:%d' % port, 'http://localhost:%d' % port)

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, obj, code=200, ctype='application/json', raw=None):
            b = raw if raw is not None else json.dumps(obj).encode()
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def _local(self):
            host = (self.headers.get('Host') or '').split(':')[0].lower()
            return host in ('127.0.0.1', 'localhost')       # blocks DNS-rebinding tricks

        def _origin_ok(self):                               # a web page on another site is refused; the extension and our own page pass
            o = self.headers.get('Origin')
            return not o or o in own or o.startswith('chrome-extension://')

        def do_POST(self):
            if not self._local() or not self._origin_ok():
                return self._send({'error': 'forbidden'}, 403)
            # A custom header cannot be sent by an ordinary web page without a CORS preflight, which this server never allows.
            if self.headers.get('X-NQP') != '1':
                return self._send({'error': 'not found'}, 404)
            u = urlparse(self.path)
            q = parse_qs(u.query)
            v = (q.get('min') or q.get('on') or ['0'])[0]
            if u.path == '/stop':
                self._send({'ok': True, 'stopping': True})
                log('Stop requested.')
                stop.set()
            elif u.path == '/pause':
                k.pause(int(v) if v.isdigit() and int(v) <= 7 * 24 * 60 else 0)
                self._send({'ok': True})
            elif u.path == '/resume':
                k.resume()
                self._send({'ok': True})
            elif u.path == '/startup':
                ok, msg = startup_set(v == '1', port=port)
                log('Start with Windows:', msg)
                self._send({'ok': ok, 'message': msg})
            elif u.path == '/config':
                for key in ('keepAwake', 'notify'):
                    if key in q:
                        CFG[key] = q[key][0] == '1'
                if 'refreshMin' in q and q['refreshMin'][0].isdigit():
                    CFG['refreshMin'] = min(1440, int(q['refreshMin'][0]))
                save_cfg(CFG)
                log('Settings changed:', json.dumps(CFG))
                self._send({'ok': True})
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
            elif u.path == '/status.json':
                self._send(k.status())
            elif u.path == '/status':
                self._send(None, ctype='text/html; charset=utf-8', raw=STATUS_HTML.encode('utf-8'))
            elif u.path == '/events':
                self._send(list(EVENTS))
            elif u.path == '/poll':
                self._send(k.poll(num('x'), num('disc')))
            else:
                self._send({'error': 'not found'}, 404)

    try:
        srv = ThreadingHTTPServer(('127.0.0.1', port), H)
    except OSError:
        log('Port %d is already in use. Is the keeper already running? (use --port to change it)' % port)
        sys.exit(EXIT_BUSY)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log('Keeper %s listening on http://127.0.0.1:%d (this computer only). It never opens Chrome.' % (VERSION, port))
    return srv


# ---------------------------------------------------------------- run as the server itself
def run_keeper(port, refresh_min, supervised):
    global CFG
    CFG = load_cfg()
    if refresh_min is not None:
        CFG['refreshMin'] = max(0, min(1440, refresh_min))
    k = Keeper()
    k.supervised = supervised
    stop = threading.Event()
    srv = serve(k, port, stop)
    threading.Thread(target=k.watch, daemon=True).start()
    threading.Thread(target=k.awake_loop, daemon=True).start()
    log('Waiting for the extension. In its settings check "Use the keeper". Status page: http://127.0.0.1:%d/status' % port)
    toast('start', 'Queue Poster keeper', 'Started. Status page: 127.0.0.1:%d/status' % port)
    try:
        while not stop.wait(1.0):
            pass
    except KeyboardInterrupt:
        pass
    k.quit = True
    time.sleep(0.4)                      # let the "stopping" answer reach the caller
    srv.shutdown()
    log('Stopped.')
    toast('stop', 'Queue Poster keeper', 'Stopped.')
    time.sleep(0.3)
    return 0


# ---------------------------------------------------------------- watchdog: restart after a crash, never after a Stop
def supervise(port, refresh_min):
    try:
        os.remove(STOP_FLAG)             # a fresh start cancels an old stop request
    except OSError:
        pass
    log('Watchdog started (restarts the keeper after a crash; a Stop is final).')
    delay, restarts = 2, 0
    while True:
        cmd = [sys.executable, os.path.abspath(__file__), '--child', '--port', str(port)]
        if refresh_min is not None:
            cmd += ['--refresh-min', str(refresh_min)]
        kw = {'creationflags': 0x08000000} if WIN else {}
        try:
            p = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, **kw)
        except OSError as e:
            log('Could not start the keeper process:', e)
            return 1
        t0 = time.time()
        rc = None
        while rc is None:
            try:
                rc = p.wait(timeout=1)
            except subprocess.TimeoutExpired:
                if os.path.exists(STOP_FLAG):                 # stop requested: give it 4 s, then end it
                    try:
                        p.wait(timeout=4)
                    except subprocess.TimeoutExpired:
                        log('The keeper did not stop in time. Ending it.')
                        p.kill()
                    log('Watchdog: stop requested. Not restarting.')
                    return 0
                rc = None
        if rc == 0:
            log('Watchdog: the keeper was stopped on purpose. Not restarting.')
            return 0
        if rc == EXIT_BUSY:
            log('Watchdog: the port is already in use (keeper already running). Exiting.')
            return 0
        if os.path.exists(STOP_FLAG):
            return 0
        restarts += 1
        if time.time() - t0 > 300:
            delay = 2
        log('The keeper stopped unexpectedly (code %s). Restarting in %d s. (restart #%d)' % (rc, delay, restarts))
        toast('crash', 'Queue Poster keeper', 'It stopped unexpectedly and is restarting.')
        end = time.time() + delay
        while time.time() < end:
            if os.path.exists(STOP_FLAG):
                log('Watchdog: stop requested. Not restarting.')
                return 0
            time.sleep(0.5)
        delay = min(60, delay * 2)


# ---------------------------------------------------------------- command line clients
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def call(port, path, post=False, timeout=3):
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (port, path), method='POST' if post else 'GET',
                                 data=b'' if post else None, headers={'X-NQP': '1'})
    with _opener.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def up(port):
    try:
        return bool(call(port, '/ping', timeout=1.5).get('keeper'))
    except Exception:
        return False


def cli_stop(port):
    try:
        with open(STOP_FLAG, 'w') as f:
            f.write(str(time.time()))
    except OSError:
        pass
    pid = None
    try:
        pid = call(port, '/ping', timeout=1.5).get('pid')
        call(port, '/stop', post=True)
    except Exception:
        pass
    end = time.time() + 7
    while time.time() < end and up(port):
        time.sleep(0.3)
    if up(port) and isinstance(pid, int) and pid > 0:             # it answered a moment ago and will not stop: end exactly that process
        print('It did not stop by itself. Ending the keeper process (%d).' % pid)
        try:
            if WIN:
                subprocess.run(['taskkill', '/PID', str(pid), '/F'], capture_output=True, timeout=10)
            else:
                os.kill(pid, 9)
        except Exception as e:
            print('Could not end it:', e)
        time.sleep(1)
    if up(port):
        print('The keeper is STILL running. Close pythonw.exe / python.exe in Task Manager.')
        return 1
    print('Keeper stopped.' + (' It will not restart by itself.' if True else ''))
    return 0


def main():
    ap = argparse.ArgumentParser(description='Queue Poster keeper (server only, never opens Chrome)')
    ap.add_argument('--port', type=int, default=8765, help='address the extension talks to (default 8765)')
    ap.add_argument('--refresh-min', type=int, default=None, help='also ask for a refresh every N minutes (default: setting in nqp_keeper.json, 0 = only when a tab is asleep)')
    ap.add_argument('--supervised', action='store_true', help='run with the watchdog (restart after a crash)')
    ap.add_argument('--child', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--stop', action='store_true', help='stop the running keeper (and its watchdog) for good')
    ap.add_argument('--pause', nargs='?', const=0, type=int, metavar='MIN', help='pause for MIN minutes (no number = until resumed)')
    ap.add_argument('--resume', action='store_true', help='resume after a pause')
    ap.add_argument('--status', action='store_true', help='print what the keeper is doing')
    ap.add_argument('--startup', choices=['on', 'off', 'task', 'status'], help='start with Windows: on = Startup folder (no admin), task = Task Scheduler (may need admin), off')
    a = ap.parse_args()

    if a.stop:
        return cli_stop(a.port)
    if a.startup:
        if a.startup == 'status':
            s = startup_state(); print('Start with Windows:', ('ON (%s)' % s['how']) if s['on'] else 'off'); return 0
        ok, msg = startup_set(a.startup != 'off', 'task' if a.startup == 'task' else 'folder', a.port)
        print(msg)
        return 0 if ok else 1
    if a.pause is not None or a.resume or a.status:
        if not up(a.port):
            print('The keeper is not running.'); return 1
        if a.resume:
            call(a.port, '/resume', post=True); print('Resumed.')
        elif a.pause is not None:
            call(a.port, '/pause?min=%d' % a.pause, post=True); print('Paused' + (' for %d min.' % a.pause if a.pause else ' until resumed.'))
        j = call(a.port, '/status.json')
        print('Keeper %s | %s | extension %s | x.com tabs %d (asleep %d) | watchdog %s | keep-awake %s' % (
            j['keeper'], 'PAUSED' if j['paused'] else 'running', 'connected' if j['extension'] else 'not connected',
            j['xTabs'], j['discarded'], 'on' if j['supervised'] else 'off', 'on' if j['keepAwake'] else 'off'))
        print('Status page: http://127.0.0.1:%d/status' % a.port)
        return 0
    try:
        if a.supervised and not a.child:
            return supervise(a.port, a.refresh_min)
        return run_keeper(a.port, a.refresh_min, supervised=os.environ.get('NQP_SUPERVISED') == '1' or a.child)
    except SystemExit:
        raise
    except Exception:
        import traceback
        log('CRASH:', traceback.format_exc().strip().splitlines()[-1])
        raise


if __name__ == '__main__':
    sys.exit(main())
