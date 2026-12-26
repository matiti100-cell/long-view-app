"use strict";
/* The lock. Everything in data/ is encrypted on the way out (see publish.py). The passcode never leaves this device:
   it is stretched into two keys here, and only those keys, which the browser won't hand back out, are remembered. */
const LOCK = (() => {
  const enc = new TextEncoder(), $id = i => document.getElementById(i);
  let keys, open; const ready = new Promise(r => open = r);
  const db = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open("longview", 1); o.onupgradeneeded = () => o.result.createObjectStore("k"); o.onerror = () => no(o.error);
    o.onsuccess = () => { const r = f(o.result.transaction("k", mode).objectStore("k")); r.onsuccess = () => { ok(r.result); o.result.close(); }; r.onerror = () => no(r.error); }; });
  const load = async n => { const r = await fetch("data/" + n + ".bin"); if (!r.ok) throw new Error("This part of the paper didn't load. Check your connection."); return new Uint8Array(await r.arrayBuffer()); };
  async function stretch(pass) {
    const c = await (await fetch("lock.json")).json(), S = crypto.subtle;
    const base = await S.importKey("raw", enc.encode(pass.normalize("NFKC").trim()), "PBKDF2", false, ["deriveBits"]);
    const b = new Uint8Array(await S.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: Uint8Array.from(atob(c.salt), x => x.charCodeAt(0)), iterations: c.rounds }, base, 512));
    const hex = [...b.slice(0, 32)].map(x => x.toString(16).padStart(2, "0")).join("");
    return { e: await S.importKey("raw", enc.encode(hex), "PBKDF2", false, ["deriveBits"]), m: await S.importKey("raw", b.slice(32), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]) };
  }
  /* Tag first: nothing is decrypted unless it was made with this passcode and is the file it claims to be */
  async function genuine(k, n, d) { const body = d.subarray(0, -32), h = enc.encode(n + "\0"), all = new Uint8Array(h.length + body.length); all.set(h); all.set(body, h.length); return d.length > 64 && crypto.subtle.verify("HMAC", k.m, d.subarray(-32), all); }
  async function read(n) {
    await ready;
    const d = await load(n);
    if (!await genuine(keys, n, d)) throw new Error("This page was updated with a different passcode. Close the app and open it again.");
    const s = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: d.slice(8, 16), iterations: 1 }, keys.e, 384));
    const k = await crypto.subtle.importKey("raw", s.slice(0, 32), "AES-CBC", false, ["decrypt"]);
    const z = await crypto.subtle.decrypt({ name: "AES-CBC", iv: s.slice(32) }, k, d.subarray(16, -32));
    return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  }
  async function forget() { try { await db("readwrite", s => s.clear()); } catch {} location.reload(); }
  function ask() {
    $id("lock").hidden = false; $id("pass").focus();
    $id("lockf").onsubmit = async e => {
      e.preventDefault(); const b = $id("unlock"), m = $id("lockm"); b.disabled = true; m.textContent = "Checking…";
      try {
        const k = await stretch($id("pass").value);
        if (!await genuine(k, "core", await load("core"))) { m.textContent = "That passcode isn't right."; b.disabled = false; $id("pass").select(); return; }
        try { await db("readwrite", s => s.put(k, "keys")); } catch {}
        keys = k; $id("pass").value = ""; $id("lock").remove(); open();
      } catch (x) { m.textContent = "Couldn't check the passcode. Make sure you're online and try again."; b.disabled = false; }
    };
  }
  (async () => {
    let k; try { k = await db("readonly", s => s.get("keys")); } catch {}
    if (k) { let ok = true; try { ok = await genuine(k, "core", await load("core")); } catch {} if (ok) { keys = k; $id("lock").remove(); return open(); } }
    ask();
  })();
  document.addEventListener("click", e => { if (e.target.id === "relock") forget(); });
  let left = 0; document.addEventListener("visibilitychange", () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 2 * 3600e3) location.reload(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  return { read };
})();
