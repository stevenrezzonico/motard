// The browser keeps what parts.js took long to make, some 50 MB, and the next start only reads it. One set: for another page or map, or colours and graphics that want other meshes, new ones take its place.
import { evening, own } from './stored.js';

/** The page's own script; there only while it runs. */
export const script = globalThis.document?.currentScript?.textContent;
const FLAG = 'motard-parts'; // in localStorage, which answers at once: the page and the map whose parts are kept
const sum = (text) => { let h = 0; for (let i = 0; i < text.length; i++) h = Math.imul(h, 31) + text.charCodeAt(i) | 0; return `${text.length} ${h}`; };
const page = script && globalThis.indexedDB ? sum(`${script}\n${evening}\n${own}`) : null; // not the version: who works on the game builds it many times before that goes up
const flag = (value) => { try { if (value) localStorage.setItem(FLAG, value); else localStorage.removeItem(FLAG); } catch {} };

/** A promise of what the request that use(store) returns finds, or of true without one; of nothing when anything goes wrong. */
const store = (mode, patience, use) => new Promise((done) => {
  setTimeout(() => setTimeout(done, 300), patience); // for a browser that takes too long; the second wait lets the answer in that came while the page's thread was busy
  const asked = indexedDB.open('motard', 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore('parts', { keyPath: 'name' });
  asked.onerror = () => done();
  asked.onsuccess = () => {
    try {
      const work = asked.result.transaction('parts', mode), found = use(work.objectStore('parts'));
      work.oncomplete = () => { asked.result.close(); done(found ? found.result : true); };
      work.onabort = () => { asked.result.close(); done(); };
    } catch { done(); }
  };
}).catch(() => {});

/** Whether the parts for this page and map should be there. */
export const there = (() => { try { return page !== null && localStorage.getItem(FLAG) === page; } catch { return false; } })();
/** A promise of what is kept, each part under its name: { key, made }; null when nothing should be there. Asked for at once: it comes while the page is busy. */
export const kept = there ? store('readonly', 700, (parts) => parts.getAll()).then((all = []) => {
  const fit = all.filter((part) => part.page === page);
  if (!fit.length) flag(null);
  return Object.fromEntries(fit.map((part) => [part.name, part]));
}) : null;
/** Keeps parts, [{ name, key, made }], in place of those of the same name. One after the other: handing one over holds the picture up for some 30 ms. */
export async function keep(parts) {
  if (page === null) return;
  for (const part of parts) if (!await store('readwrite', 9000, (all) => { all.put({ ...part, page }); })) return;
  flag(page);
}
