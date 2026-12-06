#!/usr/bin/env python3
"""Serve Dirt&Guns and negotiate Wi-Fi rooms on a local network."""

import argparse
from dataclasses import dataclass, field
from hashlib import scrypt
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
from secrets import compare_digest, token_hex
import socket
from threading import Lock
from time import monotonic
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
THREE_FILES = (
    "vendor/three/build/three.module.min.js",
    "vendor/three/build/three.core.min.js",
    "vendor/three/examples/jsm/loaders/GLTFLoader.js",
    "vendor/three/examples/jsm/utils/BufferGeometryUtils.js",
)
FILES = {
    "/": "index.html", "/index.html": "index.html", "/play.html": "play.html",
    "/coop.js": "coop.js", "/lan-client.js": "lan-client.js", "/player-profile.js": "player-profile.js",
    "/favicon.png": "favicon.png", "/game.tar.gz": "game.tar.gz",
    "/menu-scene.js": "menu-scene.js", "/menu-room.glb": "menu-room.glb",
    "/menu-tommy.glb": "menu-tommy.glb", "/menu-shot.ogg": "menu-shot.ogg",
    "/menu-opheleia.mp3": "menu-opheleia.mp3",
    "/menu-performance.js": "menu-performance.js",
    "/menu-rig.js": "menu-rig.js", "/menu-guitar.js": "menu-guitar.js",
    **{"/" + path: path for path in THREE_FILES},
}
ROOM_LIFETIME = 90
JOIN_LIFETIME = 45


class RoomError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def password_hash(password, salt):
    return scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def text(data, key, limit):
    value = data.get(key, "")
    if not isinstance(value, str) or len(value) > limit:
        raise RoomError(400, f"Invalid {key}.")
    return value


@dataclass
class Join:
    name: str
    token: str
    expires: float
    offer: str = ""
    answer: str = ""
    connected: bool = False


@dataclass
class Room:
    name: str
    host: str
    token: str
    expires: float
    slots: int = 4
    salt: bytes = b""
    password: bytes = b""
    open: bool = True
    joins: dict[str, Join] = field(default_factory=dict)
    retries: dict[str, float] = field(default_factory=dict)

    def listing(self, identity):
        return {"id": identity, "name": self.name, "host": self.host,
                "players": 1 + sum(join.connected for join in self.joins.values()),
                "reserved": len(self.joins), "slots": self.slots,
                "locked": bool(self.password), "open": self.open}


class Directory:
    def __init__(self):
        self.rooms = {}
        self.lock = Lock()

    def request(self, method, parts, token, data, address):
        with self.lock:
            now = monotonic()
            self.expire(now)
            if not parts:
                if method == "GET":
                    return {"version": 1, "rooms": [
                        room.listing(identity) for identity, room in self.rooms.items()
                    ]}
                if method == "POST":
                    return self.create(data, now)
            if not parts:
                raise RoomError(405, "Method unavailable.")
            identity, *rest = parts
            room = self.rooms.get(identity)
            if room is None:
                raise RoomError(404, "That room is no longer open.")
            if rest == ["join"] and method == "POST":
                return self.join(room, data, now, address)
            host = compare_digest(room.token, token)
            if not rest and host and method == "DELETE":
                del self.rooms[identity]
                return {}
            if rest == ["host"] and host and method == "POST":
                return self.poll_host(room, data, now)
            if len(rest) == 2 and rest[0] == "peer":
                return self.signal(room, rest[1], method, host, token, data)
            raise RoomError(403, "Only the host can manage this room.")

    def expire(self, now):
        for identity, room in list(self.rooms.items()):
            if room.expires <= now:
                del self.rooms[identity]
                continue
            room.retries = {address: end for address, end in room.retries.items() if end > now}
            for peer, join in list(room.joins.items()):
                if not join.connected and join.expires <= now:
                    del room.joins[peer]

    def create(self, data, now):
        if len(self.rooms) >= 24:
            raise RoomError(503, "The room list is full.")
        host = text(data, "host", 20).strip()
        name = text(data, "name", 32).strip() or f"{host}'s mine"
        password = text(data, "password", 64)
        if not host:
            raise RoomError(400, "A player name is required.")
        slots = data.get("slots", 4)
        if type(slots) is not int or not 2 <= slots <= 4:
            raise RoomError(400, "Choose two to four player slots.")
        identity = token_hex(8)
        room = Room(name, host, token_hex(24), now + ROOM_LIFETIME, slots=slots,
                    open=data.get("open") is not False)
        if password:
            room.salt = bytes.fromhex(token_hex(16))
            room.password = password_hash(password, room.salt)
        self.rooms[identity] = room
        return {"id": identity, "token": room.token, "name": name, "host": host, "slots": slots}

    def join(self, room, data, now, address):
        if not room.open:
            raise RoomError(409, "That room is closed to new players.")
        if len(room.joins) >= room.slots-1:
            raise RoomError(409, "That room is full.")
        if room.retries.get(address, 0) > now:
            raise RoomError(429, "Wait a moment before trying another password.")
        if room.password:
            supplied = password_hash(text(data, "password", 64), room.salt)
            if not compare_digest(supplied, room.password):
                room.retries[address] = now + 1.5
                raise RoomError(403, "Incorrect room password.")
        name = text(data, "name", 20).strip()
        if not name:
            raise RoomError(400, "A player name is required.")
        identity = token_hex(16)
        peer = Join(name, token_hex(24), now + JOIN_LIFETIME)
        room.joins[identity] = peer
        return {"id": identity, "token": peer.token, "host": room.host}

    def poll_host(self, room, data, now):
        room.expires = now + ROOM_LIFETIME
        room.open = data.get("open") is not False
        connected = data.get("connected", [])
        if not isinstance(connected, list) or len(connected) >= room.slots:
            raise RoomError(400, "Invalid connected player list.")
        for identity, join in list(room.joins.items()):
            if identity in connected:
                join.connected = True
                join.offer = join.answer = ""
            elif join.connected or not room.open:
                del room.joins[identity]
        return {"pending": [{"id": identity, "name": join.name, "answer": join.answer}
                            for identity, join in room.joins.items() if not join.connected]}

    def signal(self, room, identity, method, host, token, data):
        peer = room.joins.get(identity)
        if peer is None:
            raise RoomError(404, "That join request expired.")
        if not host and not compare_digest(peer.token, token):
            raise RoomError(403, "This join request belongs to another player.")
        if method == "DELETE":
            del room.joins[identity]
        elif method == "GET" and not host:
            return {"offer": peer.offer}
        elif method == "POST":
            key = "offer" if host else "answer"
            value = text(data, key, 20000)
            if not value.startswith("v=0"):
                raise RoomError(400, "The browser sent invalid connection details.")
            setattr(peer, key, value)
        else:
            raise RoomError(405, "Method unavailable.")
        return {}


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def reply(self, value, status=200):
        content = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def handle_request(self):
        path = urlsplit(self.path).path
        if path in FILES and self.command in ("GET", "HEAD"):
            with (ROOT / FILES[path]).open("rb") as asset:
                self.send_response(200)
                self.send_header("Content-Type", mimetypes.guess_type(path)[0] or
                                 ("text/html; charset=utf-8" if path == "/" else "application/octet-stream"))
                self.send_header("Content-Length", str((ROOT / FILES[path]).stat().st_size))
                self.end_headers()
                if self.command == "GET":
                    while chunk := asset.read(65536):
                        self.wfile.write(chunk)
            return
        if path != "/api/rooms" and not path.startswith("/api/rooms/"):
            self.send_error(404)
            return
        try:
            token = self.headers.get("Authorization", "").removeprefix("Bearer ")
            token = token if token.isascii() and len(token) <= 48 else ""
            data = {}
            if self.command == "POST":
                if self.headers.get_content_type() != "application/json":
                    raise RoomError(415, "JSON is required.")
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 24000:
                    raise RoomError(413, "Invalid request size.")
                data = json.loads(self.rfile.read(length))
                if not isinstance(data, dict):
                    raise RoomError(400, "Invalid request.")
            parts = [part for part in path.removeprefix("/api/rooms").split("/") if part]
            self.reply(self.server.directory.request(
                self.command, parts, token, data, self.client_address[0]))
        except RoomError as error:
            self.reply({"error": str(error)}, error.status)
        except (ValueError, UnicodeError):
            self.reply({"error": "Invalid request."}, HTTPStatus.BAD_REQUEST)

    do_GET = do_HEAD = do_POST = do_DELETE = handle_request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="0.0.0.0", help="IP address to listen on")
    parser.add_argument("--port", default=8765, type=int)
    args = parser.parse_args()
    with ThreadingHTTPServer((args.bind, args.port), Handler) as server:
        server.directory = Directory()
        address = args.bind
        if address == "0.0.0.0":
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
                    sock.connect(("192.0.2.1", 9))
                    address = sock.getsockname()[0]
            except OSError:
                address = "127.0.0.1"
        print(f"Open this same link on every player’s device: http://{address}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
