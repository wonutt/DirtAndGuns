"use strict";

window.dgProfile = (() => {
    const registryKey = "dirtguns.web.profiles.v2";
    const legacyKey = "dirtguns.web.profile.v1";
    const activeKey = "dirtguns.web.active-profile.v2";

    function normalize(name) {
        return typeof name === "string"
            ? Array.from(name.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim())
                .slice(0, 20).join("")
            : "";
    }

    function valid(profile) {
        return normalize(profile?.name) && typeof profile?.id === "string" && /^[0-9a-f]{32}$/.test(profile.id);
    }

    function registry() {
        try {
            const saved = JSON.parse(localStorage.getItem(registryKey) || "null");
            if (Array.isArray(saved?.profiles)) {
                return {...saved, profiles: saved.profiles.filter(valid)};
            }
            const legacy = JSON.parse(localStorage.getItem(legacyKey) || "null");
            if (valid(legacy)) {
                return {profiles: [legacy], active: legacy.id, legacyOwner: legacy.id};
            }
        } catch {
            // A missing or invalid profile file is treated as a new list.
        }
        return {profiles: [], active: "", legacyOwner: ""};
    }

    function activeId(data) {
        try {
            const tab = sessionStorage.getItem(activeKey);
            if (data.profiles.some(profile => profile.id === tab)) return tab;
        } catch {
            // This browser may permit persistent storage but block session storage.
        }
        return data.active;
    }

    function read() {
        const data = registry();
        return data.profiles.find(profile => profile.id === activeId(data)) || data.profiles[0] || null;
    }

    function list() {
        const data = registry();
        const counts = new Map();
        return data.profiles.map(profile => {
            const key = profile.name.toLocaleLowerCase("en-US");
            const count = (counts.get(key) || 0) + 1;
            counts.set(key, count);
            return {...profile, label: count > 1 ? `${profile.name} (${count})` : profile.name};
        });
    }

    function persist(data, id) {
        data.active = id;
        try {
            localStorage.setItem(registryKey, JSON.stringify(data));
        } catch {
            return false;
        }
        try { sessionStorage.setItem(activeKey, id); } catch { /* use registry default */ }
        return true;
    }

    function select(id) {
        const data = registry();
        return data.profiles.some(profile => profile.id === id) && persist(data,id);
    }

    function save(value, newProfile = false) {
        const name = normalize(value);
        if (!name) return false;
        const data = registry();
        let profile = newProfile ? null : data.profiles.find(item => item.id === activeId(data));
        if (!profile) {
            const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
                byte => byte.toString(16).padStart(2, "0")).join("");
            profile = {id, name};
            if (!data.profiles.length) data.legacyOwner = id;
            data.profiles.push(profile);
        } else {
            profile.name = name;
        }
        return persist(data,profile.id);
    }

    function storageKey(base) {
        const data = registry();
        const id = activeId(data);
        return id && id !== data.legacyOwner ? `${base}:${id}` : base;
    }

    return {
        read, list, select, save, normalize, storageKey,
        playerName: () => list().find(profile => profile.id === read()?.id)?.label || "Player"
    };
})();
