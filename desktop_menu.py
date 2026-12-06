#!/usr/bin/env python3
"""Run the shared Dirt&Guns menu in a desktop window and start the native mine."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
from secrets import compare_digest, token_hex
import shutil
import subprocess
import sys
from threading import Lock, Thread
from urllib.parse import urlsplit
import webbrowser

from lan_rooms import FILES, THREE_FILES

MENU_ROOT = Path(__file__).resolve().parent
GAME_ROOT = MENU_ROOT.parent
MENU_FILES = {
    path: name for path, name in FILES.items()
    if path in {"/", "/index.html", "/favicon.png", "/player-profile.js", "/lan-client.js", "/coop.js"}
    or path.startswith("/menu-")
}
MENU_FILES.update({"/" + path: path for path in THREE_FILES})


class DesktopSession(ThreadingHTTPServer):
    def __init__(self):
        super().__init__(("127.0.0.1", 0), DesktopHandler)
        self.origin = f"127.0.0.1:{self.server_port}"
        self.token = token_hex(24)
        self.menu_opened = False
        self.mine = Lock()

    def menu_document(self):
        has_save = (GAME_ROOT / "checkpoint.json").is_file()
        marker = f'<meta name="dirtguns-desktop" content="{self.token}" data-continue="{int(has_save)}">'
        return (MENU_ROOT / "index.html").read_text(encoding="utf-8").replace(
            '<html lang="en">','<html lang="en" data-desktop>',1
        ).replace("<head>","<head>\n    "+marker,1).encode()

    def play(self):
        if not self.mine.acquire(blocking=False):
            return {"error":"The mine is already open."}, 409
        try:
            result = subprocess.run([sys.executable,str(GAME_ROOT / "main.py")],
                                    cwd=GAME_ROOT,start_new_session=True,check=False)
            if result.returncode:
                return {"error":"The mine closed with an error. Check the desktop log and try again."}, 500
            return {"closed":True}, 200
        except OSError:
            return {"error":"Couldn't start the native mine."}, 500
        finally:
            self.mine.release()


class DesktopHandler(BaseHTTPRequestHandler):
    def reply(self, content, mime, status=200, headers=()):
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(content)))
        self.send_header("Cache-Control","no-store")
        for name,value in headers:
            self.send_header(name,value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(content)

    def audio(self, asset, mime):
        data = asset.read_bytes()
        size = len(data)
        headers = (("Accept-Ranges","bytes"),)
        match = re.fullmatch(r"bytes=(\d{0,12})-(\d{0,12})",self.headers.get("Range",""))
        if not match or not any(match.groups()):
            self.reply(data,mime,headers=headers)
            return
        first,last = match.groups()
        if first:
            start = int(first)
            end = min(int(last),size-1) if last else size-1
        else:
            start,end = max(0,size-int(last)),size-1
        if start > end:
            self.reply(b"",mime,416,headers+(("Content-Range",f"bytes */{size}"),))
            return
        self.reply(data[start:end+1],mime,206,headers+(("Content-Range",f"bytes {start}-{end}/{size}"),))

    def do_GET(self):
        if self.headers.get("Host") != self.server.origin:
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path not in MENU_FILES:
            self.send_error(404)
        elif MENU_FILES[path] == "index.html":
            self.server.menu_opened = True
            self.reply(self.server.menu_document(),"text/html; charset=utf-8")
        else:
            asset = MENU_ROOT / MENU_FILES[path]
            mime = mimetypes.guess_type(asset)[0] or "application/octet-stream"
            if mime.startswith("audio/"):
                self.audio(asset,mime)
            else:
                self.reply(asset.read_bytes(),mime)

    do_HEAD = do_GET

    def do_POST(self):
        if self.headers.get("Host") != self.server.origin or not compare_digest(
            self.headers.get("X-DirtGuns-Desktop","").encode(), self.server.token.encode()
        ):
            self.send_error(403)
            return
        if self.path == "/desktop/play":
            result, status = self.server.play()
        elif self.path == "/desktop/quit":
            self.reply(b'{"closed":true}',"application/json")
            self.server.shutdown()
            return
        else:
            self.send_error(404)
            return
        self.reply(json.dumps(result).encode(),"application/json",status)

    def log_message(self, format, *args):
        pass


def main():
    with DesktopSession() as session:
        url = f"http://{session.origin}/"
        qml = shutil.which("qml")
        if not qml:
            kde_qml = Path("/usr/lib/qt6/bin/qml")
            qml = str(kde_qml) if kde_qml.is_file() else None
        window = None
        if qml:
            try:
                window = subprocess.Popen([qml,str(MENU_ROOT / "desktop-menu.qml"),"--",url])
            except OSError:
                pass

        def open_browser():
            if not webbrowser.open_new(url):
                print(f"Open {url} to start Dirt&Guns.",flush=True)

        if window:
            def watch_window():
                window.wait()
                if session.menu_opened:
                    session.shutdown()
                else:
                    open_browser()
            Thread(target=watch_window,daemon=True).start()
        else:
            open_browser()

        try:
            session.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if window and window.poll() is None:
                try:
                    window.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    window.terminate()
                    window.wait()


if __name__ == "__main__":
    main()
