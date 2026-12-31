// The two things this page depends on: a store in this browser, and the Claude API.
'use strict';

/* ---------- Store: JSON documents at slash-separated paths, kept in IndexedDB ---------- */
const LocalDb = (() => {
  const listeners = new Set(), chan = 'BroadcastChannel' in self ? new BroadcastChannel('bindery') : null;
  const colOf = p => p.slice(0, p.lastIndexOf('/')), idOf = p => p.slice(p.lastIndexOf('/') + 1);
  let opening;
  const open = () => (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('bindery', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'path' }).createIndex('col', 'col');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { opening = null; no(r.error); };
  }));
  async function tx(mode, work) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction('docs', mode, { durability: 'strict' }); let out;
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => no({ code: t.error?.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable', message: String(t.error) });
      work(t.objectStore('docs'), v => { out = v; });
    });
  }
  const all = col => tx('readonly', (s, ret) => { const r = s.index('col').getAll(col); r.onsuccess = () => ret({ docs: r.result.map(d => ({ id: idOf(d.path), data: () => d.data })) }); });
  const ping = col => { for (const l of listeners) if (l.col === col) all(col).then(l.next, l.error); };
  const changed = path => { ping(colOf(path)); chan?.postMessage(colOf(path)); };
  if (chan) chan.onmessage = e => ping(e.data);
  return {
    doc: path => ({
      set: async data => { await tx('readwrite', s => s.put({ path, col: colOf(path), data })); changed(path); },
      // A document deleted in another tab stays deleted.
      update: async patch => { await tx('readwrite', s => { const r = s.get(path); r.onsuccess = () => { if (r.result) s.put({ ...r.result, data: { ...r.result.data, ...patch } }); }; }); changed(path); },
      delete: async () => { await tx('readwrite', s => s.delete(path)); changed(path); },
    }),
    collection: col => ({
      get: () => all(col),
      onSnapshot(next, error) { const l = { col, next, error }; listeners.add(l); all(col).then(next, error); return () => listeners.delete(l); },
    }),
  };
})();

/* ---------- Claude ---------- */
const MODELS = { 'claude-opus-5-6': 'Claude Opus 5.6: best writing and checking', 'claude-sonnet-5-6': 'Claude Sonnet 5.6: half the price' };
const AI = {
  key: '', model: 'claude-opus-5-6', sdk: null,
  load() {
    try {
      this.key = sessionStorage.getItem('bindery-key') || localStorage.getItem('bindery-key') || '';
      const m = localStorage.getItem('bindery-model'); if (MODELS[m]) this.model = m;
    } catch {}
  },
  save(key, remember, model) {
    this.key = key; this.model = model;
    try {
      sessionStorage.removeItem('bindery-key'); localStorage.removeItem('bindery-key');
      if (key) (remember ? localStorage : sessionStorage).setItem('bindery-key', key);
      localStorage.setItem('bindery-model', model);
    } catch {}
  },
  remembered() { try { return !!localStorage.getItem('bindery-key'); } catch { return false; } },
  async client(key = this.key) {
    this.sdk ||= await import('./vendor/anthropic.js').catch(() => { throw { code: 'offline' }; });
    // The key belongs to the person at this keyboard and goes only to Anthropic, so calling from the browser is intended.
    return new this.sdk.default({ apiKey: key, dangerouslyAllowBrowser: true });
  },
  problem(e) {
    const A = this.sdk;
    if (e?.code && !A) return e;
    if (!A || !(e instanceof A.APIError)) return e;
    if (e instanceof A.APIUserAbortError) return { code: 'cancelled' };
    if (e instanceof A.APIConnectionError) return { code: 'offline' };
    if (e instanceof A.PaymentRequiredError) return { code: "no_credit" };
    if (e instanceof A.AuthenticationError || e instanceof A.PermissionDeniedError) return { code: 'bad_key' };
    if (e instanceof A.RateLimitError) return { code: 'rate_limited' };
    if (e instanceof A.BadRequestError) return { code: 'bad_request', message: e.error?.error?.message || e.message };
    return { code: 'busy' };
  },
  async test(key, model) {
    try { await (await this.client(key)).models.retrieve(model); } catch (e) { throw this.problem(e); }
  },
  // Streams an answer. With `schema`, resolves the parsed JSON; otherwise {text, truncated}.
  async ask(input, { onText, signal, schema, effort = 'medium', cache = false } = {}) {
    try {
      const client = await this.client();
      let text = '';
      const stream = client.beta.messages.stream({
        model: this.model, max_tokens: 64000,
        // If a safety check stops a request, the API retries it once on the model it recommends.
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort, ...(schema && { format: { type: 'json_schema', schema } }) },
        ...(cache && { cache_control: { type: 'ephemeral' } }),
        messages: typeof input === 'string' ? [{ role: 'user', content: input }] : input,
      }, { signal });
      if (onText) stream.on('text', delta => { text += delta; onText(text); });
      const m = await stream.finalMessage();
      const full = m.content.filter(b => b.type === 'text').map(b => b.text).join('');
      if (m.stop_reason === 'refusal') throw { code: 'refused' };
      if (m.stop_reason === 'schema_enforcement_failed' || (schema && m.stop_reason !== 'end_turn')) throw { code: 'garbled' };
      if (!full.trim()) throw { code: 'empty' };
      if (!schema) return { text: full, truncated: m.stop_reason === 'max_tokens' };
      try { return JSON.parse(full); } catch { throw { code: 'garbled' }; }
    } catch (e) { throw this.problem(e); }
  },
};
