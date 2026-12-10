// Offline outbox: reports made without signal are encrypted on the phone (AES-GCM, non-extractable key kept in IndexedDB),
// then sent automatically when the connection returns. Each report has a clientId, so a retry never creates a duplicate.
// Nothing is kept on the phone after it has been sent. Case records are never cached on devices.
const DB = "safeguard-outbox", V = 1;
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open(DB, V); r.onupgradeneeded = () => { r.result.createObjectStore("keys"); r.result.createObjectStore("outbox", { keyPath: "clientId" }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
const tx = async (store, mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); }); };
async function key() {
  let k = await tx("keys", "readonly", s => s.get("k"));
  if (k) return k;
  k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await tx("keys", "readwrite", s => s.put(k, "k"));
  return k;
}
export async function queue(item) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(JSON.stringify(item.body)));
  await tx("outbox", "readwrite", s => s.put({ clientId: item.body.clientId, path: item.path, iv, ct, at: Date.now(), label: item.label || "Report" }));
}
export async function remove(clientId) { await tx("outbox", "readwrite", s => s.delete(clientId)); }
export async function pending() { return (await tx("outbox", "readonly", s => s.getAll())) || []; }
export async function flush(send) {
  const items = await pending(); let sent = 0;
  for (const it of items) {
    try {
      const body = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: it.iv }, await key(), it.ct)));
      await send(it.path, body);
      await tx("outbox", "readwrite", s => s.delete(it.clientId)); sent++;
    } catch (e) {   // keep the report; never drop it silently. Show the problem so the reporter can fix or retry.
      await tx("outbox", "readwrite", s => s.put({ ...it, error: (e && e.message) || "Could not send" }));
      if (!e || !e.status || e.status >= 500 || e.status === 401 || e.status === 429) break;
    }
  }
  return sent;
}
