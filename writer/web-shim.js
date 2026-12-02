// HG3ワード Web版シム (改変部分)
// Chrome拡張専用API (chrome.*) と File System Access API の受け皿を、
// 通常のWebページ (iPad Safari等) でも動く形で提供する。
// - chrome.storage.local  -> localStorage
// - chrome.storage.session -> メモリ
// - ポケット / 共有クリップボード -> IndexedDB (元の worker.js と同じDB名・構造)
// - 原稿ロック -> localStorage + ハートビート
// - note連携 / AI接続プログラム -> Web版では使えない旨を返す
// - show*FilePicker 系 -> Safari未対応のため、理由を伝えるエラーを投げる
(() => {
  if (globalThis.chrome?.runtime?.sendMessage && location.protocol.startsWith('chrome-extension')) return;

  const pageId = crypto.randomUUID();

  // ---------- storage ----------
  const listeners = new Set();
  function fireChanged(changes, area) {
    for (const fn of [...listeners]) { try { fn(changes, area); } catch {} }
  }
  function makeLocalArea() {
    const PREFIX = 'hg3web:storage:';
    const readAll = () => {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) { try { out[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)); } catch {} }
      }
      return out;
    };
    return {
      async get(keys) {
        const all = readAll();
        if (keys == null) return all;
        if (typeof keys === 'string') return keys in all ? { [keys]: all[keys] } : {};
        if (Array.isArray(keys)) { const o = {}; for (const k of keys) if (k in all) o[k] = all[k]; return o; }
        const o = {}; for (const [k, d] of Object.entries(keys)) o[k] = k in all ? all[k] : d; return o;
      },
      async getKeys() { return Object.keys(readAll()); },
      async set(obj) {
        const changes = {};
        for (const [k, v] of Object.entries(obj)) {
          const old = readAll()[k];
          try { localStorage.setItem(PREFIX + k, JSON.stringify(v ?? null)); } catch (e) { throw e; }
          changes[k] = { oldValue: old, newValue: v };
        }
        fireChanged(changes, 'local');
      },
      async remove(keys) {
        const list = typeof keys === 'string' ? [keys] : keys;
        const all = readAll(); const changes = {};
        for (const k of list) { if (k in all) { changes[k] = { oldValue: all[k] }; localStorage.removeItem(PREFIX + k); } }
        if (Object.keys(changes).length) fireChanged(changes, 'local');
      },
      async clear() { for (const k of Object.keys(readAll())) localStorage.removeItem(PREFIX + k); },
    };
  }
  function makeSessionArea() {
    const map = new Map();
    return {
      async get(keys) {
        if (keys == null) return Object.fromEntries(map);
        if (typeof keys === 'string') return map.has(keys) ? { [keys]: map.get(keys) } : {};
        if (Array.isArray(keys)) { const o = {}; for (const k of keys) if (map.has(k)) o[k] = map.get(k); return o; }
        const o = {}; for (const [k, d] of Object.entries(keys)) o[k] = map.has(k) ? map.get(k) : d; return o;
      },
      async set(obj) { for (const [k, v] of Object.entries(obj)) map.set(k, v); },
      async remove(keys) { for (const k of (typeof keys === 'string' ? [keys] : keys)) map.delete(k); },
      async clear() { map.clear(); },
    };
  }

  // ---------- IndexedDB helpers (worker.js と同じ構造) ----------
  function openDB(name, upgrade) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => upgrade(req.result);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function sharedClip(req) {
    const db = await openDB('writer-shared-clipboard', d => d.createObjectStore('clips'));
    try {
      const write = req.type === 'writer-copy';
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('clips', write ? 'readwrite' : 'readonly');
        const store = tx.objectStore('clips');
        if (write) store.clear();
        const op = write ? store.put(req.payload, req.id) : store.get(req.id);
        tx.oncomplete = () => resolve(write ? true : op.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  function orderedPocketRows(rows) { return rows.sort((a, b) => (b.rank ?? b.time) - (a.rank ?? a.time)); }
  function movePocketRow(rows, id, target, after) {
    orderedPocketRows(rows);
    const from = rows.findIndex(r => r.id === id);
    if (from < 0 || id === target || !rows.some(r => r.id === target)) return [];
    const [row] = rows.splice(from, 1);
    rows.splice(rows.findIndex(r => r.id === target) + (after ? 1 : 0), 0, row);
    return rows.map((r, i) => ({ ...r, rank: -i }));
  }
  async function pocketRequest(req) {
    const db = await openDB('writer-pocket', d => { d.createObjectStore('summary'); d.createObjectStore('body'); });
    try {
      return await new Promise((resolve, reject) => {
        const write = req.type === 'pocket-put' || req.type === 'pocket-delete';
        const move = req.type === 'pocket-move';
        const tx = db.transaction(move ? ['summary'] : write ? ['summary', 'body'] : [req.type === 'pocket-list' ? 'summary' : 'body'], write || move ? 'readwrite' : 'readonly');
        let read;
        if (move) {
          const store = tx.objectStore('summary'), all = store.getAll();
          all.onsuccess = () => { for (const row of movePocketRow(all.result, req.id, req.target, req.after)) store.put(row, row.id); };
        } else if (req.type === 'pocket-put') {
          tx.objectStore('summary').put({ id: req.id, preview: req.preview, time: Date.now() }, req.id);
          tx.objectStore('body').put(req.payload, req.id);
        } else if (req.type === 'pocket-delete') {
          for (const s of ['summary', 'body']) tx.objectStore(s).delete(req.id);
        } else if (req.type === 'pocket-list') read = tx.objectStore('summary').getAll();
        else read = tx.objectStore('body').get(req.id);
        tx.oncomplete = () => resolve(req.type === 'pocket-list' ? orderedPocketRows(read.result) : read?.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }

  // ---------- article lock (localStorage + heartbeat) ----------
  const LOCK_KEY = 'hg3web:locks';
  const held = new Set();
  const readLocks = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || {}; } catch { return {}; } };
  const writeLocks = m => { try { localStorage.setItem(LOCK_KEY, JSON.stringify(m)); } catch {} };
  function lockAcquire(id) {
    const now = Date.now(), locks = readLocks(), cur = locks[id];
    if (cur && cur.doc !== pageId && now - cur.time < 15000)
      throw Error('この原稿は別のタブで編集中です。そちらで「原稿を閉じる」と、ここで開けます。');
    locks[id] = { doc: pageId, time: now }; writeLocks(locks); held.add(id);
  }
  function lockRelease(id) {
    const locks = readLocks();
    if (locks[id]?.doc === pageId) { delete locks[id]; writeLocks(locks); }
    held.delete(id);
  }
  setInterval(() => {
    if (!held.size) return;
    const locks = readLocks(), now = Date.now();
    for (const id of held) if (locks[id]?.doc === pageId) locks[id].time = now;
    writeLocks(locks);
  }, 5000);
  addEventListener('pagehide', () => { for (const id of [...held]) lockRelease(id); });

  // ---------- runtime.sendMessage ----------
  async function sendMessage(req) {
    try {
      switch (req?.type) {
        case 'writer-lock': lockAcquire(req.id); return { value: undefined };
        case 'writer-release': lockRelease(req.id); return { value: undefined };
        case 'writer-copy': case 'writer-paste': return { value: await sharedClip(req) };
        case 'pocket-list': case 'pocket-put': case 'pocket-get': case 'pocket-delete': case 'pocket-move':
          return { value: await pocketRequest(req) };
        case 'writer-new-tab': window.open(new URL('write.html', location.href).href, '_blank'); return true;
        case 'writer-open-guide': window.open(new URL('guide.html', location.href).href, '_blank'); return { ok: true };
        case 'writer-note-tabs': case 'writer-note-send':
          return { error: 'Web版（iPad）では note への直接反映はできません。「書き出し」の本文コピーや投稿セットをご利用ください。' };
        case 'writer-ai':
          return { error: 'Web版（iPad）ではAI接続プログラム（PC側ソフト）を使えません。校正・資料検索はPC版でご利用ください。' };
        default: return { error: 'Web版では未対応の操作です。' };
      }
    } catch (e) { return { error: e.message || String(e) }; }
  }

  globalThis.chrome = {
    runtime: {
      id: 'hg3word-web',
      getURL: p => new URL(p, location.href).href,
      sendMessage,
      onMessage: { addListener() {}, removeListener() {} },
    },
    storage: {
      local: makeLocalArea(),
      session: makeSessionArea(),
      onChanged: { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn) },
    },
    permissions: { request: async () => true, contains: async () => true },
    tabs: { create: async ({ url }) => { window.open(url, '_blank'); return {}; } },
  };

  // ---------- File System Access fallbacks (Safari未対応) ----------
  const fsMsg = 'Web版（iPad Safari）ではフォルダー／ファイルへの直接保存はできません。下書きはブラウザー内に自動保存されます。PCやファイルAppへ残すには「書き出し」（Word／Markdown／テキスト／投稿セット）をご利用ください。';
  function fsFallback() { const e = new Error(fsMsg); e.name = 'NotSupportedError'; throw e; }
  if (typeof globalThis.showDirectoryPicker !== 'function') globalThis.showDirectoryPicker = fsFallback;
  if (typeof globalThis.showOpenFilePicker !== 'function') globalThis.showOpenFilePicker = fsFallback;
  if (typeof globalThis.showSaveFilePicker !== 'function') globalThis.showSaveFilePicker = fsFallback;
})();
