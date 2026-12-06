"use strict";

window.dgProfile = (() => {
    const key = "dirtguns.web.profile.v1";

    function normalize(name) {
        return typeof name === "string"
            ? name.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 20)
            : "";
    }

    function read() {
        try {
            const profile = JSON.parse(localStorage.getItem(key) || "null");
            const name = normalize(profile?.name);
            if (name && typeof profile?.id === "string" && /^[0-9a-f]{32}$/.test(profile.id)) {
                return { id: profile.id, name };
            }
        } catch {
            return null;
        }
        return null;
    }

    function save(value) {
        const name = normalize(value);
        if (!name) {
            return false;
        }
        const id = read()?.id || Array.from(crypto.getRandomValues(new Uint8Array(16)),
            byte => byte.toString(16).padStart(2, "0")).join("");
        try {
            localStorage.setItem(key, JSON.stringify({ id, name }));
            return true;
        } catch {
            return false;
        }
    }

    return {
        read,
        save,
        normalize,
        playerName: () => read()?.name || "Player"
    };
})();
