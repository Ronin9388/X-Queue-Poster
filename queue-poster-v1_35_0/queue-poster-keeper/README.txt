QUEUE POSTER - SERVER (keeper)  v2.1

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

Other files
- remove-server-setup.bat  undoes the setup.
- start-keeper.bat         runs the server by hand in a window (not needed normally).
- nqp_keeper.log           what the server printed when started from the panel (for troubleshooting).
Options for by-hand use: python nqp_keeper.py --help   (--port 8765, --refresh-min N)
