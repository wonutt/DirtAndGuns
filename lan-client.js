"use strict";

class LanRooms {
    constructor(transport) {
        this.transport = transport;
        this.room = null;
        this.guest = null;
        this.hostPeers = new Map();
        this.available = false;
        this.rooms = [];
        this.selected = null;
        this.polling = false;
        this.error = "";
        document.getElementById("room-create").addEventListener("click", () => this.create());
        document.getElementById("room-join").addEventListener("click", () => this.join());
        document.getElementById("join-password").addEventListener("keydown", event => {
            if (event.key === "Enter") void this.join();
        });
        window.addEventListener("pagehide", () => {
            if (this.room?.token) {
                void this.api(`/${this.room.id}`, "DELETE", undefined, this.room.token, true).catch(() => {});
            } else if (this.guest && !this.transport.connected().length) {
                void this.signal(this.guest, "DELETE", undefined, true).catch(() => {});
            }
        });
    }

    async api(path = "", method = "GET", data, token, keepalive = false) {
        const headers = {};
        if (token) headers.Authorization = "Bearer " + token;
        if (data !== undefined) headers["Content-Type"] = "application/json";
        const response = await fetch("./api/rooms" + path, {
            method, headers, keepalive, body: data === undefined ? undefined : JSON.stringify(data),
            cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || "The Wi-Fi room server couldn't respond.");
        return result;
    }

    async start() {
        if (this.available) return;
        try {
            const response = await this.api();
            if (response.version !== 1 || !Array.isArray(response.rooms)) return;
            this.available = true;
            this.setRooms(response.rooms);
            setInterval(() => this.poll(), 1250);
        } catch {
            // The static build uses manual offers and replies.
        }
    }

    cancelGuest() {
        if (this.guest) {
            const peer = this.guest;
            void this.signal(peer, "DELETE").catch(() => {});
            peer.pc.close();
            this.guest = null;
            this.room = null;
        }
        this.selected = null;
        this.error = "";
        document.getElementById("room-join-form").hidden = true;
        document.getElementById("join-password").value = "";
    }

    setRooms(rooms) {
        this.rooms = rooms;
        if (this.selected && !rooms.some(room => room.id === this.selected.id)) {
            this.selected = null;
            document.getElementById("room-join-form").hidden = true;
        }
        const list = document.getElementById("room-list");
        list.replaceChildren(...rooms.map(room => {
            const row = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            const slots = room.slots || 4;
            const full = room.reserved >= slots - 1;
            button.textContent = `${room.name} · Host ${room.host} · ${room.players}/${slots}` +
                (full ? " · Full" : !room.open ? " · Closed" : room.locked ? " · Password" : "");
            button.disabled = !room.open || full;
            button.setAttribute("aria-pressed", String(room.id === this.selected?.id));
            button.addEventListener("click", () => {
                this.selected = room;
                this.error = "";
                if (room.locked) {
                    for (const entry of list.querySelectorAll("button")) {
                        entry.setAttribute("aria-pressed", String(entry === button));
                    }
                    document.getElementById("room-join-name").textContent = room.name;
                    document.getElementById("room-join-form").hidden = false;
                    document.getElementById("join-password").value = "";
                    document.getElementById("join-password").focus();
                } else {
                    void this.join();
                }
            });
            row.append(button);
            return row;
        }));
    }

    async create() {
        await this.transport.work(async () => {
            if (this.room) return;
            const password = document.getElementById("room-password");
            this.room = await this.api("", "POST", {
                name: document.getElementById("room-name").value, password: password.value,
                host: window.dgProfile.read().name, open: this.transport.open(),
                slots: Number(document.getElementById("room-slots").value)
            });
            password.value = "";
            this.transport.launch();
        });
    }

    async join() {
        await this.transport.work(async () => {
            if (this.guest || !this.selected) return;
            const password = document.getElementById("join-password");
            const admission = await this.api(`/${this.selected.id}/join`, "POST", {
                name: window.dgProfile.read().name, password: this.selected.locked ? password.value : ""
            });
            password.value = "";
            this.room = this.selected;
            const peer = this.transport.makePeer(admission.id);
            peer.token = admission.token;
            peer.name = admission.host;
            peer.expires = performance.now() + 35000;
            peer.pc.ondatachannel = (event) => this.transport.wire(peer, event.channel);
            this.guest = peer;
        });
        if (this.guest) void this.poll();
    }

    signal(peer, method, data, keepalive = false) {
        return this.api(`/${this.room.id}/peer/${peer.id}`, method, data,
            peer.token || this.room.token, keepalive);
    }

    async hostPoll() {
        const result = await this.api(`/${this.room.id}/host`, "POST", {
            open: this.transport.open(), connected: this.transport.connected()
        }, this.room.token);
        const active = this.transport.connected();
        const offered = new Set(result.pending.map(entry => entry.id));
        for (const [id, peer] of this.hostPeers) {
            if (!offered.has(id)) {
                if (!active.includes(id)) peer.pc.close();
                this.hostPeers.delete(id);
            }
        }
        for (const entry of result.pending) {
            let peer = this.hostPeers.get(entry.id);
            if (!peer) {
                peer = this.transport.makePeer(entry.id);
                peer.name = entry.name;
                this.hostPeers.set(entry.id, peer);
                try {
                    this.transport.wire(peer, peer.pc.createDataChannel("dirtguns"));
                    await peer.pc.setLocalDescription(await peer.pc.createOffer());
                    await this.transport.gathering(peer.pc);
                    await this.signal(peer,"POST",{offer:peer.pc.localDescription.sdp});
                } catch (error) {
                    peer.pc.close();
                    this.hostPeers.delete(entry.id);
                    void this.signal(peer,"DELETE").catch(() => {});
                    throw error;
                }
            } else if (entry.answer && !peer.pc.remoteDescription) {
                await peer.pc.setRemoteDescription({type:"answer",sdp:entry.answer});
            }
        }
    }

    async guestPoll() {
        if (this.transport.entered()) return;
        const peer = this.guest;
        if (!peer) {
            const incoming = (await this.api()).rooms;
            if (JSON.stringify(incoming) !== JSON.stringify(this.rooms)) this.setRooms(incoming);
            return;
        }
        if (performance.now() > peer.expires) throw Error("Connection timed out. Try joining again.");
        if (!peer.pc.localDescription) {
            const result = await this.signal(peer,"GET");
            if (result.offer) {
                await peer.pc.setRemoteDescription({type:"offer",sdp:result.offer});
                await peer.pc.setLocalDescription(await peer.pc.createAnswer());
                await this.transport.gathering(peer.pc);
                await this.signal(peer,"POST",{answer:peer.pc.localDescription.sdp});
            }
        }
    }

    async poll() {
        if (!this.available || this.polling || this.transport.busy()) return;
        this.polling = true;
        try {
            if (this.transport.role() === "host") {
                if (this.room) await this.hostPoll();
            } else if (this.transport.role() === "guest") {
                await this.guestPoll();
            }
        } catch (error) {
            if (this.guest && !this.transport.entered()) {
                const peer = this.guest;
                peer.pc.close();
                this.guest = null;
                void this.signal(peer,"DELETE").catch(() => {});
            }
            if (this.transport.role()) this.error = error.message;
        } finally {
            this.polling = false;
            this.transport.update();
        }
    }
}
