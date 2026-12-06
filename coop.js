"use strict";

(() => {
    const form = document.getElementById("profile");
    const lobby = document.getElementById("coop");
    const status = document.getElementById("coop-status");
    const code = document.getElementById("coop-code");
    const incoming = document.getElementById("coop-incoming");
    const invite = document.getElementById("coop-invite");
    const connect = document.getElementById("coop-connect");
    const start = document.getElementById("coop-start");
    const gate = document.getElementById("coop-open");
    const players = document.getElementById("coop-players");
    const connections = new Map();
    const inbox = [];
    const chunkSize = 12000;
    let role = "";
    let pending = null;
    let screen = null;
    let busy = false;
    const progress = document.getElementById("coop-progress");
    const progressText = document.getElementById("coop-progress-text");
    const exitButton = document.getElementById("coop-return");
    let progressTimer;
    function report(message, state = "") {
        clearTimeout(progressTimer);
        progressText.textContent = message;
        progress.hidden = !message;
        exitButton.hidden = state === "ready" || !message;
        if (state === "ready") progressTimer = setTimeout(() => { progress.hidden = true; }, 2200);
    }
    exitButton.addEventListener("click", () => { window.location.replace("./"); });
    const lan = new LanRooms({
        role: () => role, open: () => gate.checked, busy: () => busy, entered: () => !!screen,
        connected: () => [...connections.keys()], makePeer, wire, gathering, update, work, launch
    });

    function update() {
        for (const id of ["play", "switch-host", "switch-join"]) {
            document.getElementById(id).disabled = busy || !!role;
        }
        const directory = lan.available;
        invite.hidden = directory || role !== "host";
        document.getElementById("coop-manual-hint").hidden = directory;
        document.getElementById("room-setup").hidden = !directory || role !== "host" || !!lan.room;
        document.getElementById("room-browser").hidden = !directory || role !== "guest" || !!lan.guest || !!screen;
        document.getElementById("room-create").disabled = busy;
        document.getElementById("room-join").disabled = busy;
        document.getElementById("coop-copy").hidden = directory || !code.value;
        incoming.hidden = directory;
        connect.hidden = directory;
        document.getElementById("coop-joinable").hidden = role !== "host";
        gate.disabled = busy;
        invite.disabled = !gate.checked || busy || !!pending || connections.size >= 3;
        const people = [window.dgProfile.playerName(), ...[...connections.values()].map(peer => peer.name || "Connecting…")];
        players.replaceChildren(...people.filter(Boolean).map(name => {
            const item = document.createElement("li");
            item.textContent = name;
            return item;
        }));
        connect.disabled = busy || (role === "host" ? !pending : !!pending);
        connect.textContent = role === "host" ? "Accept reply" : "Generate reply";
        start.hidden = role !== "host" || !!screen || directory;
        document.getElementById("coop-back").textContent = screen ? "Close panel" : "Back";
        document.getElementById("coop-back").disabled = busy;
        code.hidden = !code.value;
        if (directory) {
            status.textContent = lan.error || (busy ? "Preparing connection…" : role === "host"
                ? (lan.room ? `${lan.room.name} · ${connections.size + 1}/${lan.room.slots} players. ${gate.checked ? "Room is open." : "New joins are closed."}`
                    : "Name your room and choose whether it needs a password.")
                : (lan.guest ? `Connecting to ${lan.guest.name}…` : (lan.rooms.length ? "Choose a room." : "No rooms are open yet.")));
            return;
        }
        status.textContent = busy ? "Preparing connection…" : role === "host"
            ? (pending ? "Send the invite code, then paste your friend's reply." :
                `${connections.size + 1}/4 players. ${gate.checked ? "Make an invite for each friend." : "New joins are closed."}`)
            : (pending ? "Send this reply to the host. The game opens when you connect." :
                "Paste the invite code from the host.");
    }

    function send(connection, message) {
        const channel = connection?.channel;
        if (channel?.readyState !== "open" || channel.bufferedAmount > 512000
            || message.length > 1024000) return;
        for (let i = 0; i < message.length; i += chunkSize) {
            const last = i + chunkSize >= message.length;
            channel.send((last ? "." : "+") + message.slice(i, i + chunkSize));
        }
    }

    window.dgCoop = {
        role: () => role,
        report,
        slots: () => lan.room?.slots || 4,
        read: () => JSON.stringify(inbox.splice(0, 64)),
        setName(id, name) {
            const peer = connections.get(id);
            if (peer && peer.name !== name) {
                peer.name = name;
                update();
            }
        },
        send(id, message) {
            if (id) send(connections.get(id), message);
            else for (const connection of connections.values()) send(connection, message);
        }
    };

    function launch() {
        if (screen) return;
        const server = lan.room?.name;
        const host = [...connections.values()][0]?.name;
        report(role === "host" ? (server ? `Starting ${server}…` : "Starting the hosted mine…")
            : (server ? `Connected to ${server}. Loading the mine…`
                : host ? `Connected to ${host}. Loading the mine…` : "Connected. Loading the mine…"));
        document.getElementById("menu").hidden = true;
        screen = document.createElement("iframe");
        screen.title = "Dirt&Guns co-op";
        screen.allow = "autoplay; fullscreen";
        screen.src = "play.html?v=7&coop=" + role;
        document.body.append(screen);
        lobby.hidden = true;
        update();
    }

    function wire(connection, channel) {
        connection.channel = channel;
        channel.onopen = () => {
            if (pending === connection) pending = null;
            connections.set(connection.id, connection);
            inbox.push([connection.id, "open", ""]);
            code.value = "";
            incoming.value = "";
            if (role === "guest") launch();
            update();
        };
        channel.onclose = () => {
            if (!connections.delete(connection.id)) return;
            inbox.push([connection.id, "close", ""]);
            connection.pc.close();
            update();
            if (lan.available && role === "host") void lan.poll();
            if (role === "guest") {
                status.textContent = "The host disconnected.";
                report("The host disconnected.", "error");
            }
        };
        channel.onmessage = ({data}) => {
            if (typeof data !== "string" || data.length > chunkSize + 1
                || (data[0] !== "." && data[0] !== "+")) return;
            connection.partial += data.slice(1);
            if (connection.partial.length > 1024000 || inbox.length >= 256) {
                connection.pc.close();
                return;
            }
            if (data[0] === ".") {
                inbox.push([connection.id, "message", connection.partial]);
                connection.partial = "";
            }
        };
    }

    function makePeer(id) {
        // Same-network connection. Candidates are exchanged in the two codes.
        const pc = new RTCPeerConnection({iceServers: []});
        const connection = {pc, id, partial: ""};
        pc.addEventListener("connectionstatechange", () => {
            if (pc.connectionState === "failed" && pending === connection) {
                pending = null;
                code.value = "";
                pc.close();
                update();
                status.textContent = "Connection failed. Keep both browsers on the same Wi-Fi and try a fresh code.";
            }
        });
        return connection;
    }

    function gathering(pc) {
        return new Promise((resolve) => {
            const cleanup = () => {
                clearTimeout(timer);
                pc.removeEventListener("icegatheringstatechange", changed);
                resolve();
            };
            const changed = () => { if (pc.iceGatheringState === "complete") cleanup(); };
            const timer = setTimeout(cleanup, 6000);
            pc.addEventListener("icegatheringstatechange", changed);
            changed();
        });
    }

    function encode(connection) {
        const {sdp, type} = connection.pc.localDescription;
        return btoa(JSON.stringify({v: 1, id: connection.id, type, sdp}));
    }

    function decode(value, type) {
        if (value.length > 20000) throw Error("Code is too long.");
        const data = JSON.parse(atob(value.trim()));
        if (data.v !== 1 || data.type !== type || !/^[0-9a-f]{32}$/.test(data.id)
            || typeof data.sdp !== "string") throw Error("That code belongs to a different connection step.");
        return data;
    }

    async function work(action) {
        if (busy) return;
        busy = true;
        lan.error = "";
        update();
        let error;
        try { await action(); }
        catch (e) { error = e; }
        finally {
            busy = false;
            update();
            if (error) {
                if (lan.available) lan.error = error.message;
                status.textContent = lan.available ? error.message : "Couldn't use that code. " + error.message;
            }
        }
    }

    invite.addEventListener("click", () => work(async () => {
        if (!gate.checked || pending || connections.size >= 3) return;
        const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
            b => b.toString(16).padStart(2, "0")).join("");
        const connection = makePeer(id);
        try {
            wire(connection, connection.pc.createDataChannel("dirtguns"));
            await connection.pc.setLocalDescription(await connection.pc.createOffer());
            await gathering(connection.pc);
            pending = connection;
            code.value = encode(connection);
            code.select();
        } catch (error) {
            connection.pc.close();
            throw error;
        }
    }));

    connect.addEventListener("click", () => work(async () => {
        if (role === "host") {
            const reply = decode(incoming.value, "answer");
            if (pending?.id !== reply.id) throw Error("That reply doesn't match this invite.");
            await pending.pc.setRemoteDescription({type: reply.type, sdp: reply.sdp});
            code.value = "";
            launch();
        } else {
            const offer = decode(incoming.value, "offer");
            const connection = makePeer(offer.id);
            try {
                connection.pc.ondatachannel = (event) => wire(connection, event.channel);
                await connection.pc.setRemoteDescription({type: offer.type, sdp: offer.sdp});
                await connection.pc.setLocalDescription(await connection.pc.createAnswer());
                await gathering(connection.pc);
                pending = connection;
                code.value = encode(connection);
                code.select();
            } catch (error) {
                connection.pc.close();
                throw error;
            }
        }
    }));

    document.getElementById("coop-copy").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(code.value);
            status.textContent = "Code copied.";
        } catch {
            code.focus();
            code.select();
            status.textContent = "The code is selected. Copy it to share.";
        }
    });
    form.addEventListener("coop-mode", async (event) => {
        const next = event.detail;
        if (next !== "host" && next !== "guest" || !window.dgProfile.read()) return;
        role = next;
        code.value = "";
        incoming.value = "";
        lobby.hidden = false;
        busy = true;
        update();
        await lan.start();
        busy = false;
        update();
        if (lan.available) {
            if (next === "host") {
                const name = window.dgProfile.read().name;
                document.getElementById("room-host-name").textContent = window.dgProfile.playerName();
                const field = document.getElementById("room-name");
                field.value = `${name}'s mine`;
                field.focus();
                field.select();
            }
        } else {
            (next === "host" ? invite : incoming).focus();
        }
    });
    start.addEventListener("click", launch);
    gate.addEventListener("change", () => {
        if (!gate.checked && pending) {
            pending.pc.close();
            pending = null;
            code.value = "";
        }
        update();
        if (lan.available) void lan.poll();
    });
    document.getElementById("coop-back").addEventListener("click", () => {
        if (pending) {
            pending.pc.close();
            pending = null;
        }
        if (screen) {
            lobby.hidden = true;
            return;
        }
        lan.cancelGuest();
        role = "";
        inbox.length = 0;
        code.value = "";
        incoming.value = "";
        lobby.hidden = true;
        update();
        document.getElementById("player-name").focus({preventScroll: true});
    });
    document.getElementById("coop-show").addEventListener("click", () => {
        document.exitPointerLock?.();
        lobby.hidden = !lobby.hidden;
    });
    window.addEventListener("message", event => {
        if (event.origin === location.origin && event.source === screen?.contentWindow
            && event.data === "dirtguns-coop-exit") window.location.replace("./");
    });
})();
