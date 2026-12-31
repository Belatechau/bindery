// Getting the book out: Word, EPUB, Markdown, and a full backup that can be opened again.
'use strict';

const fileName = t => (t || 'book').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'book';
function saveFile(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const HERE = document.currentScript.src;
let zipping;
const zip = () => (zipping ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = new URL('vendor/jszip.js', HERE);
  s.onload = () => ok(); s.onerror = () => { zipping = null; no(new Error('jszip')); };
  document.head.append(s);
})).then(() => new JSZip());

// Characters XML can't hold are dropped; everything else is escaped.
const xml = t => esc(String(t).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ''));
const paras = t => t.replace(/\r/g, '').split(/\n+/).map(p => p.trim()).filter(Boolean);
const isBreak = p => /^(\*\s*){3,}$|^#$|^-{3,}$/.test(p);
const runs = p => p.split(/(\*[^*\n]+\*)/).filter(Boolean).map(s => (/^\*[^*]+\*$/.test(s) ? { i: true, t: s.slice(1, -1) } : { t: s }));
const heading = (c, i) => (c.title ? `${i + 1}. ${c.title}` : `Chapter ${i + 1}`);
const written = () => chapters().filter(c => c.text.trim());

const Export = {
  md() {
    const b = book();
    saveFile(fileName(b.title) + '.md', `# ${b.title}\n${b.author ? `\nby ${b.author}\n` : ''}\n` + written().map((c, i) => `## ${heading(c, i)}\n\n${c.text.trim()}\n`).join('\n'), 'text/markdown');
  },
  async docx() {
    const b = book(), z = await zip();
    const run = r => `<w:r>${r.i ? '<w:rPr><w:i/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(r.t)}</w:t></w:r>`;
    const p = (inner, style, extra = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${inner}</w:p>`;
    const body = [p(run({ t: b.title }), 'Title'), b.author ? p(run({ t: b.author }), 'Break') : ''];
    written().forEach((c, i) => {
      body.push(p(run({ t: heading(c, i) }), 'Heading1'));
      let first = true;
      for (const t of paras(c.text)) { const br = isBreak(t); body.push(br ? p(run({ t: '* * *' }), 'Break') : p(runs(t).map(run).join(''), '', first ? '<w:ind w:firstLine="0"/>' : '')); first = br; }
    });
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const style = (id, name, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    z.file('[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
    z.file('_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
    z.file('word/_rels/document.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    z.file('word/styles.xml', `${H}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:line="480" w:lineRule="auto"/><w:ind w:firstLine="720"/></w:pPr></w:style>${style('Title', 'Title', '<w:spacing w:before="3600" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="48"/>')}${style('Heading1', 'heading 1', '<w:keepNext/><w:pageBreakBefore/><w:spacing w:before="1200" w:after="480"/><w:ind w:firstLine="0"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="32"/>')}${style('Break', 'Scene Break', '<w:ind w:firstLine="0"/><w:jc w:val="center"/>', '')}</w:styles>`);
    z.file('word/document.xml', `${H}<w:document ${W}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    return this.done(z, 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  },
  async epub() {
    const b = book(), z = await zip(), cs = written(), X = '<?xml version="1.0" encoding="UTF-8"?>';
    const page = (title, inner) => `${X}<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${xml(title)}</title><link rel="stylesheet" href="s.css"/></head><body>${inner}</body></html>`;
    z.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    z.file('META-INF/container.xml', `${X}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
    z.file('b/s.css', 'h1{text-align:center;margin:3em 0 2em}p{margin:0;text-indent:1.4em}h1+p,.b+p{text-indent:0}.b{text-align:center;text-indent:0;margin:1.2em 0}');
    cs.forEach((c, i) => z.file(`b/c${i}.xhtml`, page(heading(c, i), `<h1>${xml(heading(c, i))}</h1>` + paras(c.text).map(t => (isBreak(t) ? '<p class="b">* * *</p>' : `<p>${runs(t).map(r => (r.i ? `<em>${xml(r.t)}</em>` : xml(r.t))).join('')}</p>`)).join(''))));
    z.file('b/nav.xhtml', page('Contents', `<nav epub:type="toc"><h1>${xml(b.title)}</h1><ol>${cs.map((c, i) => `<li><a href="c${i}.xhtml">${xml(heading(c, i))}</a></li>`).join('')}</ol></nav>`));
    z.file('b/book.opf', `${X}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">bindery-${b.id}</dc:identifier><dc:title>${xml(b.title)}</dc:title><dc:language>${xml(b.lang || 'en')}</dc:language>${b.author ? `<dc:creator>${xml(b.author)}</dc:creator>` : ''}<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="s.css" media-type="text/css"/>${cs.map((c, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine><itemref idref="nav"/>${cs.map((c, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`);
    return this.done(z, 'epub', 'application/epub+zip');
  },
  async done(z, ext, mimeType) { saveFile(`${fileName(book().title)}.${ext}`, await z.generateAsync({ type: 'blob', mimeType, compression: 'DEFLATE' })); },
  backup() {
    const { id, ...b } = book();
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    saveFile(`${fileName(b.title)} backup ${day}.json`, JSON.stringify({ bindery: 1, book: b, chapters: S.chapters, entries: S.entries, talks: Object.values(S.talks) }, null, 1), 'application/json');
    edit('book', id, { backed: Date.now() }, 0);
  },
  // Rebuilds a book from a backup under a new id. Every value is checked, since the file could have been edited.
  async restore(file) {
    const d = JSON.parse(await file.text());
    if (d?.bindery !== 1 || !d.book) throw new Error('not a backup');
    const id = newId(), base = `books/${id}`, ok = v => /^[a-z0-9]{4,40}$/.test(v), S1 = v => (typeof v === 'string' ? v : ''), T = v => list(v).filter(x => typeof x === 'string');
    const b = {}; for (const [k, v] of Object.entries(d.book)) if (['string', 'number'].includes(typeof v)) b[k] = v;
    const put = (p, v) => LocalDb.doc(p).set(v);
    for (const c of list(d.chapters)) if (ok(c?.id)) await put(`${base}/chapters/${c.id}`, { title: S1(c.title), plan: S1(c.plan), text: S1(c.text), summary: S1(c.summary), mark: S1(c.mark), threads: T(c.threads), closed: T(c.closed), order: +c.order || 0, at: +c.at || 0 });
    const notes = v => list(v).filter(f => typeof f?.t === 'string').map(f => ({ t: f.t, src: S1(f.src) }));
    for (const e of list(d.entries)) if (ok(e?.id) && Object.hasOwn(KINDS, e.kind)) await put(`${base}/entries/${e.id}`, { kind: e.kind, name: S1(e.name), aka: S1(e.aka), summary: S1(e.summary), src: S1(e.src), at: +e.at || 0, facts: notes(e.facts), log: notes(e.log), fields: Object.fromEntries(Object.keys(KINDS[e.kind].f).map(k => [k, S1(e.fields?.[k])]).filter(([, v]) => v)) });
    for (const t of list(d.talks)) if (TOPICS.some(x => x.id === t?.id)) await put(`${base}/talks/${t.id}`, { turns: list(t.turns).filter(x => x && typeof x === 'object').map(x => ({ r: x.r === 'u' ? 'u' : 'c', t: S1(x.t), q: S1(x.q), c: T(x.c), k: T(x.k), enough: !!x.enough })) });
    const row = { ...b, title: S1(b.title) || "Restored book", at: Date.now() };
    await put(base, row);
    if (!S.books.some(x => x.id === id)) S.books.push({ ...row, id });
    return id;
  },
};
