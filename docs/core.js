// Shared state, saving, and the story bible's rules about what is true when.
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
const countWords = t => (String(t || '').match(/\S+/g) || []).length;
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const bytes = t => new TextEncoder().encode(t).length;
const str = (v, max = 4000) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const list = v => (Array.isArray(v) ? v : []);
const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + t.length; };
const stable = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

// Kinds of story bible entry. Each has a one-line summary, these fields, a list of fixed details, and a log of changes.
const KINDS = {
  character: { one: 'Character', many: 'Characters', f: { role: 'Role in the story', looks: 'Appearance', voice: 'How they speak', want: 'Wants and fears', ties: 'Relationships', secret: 'Secrets' } },
  place: { one: 'Place', many: 'Places', f: { feel: 'Sights, sounds and smells', who: 'Who is found here' } },
  group: { one: 'Group', many: 'Groups and powers', f: { aim: 'What they want', sway: 'Where their power comes from' } },
  rule: { one: 'World rule', many: 'World rules', f: { limit: 'Limits and costs' } },
  item: { one: 'Object', many: 'Objects', f: { where: 'Where it is and who has it' } },
  event: { one: 'Past event', many: 'History', f: { when: 'When it happened' } },
};

const S = {
  books: [], booksReady: false, bookId: '', entries: [], chapters: [], talks: {}, ready: {},
  view: 'library', arg: '', tab: 'plan', msgs: {}, issues: {}, review: null, proposal: null, outline: null,
  job: null, trouble: '', find: '', sheet: false, undo: null, ask: '', answer: '', len: 1000,
};
const book = () => S.books.find(b => b.id === S.bookId);
const chapters = () => S.chapters.slice().sort((a, b) => a.order - b.order);
const chapter = id => S.chapters.find(c => c.id === id);
const entry = id => S.entries.find(e => e.id === id);
const chapterNo = id => chapters().findIndex(c => c.id === id) + 1;
const chapterName = c => c.title || 'Untitled chapter';

/* ---------- Saving: one write at a time per document, bursts merged, nothing dropped on failure ---------- */
const Store = {
  db: LocalDb, q: {}, pend: {}, failed: '',
  path(kind, id) {
    return kind === 'book' ? `books/${id}` : `books/${S.bookId}/${{ entry: 'entries', chapter: 'chapters', talk: 'talks', version: 'versions' }[kind]}/${id}`;
  },
  merge(a, b) {
    if (!a || b.mode !== 'update') return b;
    if (a.mode === 'delete') return a;
    return { mode: a.mode, data: { ...a.data, ...b.data } };
  },
  send(path, mode, data) {
    const e = this.q[path] || (this.q[path] = {});
    e.next = this.merge(e.next, { mode, data });
    if (!e.busy) this.pump(path);
  },
  async pump(path) {
    const e = this.q[path];
    e.busy = true;
    let tries = 0;
    while (e.next) {
      e.now = e.next; e.next = null; this.show();
      try {
        const ref = this.db.doc(path);
        if (e.now.mode === 'delete') await ref.delete(); else await ref[e.now.mode](e.now.data);
        e.now = null; tries = 0; this.failed = '';
      } catch (err) {
        e.next = e.next ? this.merge(e.now, e.next) : e.now; e.now = null;
        const soft = ['unavailable', 'resource_exhausted'].includes(err?.code);
        if (soft && tries++ < 2) { await new Promise(r => setTimeout(r, 900 * tries + Math.random() * 600)); continue; }
        this.failed = err?.code === 'quota_exceeded' ? 'Storage is full. Back up and delete an old book, then try again.' : 'Your latest changes have not been saved yet.';
        break;
      }
    }
    e.busy = false;
    if (!e.next) delete this.q[path];
    this.show();
  },
  retry() { this.failed = ''; for (const p of Object.keys(this.q)) if (!this.q[p].busy) this.pump(p); this.show(); },
  flush(path) {
    for (const p of path ? [path] : Object.keys(this.pend)) {
      const w = this.pend[p]; if (!w) continue;
      clearTimeout(w.timer); delete this.pend[p]; this.send(p, 'update', w.data);
    }
  },
  busy() { return Object.keys(this.q).length + Object.keys(this.pend).length > 0; },
  show() {
    if (!this.busy()) Drafts.clear();
    const el = $('#saved'); if (!el) return;
    el.innerHTML = this.failed ? `<button data-act="retrySave" title="${esc(this.failed)}">Not saved. Try again</button>` : this.busy() ? 'Saving' : 'Saved';
    el.classList.toggle('bad', !!this.failed);
  },
  // What this page knows that the server may not yet.
  overlay(path, data) {
    const e = this.q[path];
    for (const op of [e?.now, e?.next]) { if (op?.mode === 'delete') return null; if (op) data = { ...data, ...op.data }; }
    return this.pend[path] ? { ...data, ...this.pend[path].data } : data;
  },
  read(snap, base) {
    const out = new Map();
    for (const d of snap.docs) out.set(d.id, { ...d.data(), id: d.id });
    for (const [p, e] of Object.entries(this.q)) if (p.slice(0, p.lastIndexOf('/')) === base && (e.now || e.next)?.mode === 'set') { const id = p.slice(base.length + 1); if (!out.has(id)) out.set(id, { id }); }
    return [...out.values()].map(d => this.overlay(`${base}/${d.id}`, d)).filter(Boolean);
  },
};

// A copy of unsaved chapter text in this browser, in case the page closes before a save lands.
const Drafts = {
  touched: new Set(),
  put(id, text) { this.touched.add(id); try { localStorage.setItem('bindery:' + id, JSON.stringify({ text, at: Date.now() })); } catch {} },
  clear() { for (const id of this.touched) try { localStorage.removeItem('bindery:' + id); } catch {} this.touched.clear(); },
  recover(c) {
    try {
      const d = JSON.parse(localStorage.getItem('bindery:' + c.id) || 'null');
      if (!d) return false;
      if (d.text !== c.text && d.at > (c.at || 0)) { edit('chapter', c.id, { text: d.text, at: d.at }); return true; }
      localStorage.removeItem('bindery:' + c.id);
    } catch {}
    return false;
  },
};

const rows = kind => ({ book: S.books, entry: S.entries, chapter: S.chapters })[kind];
function edit(kind, id, patch, wait = 800) {
  const row = rows(kind).find(r => r.id === id); if (!row) return;
  Object.assign(row, patch);
  const path = Store.path(kind, id), w = Store.pend[path] || (Store.pend[path] = { data: {} });
  Object.assign(w.data, patch);
  clearTimeout(w.timer);
  if (wait) w.timer = setTimeout(() => Store.flush(path), wait); else Store.flush(path);
  Store.show();
}
function create(kind, data) {
  const id = newId();
  rows(kind).push({ ...data, id });
  Store.send(Store.path(kind, id), 'set', data);
  return id;
}
function remove(kind, id) {
  const r = rows(kind), i = r.findIndex(x => x.id === id), path = Store.path(kind, id);
  if (i >= 0) r.splice(i, 1);
  if (Store.pend[path]) { clearTimeout(Store.pend[path].timer); delete Store.pend[path]; }
  Store.send(path, 'delete');
}
function saveTalk(topic, turns) { S.talks[topic] = { id: topic, turns }; Store.send(Store.path('talk', topic), 'set', { turns: turns.slice(-80) }); }

const newChapter = (title = '', plan = '') => ({ title, plan, text: '', summary: '', threads: [], closed: [], mark: '', order: Math.max(0, ...S.chapters.map(c => c.order)) + 1, at: Date.now() });
const newEntry = (kind, name = '', src = 'you') => ({ kind, name, aka: '', summary: '', fields: {}, facts: [], log: [], src, at: Date.now() });

/* ---------- Story bible ---------- */
const normName = n => String(n || '').toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const akas = e => String(e.aka || '').split(',').map(s => s.trim()).filter(Boolean);
function findEntry(name, kind) {
  const n = normName(name); if (!n) return null;
  const hit = S.entries.filter(e => [e.name, ...akas(e)].some(x => normName(x) === n));
  if (hit.length) return hit.find(e => e.kind === kind) || hit[0];
  if (kind && kind !== 'character') return null;
  // "Mara" means Mara Venn when only one character answers to it.
  const part = S.entries.filter(e => e.kind === 'character' && !n.includes(' ') && normName(e.name).split(' ').includes(n));
  return part.length === 1 ? part[0] : null;
}
const sameFact = (a, b) => normName(a) === normName(b);

// Write what Claude recorded. The writer's own words overwrite; a reading of a chapter only adds.
function mergeRecord(rec, src, overwrite) {
  const kind = KINDS[rec.kind] ? rec.kind : null, name = str(rec.name, 120);
  if (!name) return null;
  let e = findEntry(name, kind), before = null;
  if (!e) { if (!kind) return null; e = entry(create('entry', newEntry(kind, name, src))); }
  else before = structuredClone(e);
  const patch = {}, fields = { ...e.fields };
  if (str(rec.summary) && (overwrite || !e.summary)) patch.summary = str(rec.summary, 1200);
  for (const k of Object.keys(KINDS[e.kind].f)) { const v = str(rec.fields?.[k], 1500); if (v && (overwrite || !fields[k])) fields[k] = v; }
  if (stable(fields) !== stable(e.fields)) patch.fields = fields;
  const gone = overwrite ? list(rec.replaces).map(x => str(x)) : [];
  const facts = e.facts.filter(f => !gone.some(g => sameFact(g, f.t)));
  for (const f of list(rec.facts).map(x => str(x, 400)).filter(Boolean)) if (!facts.some(x => sameFact(x.t, f))) facts.push({ t: f, src });
  if (stable(facts) !== stable(e.facts)) patch.facts = facts;
  if (Object.keys(patch).length) edit('entry', e.id, patch, 0);
  return { id: e.id, name: e.name, before };
}

// Whether something first established in `src` is already true when chapter `c` opens. No chapter means the whole book.
function known(src, c) {
  if (!c) return true;
  const from = chapter(src);
  return !from || from.order < c.order;
}
function names(e) {
  const first = e.kind === 'character' ? e.name.split(/\s+/).filter(w => w.length > 2 && !/^(the|sir|lady|lord|captain|doctor|miss|mrs|saint|king|queen|old|von|van|del)$/i.test(w)) : [];
  return [...new Set([e.name, e.name.replace(/^the\s+/i, ''), ...akas(e), ...first])].filter(n => n.length > 1);
}
function mentions(e, text) {
  if (!text) return false;
  return names(e).some(n => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text));
}
function openThreads(c) {
  const past = chapters().filter(x => !c || x.order < c.order), closed = past.flatMap(x => x.closed || []);
  return past.flatMap(x => (x.threads || []).map(t => ({ t, id: x.id }))).filter(x => !closed.some(y => sameFact(y, x.t)));
}
const recorded = c => (!c.text.trim() ? 'empty' : !c.mark ? 'new' : c.mark === hash(c.text) ? 'done' : 'stale');
