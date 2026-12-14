QUEUE POSTER - SERVER (keeper)  v3.0

What it is
A tiny helper that runs on this computer only (127.0.0.1). It never opens Chrome or a profile. Your own Chrome,
with the extension installed, connects to it. That keeps the extension awake, and the server asks for a "refresh"
when an x.com tab was put to sleep by Chrome. The extension works fine without it.

One-time setup (this is what makes the "Start server" button work)
Chrome cannot start a program by itself. Setup registers a small helper for the extension, for your Windows user
only (no admin needed). You do it once.
1. Install Python 3 for your user only (python.org, tick "Install for me only").
2. Load the extension: chrome://extensions -> Developer mode -> Load unpacked -> the queue-poster folder.
3. Double-click setup-server.bat in this folder. It finds the extension by itself.
   (If it asks for an ID: copy it from chrome://extensions, under Queue Poster.)
4. Keep the queue-poster and queue-poster-keeper folders where they are. If you move them, run setup again.

Daily use
- Click the extension icon -> "Start server". The button disappears while it runs; the light at the bottom
  shows "Server running" (green) or "Server stopped". "Stop" is next to the light.
- The same helper saves your AI prompts to prompts.json in the queue-poster folder each time you press Save.
- Also: chrome://settings/performance -> add x.com to "Always keep these sites active".

Working on another Windows desktop (Task View)
Chrome treats a window on another virtual desktop as hidden and pauses its pages. To let posting run there:
1. In Chrome open chrome://flags/#calculate-native-win-occlusion, set it to Disabled, press Relaunch.
2. In the Publishing tab keep "If Chrome hides my X tab" on "Post in it anyway" and "If the X page stalls" on
   "Wait and retry quietly". (The other choices bring X to the front, which makes your screen jump to its desktop.)
3. Leave the keeper running and keep x.com in chrome://settings/performance -> "Always keep these sites active".

Control: stop, pause, start with Windows (new in 3.0)
- Stop for good:  "Stop" in the panel, or double-click stop-keeper.bat (works even if Chrome is closed).
  A Stop is final: the watchdog does NOT restart it. Only a crash is restarted (waits 2, 4, 8 ... 60 s between tries).
- Pause:  pause-keeper.bat (asks nothing; default 60 min, or run:  pause-keeper.bat 30)  /  resume-keeper.bat.
  While paused the keeper sends no refreshes, does not keep the PC awake and shows no warnings. A restart ends a pause.
- Status page: http://127.0.0.1:8765/status (or status-keeper.bat). Shows state and recent events, and has buttons for
  Pause, Resume, Stop and the options below. Only this computer can open it.
- Start with Windows (your user only, no admin): startup-on.bat / startup-off.bat, or the checkbox on the status page.
  (python nqp_keeper.py --startup task  uses Task Scheduler instead; Windows may ask for admin for that, so it is optional.)
- Keep the PC awake while the extension is connected (off by default) and Windows notifications (on by default): both are
  checkboxes on the status page. Settings are kept in nqp_keeper.json.
- Log: nqp_keeper.log (capped at 512 KB, one old copy kept). Start-up errors: nqp_keeper.start.log.
- remove-server-setup.bat now also stops the keeper and removes "start with Windows".

Not in the keeper (needs the extension to send it data, so it is not part of a keeper-only update): queue backups and
the "check before each post" readiness test.

Other files
- remove-server-setup.bat  undoes the setup.
- start-keeper.bat         runs the server by hand in a window (not needed normally).
Command line: python nqp_keeper.py --help   (--stop --pause [MIN] --resume --status --startup on|off|task --port 8765 --refresh-min N)
