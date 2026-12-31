// Views and actions. Markup carries data-act (clicks) and data-b (fields bound to saved records).
'use strict';

const main = $('#main'), dlg = $('#dlg');
const busy = n => S.job && (!n || S.job.name === n);
const link = (view, arg) => `#${[view, S.bookId, arg].filter(Boolean).join('-')}`;
const go = (view, arg) => { const h = link(view, arg); if (location.hash === h) route(); else location.hash = h; };
const trouble = () => (S.trouble ? `<p class="note bad" role="alert">${esc(S.trouble)}</p>` : '');
const thinking = t => `<div class="row"><span class="think" role="status">${t}</span><button data-act="stop">Stop</button></div>`;
const area = (b, v, ph = '', rest = '') => `<textarea data-b="${b}" placeholder="${esc(ph)}" ${rest}>${esc(v)}</textarea>`;
let toastTimer;
function toast(t, act, label) {
  const el = $('#toast'); el.innerHTML = esc(t) + (act ? `<button data-act="${act}">${label}</button>` : ''); el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), act ? 9000 : 4500);
}
// In-page dialog. Resolves with the pressed button's value, or '' when dismissed.
function dialog(html) {
  if (dlg.open) dlg.close('');
  dlg.innerHTML = `<form method="dialog" class="stack">${html}</form>`; dlg.returnValue = ''; dlg.showModal();
  return new Promise(ok => dlg.addEventListener('close', () => ok(dlg.returnValue), { once: true }));
}
const sure = (title, text, yes) => dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button value="yes" class="main">${esc(yes)}</button><button value="">Cancel</button></div>`).then(v => v === 'yes');

/* ---------- Connecting Claude ---------- */
function connect() {
  const local = AI.mode ? AI.mode === 'local' : true;
  dialog(`<h2>Connect Claude</h2>
<label class="tick"><input type="radio" name="mode" value="local" ${local ? 'checked' : ''}><span><b>Claude Code on this computer</b><br>Uses the Claude plan you’re signed in to. No API key.</span></label>
<label class="tick"><input type="radio" name="mode" value="key" ${local ? '' : 'checked'}><span><b>Anthropic API key</b><br>Works on any device. Billed separately from a Claude plan.</span></label>
<div class="stack" data-mode="local" ${local ? '' : 'hidden'}><div class="note"><p>Open <b>Start Bindery</b> in your bindery folder and leave its window open while you write. If your browser asks to reach your local network, choose Allow.</p></div>
<p class="small">You’ll need Windows, <a href="https://claude.com/claude-code" target="_blank" rel="noopener">Claude Code</a> and the <a href="https://github.com/Belatechau/bindery" target="_blank" rel="noopener">Bindery folder</a>. Requests count towards your plan’s usage limits.</p></div>
<div class="stack" data-mode="key" ${local ? 'hidden' : ''}><p>Create a key in the <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">Claude Console</a> and paste it here.</p>
<label>API key<input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-..." value="${esc(AI.key)}"></label>
<label class="tick"><input type="checkbox" id="keep" ${!AI.key || AI.remembered() ? 'checked' : ''}><span>Remember it in this browser. Leave this off on a shared computer.</span></label>
${AI.key ? '<div><button type="button" class="bare" data-act="dropKey">Remove key</button></div>' : ''}</div>
<label>Model<select id="model">${Object.entries(MODELS).map(([k, v]) => `<option value="${k}" ${k === AI.model ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<p class="small">When you ask Claude for help, the relevant parts of your book are sent to Anthropic with the request.</p>
<p id="keymsg" role="alert" class="bad"></p>
<div class="row"><button type="button" class="ai" data-act="saveKey">Connect</button><button value="">Cancel</button></div>`);
}

/* ---------- Frame ---------- */
const TABS = [['world', 'Build the world'], ['bible', 'Story bible'], ['outline', 'Outline'], ['write', 'Write'], ['book', 'Book details']];
function head() {
  const b = book();
  $('#top').innerHTML = b
    ? `<div class="bar"><button data-act="library" aria-label="Back to library">Library</button><span class="name">${esc(b.title)}</span><span id="saved" role="status"></span><button data-act="connect">${AI.on() ? 'Claude settings' : 'Connect Claude'}</button></div>
<nav aria-label="Book">${TABS.map(([v, t]) => `<a href="${link(v)}" ${S.view === v ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`
    : `<div class="bar"><span class="brand">Bindery</span><span class="push"></span><button data-act="connect">${AI.on() ? 'Claude settings' : 'Connect Claude'}</button></div>`;
  Store.show();
}
function render() {
  document.title = book() ? `${book().title} · Bindery` : 'Bindery';
  head();
  main.innerHTML = Views[book() ? S.view : 'library']();
  if (S.view === 'world' && book()) endOfTalk();
}

const CLOTH = ['#8c1238', '#00707c', '#b8480b', '#2f3e9e', '#5b2a6e', '#3d3a36'];
const MOTIF = [
  [0, 1, 2, 3].map(i => `<path d="M${8 + i * 11} 100V${58}a${42 - i * 11} ${46 - i * 11} 0 0 1 ${84 - i * 22} 0v42"/>`).join(''),
  [0, 1, 2, 3, 4].map(i => `<path d="M0 ${24 + i * 17}q12.5-15 25 0t25 0t25 0t25 0"/>`).join(''),
  Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return `<path d="M${50 - 20 * Math.cos(a)} ${98 - 20 * Math.sin(a)}L${50 - 62 * Math.cos(a)} ${98 - 62 * Math.sin(a)}"/>`; }).join('') + '<circle cx="50" cy="98" r="13"/>',
  [0, 1, 2, 3].map(i => `<path d="M50 ${8 + i * 12}L${92 - i * 11} 54L50 ${100 - i * 12}L${8 + i * 11} 54z"/>`).join(''),
];
const pick = (id, a) => a[parseInt(hash(id), 36) % a.length];
const PICTURE = `<svg viewBox="0 0 480 420" role="img" aria-label="An open blank book with a pen resting across it">
<ellipse cx="240" cy="368" rx="206" ry="20" fill="#8c1238" opacity=".16"/>
<path d="M34 96q104-34 206 10q102-44 206-10v250q-104-30-206 12q-102-42-206-12z" fill="#8c1238"/>
<path d="M50 84q98-32 190 14v244q-92-42-190-14z" fill="#fff"/><path d="M430 84q-98-32-190 14v244q92-42 190-14z" fill="#fff"/>
<path d="M240 98q-26-14-54-20v242q30 8 54 22z" fill="#8c1238" opacity=".1"/><path d="M240 98q14-8 28-12v244q-16 6-28 12z" fill="#8c1238" opacity=".18"/>
<g fill="none" stroke="#8c1238" stroke-width="3" stroke-linecap="round" opacity=".3"><path d="M78 122q66-14 130 12M78 152q66-14 130 12M78 182q66-14 130 12M78 212q42-9 84 0"/></g>
<path d="M398 60v112l-13-12-13 12V58q14-2 26 2z" fill="#00707c"/>
<g transform="rotate(-36 330 250)"><rect x="236" y="240" width="172" height="19" rx="9" fill="#1d1216"/><rect x="236" y="243" width="172" height="5" rx="2" fill="#fff" opacity=".28"/><rect x="292" y="239" width="7" height="21" fill="#ffb3c4"/><path d="M238 241l-40 8.500l40 8.500z" fill="#00707c"/><path d="M198 249.500h26" stroke="#fff" stroke-width="1.500"/></g></svg>`;

/* ---------- Views ---------- */
const Views = {
  library() {
    const form = `<h1>${S.books.length ? 'Start another book' : 'What are you writing?'}</h1>
<label>Working title<input id="nt" required maxlength="120" placeholder="You can change it later" autocomplete="off"></label>
<label>Kind of book<input id="ng" maxlength="120" placeholder="Gothic mystery, space opera, family saga"></label>
<label>The idea so far<textarea id="ni" placeholder="A sentence or two, or leave it blank and Claude will help you find it"></textarea></label>
<div class="row"><button class="main">Start building the world</button><button type="button" data-act="openFile">Open a backup</button></div>
<p class="small">Books are kept in this browser, on this device. Save a backup from Book details now and then, because clearing your browser data erases them.</p>`;
    if (!S.books.length) return `<div class="lib"><div class="first"><div class="pic">${PICTURE}</div><form class="stack" id="newbook">${form}</form></div></div>`;
    return `<div class="pad"><h1>Your books</h1><div class="shelf">${S.books.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map(b => `<a class="cover" style="--c:${pick(b.id, CLOTH)}" href="#${b.last || 'world'}-${b.id}"><b>${esc(b.title)}</b><svg viewBox="0 0 100 100" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true">${pick(b.id + 'm', MOTIF)}</svg><span>${plural(b.words || 0, 'word')}</span></a>`).join('')}</div>
<form class="stack form" id="newbook" style="margin-top:64px">${form}</form></div>`;
  },

  world() {
    const t = TOPICS.find(x => x.id === S.arg) || TOPICS[0], turns = S.talks[t.id]?.turns || [], last = turns.at(-1);
    const answered = x => (S.talks[x.id]?.turns || []).filter(y => y.r === 'u').length, waiting = last?.r === 'u';
    const now = waiting ? null : last || { t: '', q: t.q, c: t.c }, next = TOPICS[TOPICS.indexOf(t) + 1];
    const fresh = new Set(last?.k || []);
    const kept = S.entries.slice().sort((a, b) => fresh.has(b.id) - fresh.has(a.id) || b.at - a.at);
    return `<div class="talk"><nav class="steps" aria-label="Topics"><div>${TOPICS.map(x => `<a href="${link('world', x.id)}" ${x === t ? 'aria-current="step"' : ''}><span>${x.name}</span><small>${S.talks[x.id]?.turns.some(y => y.enough) ? 'Ready' : answered(x) || ''}</small></a>`).join('')}</div></nav>
<section class="dialog">
${turns.length ? `<div class="was"><p class="c">${esc(t.q)}</p>${turns.slice(0, waiting ? undefined : -1).map(x => `<p class="${x.r}">${esc([x.t, x.q].filter(Boolean).join(' '))}</p>`).join('')}</div>` : ''}
${now ? `${now.t ? `<p>${esc(now.t)}</p>` : ''}
${fresh.size ? `<div class="note claude row"><span>Saved to the story bible: ${[...fresh].map(entry).filter(Boolean).map(e => `<a href="${link('bible', e.id)}">${esc(e.name)}</a>`).join(', ')}</span>${S.undo ? '<button class="bare push" data-act="undoRecord">Undo</button>' : ''}</div>` : ''}
<h1 class="q">${esc(now.q)}</h1>
<div class="opts">${(now.c || []).map(c => `<button data-act="choose" data-t="${esc(c)}">${esc(c)}</button>`).join('')}</div>
<label>Your answer<textarea id="answer" placeholder="Use your own words. Rough is fine.">${esc(S.answer)}</textarea></label>
<div class="row"><button class="ai" data-act="answer">Answer</button><button data-act="surprise">Surprise me</button><button class="bare" data-act="skip">Ask something else</button></div>` : busy('talk') ? thinking('Claude is thinking about your answer') : '<div class="row"><button class="ai" data-act="again">Ask Claude again</button><button data-act="takeBack">Change my answer</button></div>'}
${trouble()}
${last?.enough ? `<div class="note row"><span>There’s enough here to start writing. Keep going if you’re enjoying it.</span><a class="push" href="${next ? link('world', next.id) : link('outline')}">${next ? 'Next: ' + next.name : 'Go to the outline'}</a></div>` : ''}
</section>
<aside class="kept" aria-label="What we know"><h2>What we know</h2>${kept.length ? kept.map(e => `<a href="${link('bible', e.id)}" class="${fresh.has(e.id) ? 'new' : ''}"><b>${esc(e.name)}</b> <small>${KINDS[e.kind].one}</small><br><span class="small">${esc(e.summary)}</span></a>`).join('') : '<p class="small" style="padding-top:12px">People, places and rules appear here as you answer.</p>'}</aside></div>`;
  },

  bible() {
    const e = entry(S.arg), f = S.find.toLowerCase();
    const hit = x => !f || stable([x.name, x.aka, x.summary, x.fields, x.facts]).toLowerCase().includes(f);
    return `<div class="bible ${e ? 'one' : ''}"><nav aria-label="Story bible"><input id="find" type="search" placeholder="Search the story bible" aria-label="Search the story bible" value="${esc(S.find)}">
<div id="entries">${this.entries(hit)}</div></nav><section>${e ? this.entry(e) : `<div class="stack form"><h1>${S.entries.length ? 'Everything that is true in this book' : 'Nothing recorded yet'}</h1><p>Claude reads these records before it writes or checks a chapter, so correcting one here corrects what comes next.</p><p>Records fill in as you <a href="${link('world')}">build the world</a> and each time you record a finished chapter. You can also add your own from the list.</p></div>`}</section></div>`;
  },
  entries(hit = () => true) {
    return Object.entries(KINDS).map(([k, v]) => {
      const es = S.entries.filter(e => e.kind === k && hit(e)).sort((a, b) => a.name.localeCompare(b.name));
      return `<div class="row"><h3>${v.many}</h3><button class="bare push" data-act="addEntry" data-k="${k}" aria-label="Add ${v.one.toLowerCase()}">Add</button></div>` + es.map(e => `<a href="${link('bible', e.id)}" ${S.arg === e.id ? 'aria-current="true"' : ''}>${esc(e.name || 'Unnamed')}<small>${esc(e.summary)}</small></a>`).join('');
    }).join('');
  },
  entry(e) {
    const K = KINDS[e.kind], b = `entry|${e.id}|`, used = chapters().filter(c => mentions(e, c.text)), p = S.proposal?.id === e.id ? S.proposal : null;
    const from = s => (chapter(s) ? `Chapter ${chapterNo(s)}` : '');
    return `<div class="stack form"><a class="back" href="${link('bible')}">All records</a>
<label>${K.one}<input class="big" data-b="${b}name" value="${esc(e.name)}" placeholder="Name"></label>
<label>In one sentence${area(b + 'summary', e.summary)}</label>
<label>Other names, separated by commas<input data-b="${b}aka" value="${esc(e.aka)}" placeholder="Nicknames, titles, false names"></label>
<div class="two">${Object.entries(K.f).map(([k, l]) => `<label>${l}${area(b + 'fields.' + k, e.fields[k] || '')}</label>`).join('')}</div>
<div class="row">${busy('gaps') ? thinking('Claude is looking for what’s missing') : '<button class="ai" data-act="gaps">Suggest what’s missing</button>'}</div>${trouble()}
${p ? `<div class="note claude stack"><h3>Suggestions. Nothing is saved until you use it.</h3>${p.items.map((x, i) => `<div class="row" style="flex-wrap:nowrap;align-items:start"><span><b>${esc(x.label)}:</b> ${esc(x.t)}</span><button class="push" data-act="useGap" data-i="${i}">Use</button></div>`).join('') || '<p>All used.</p>'}<div><button class="bare" data-act="dropGap">Dismiss</button></div></div>` : ''}
<div><h2>Fixed details</h2><p class="small">Things that must never contradict each other: eye colour, ages, dates, distances.</p>
${e.facts.map((x, i) => `<div class="line"><textarea rows="1" data-b="${b}facts.${i}" aria-label="Detail ${i + 1}">${esc(x.t)}</textarea><small>${from(x.src)}</small><button class="bare" data-act="cutFact" data-i="${i}">Remove</button></div>`).join('')}
<button data-act="addFact" style="margin-top:10px">Add a detail</button></div>
${e.log.length ? `<div><h2>What has changed</h2><p class="small">Each change counts only for the chapters after it.</p>${e.log.map((x, i) => ({ x, i })).sort((a, z) => (chapter(a.x.src)?.order || 0) - (chapter(z.x.src)?.order || 0)).map(({ x, i }) => `<div class="line"><textarea rows="1" data-b="${b}log.${i}" aria-label="Change ${i + 1}">${esc(x.t)}</textarea><small>${from(x.src)}</small><button class="bare" data-act="cutLog" data-i="${i}">Remove</button></div>`).join('')}</div>` : ''}
${used.length ? `<p>Appears in ${used.map(c => `<a href="${link('write', c.id)}">${chapterNo(c.id)}. ${esc(chapterName(c))}</a>`).join(', ')}</p>` : ''}
<div><button class="bare" data-act="cutEntry">Delete this record</button></div></div>`;
  },

  outline() {
    const cs = chapters(), o = S.outline;
    const state = { empty: 'Not started', new: 'Not recorded', stale: 'Changed since recorded', done: 'Recorded' };
    return `<div class="pad stack"><h1>Outline</h1><p>One plan per chapter. Claude drafts from the plan and knows what is still to come, so it won’t give it away early.</p>
<ul class="plans">${cs.map((c, i) => `<li><span class="n">${i + 1}</span><div class="stack" style="gap:8px"><input data-b="chapter|${c.id}|title" value="${esc(c.title)}" placeholder="Chapter title" aria-label="Title of chapter ${i + 1}" style="font:600 19px var(--read)">${area(`chapter|${c.id}|plan`, c.plan, 'What happens, and what does it change?', `aria-label="Plan for chapter ${i + 1}"`)}<small>${plural(countWords(c.text), 'word')}. ${state[recorded(c)]}</small></div>
<div class="side"><button class="main" data-act="open" data-id="${c.id}">Write</button><button class="bare" data-act="move" data-id="${c.id}" data-d="-1" ${i ? '' : 'disabled'}>Move up</button><button class="bare" data-act="move" data-id="${c.id}" data-d="1" ${i < cs.length - 1 ? '' : 'disabled'}>Move down</button><button class="bare" data-act="cutChapter" data-id="${c.id}">Delete</button></div></li>`).join('')}</ul>
<div class="row"><button data-act="addChapter">Add a chapter</button></div>
<div class="note claude stack"><h2>Plan ahead with Claude</h2>
${busy('outline') ? thinking('Claude is outlining from your story bible') : `<div class="row"><label style="width:120px">Chapters<input id="on" type="number" min="1" max="40" value="6"></label><label style="flex:1 1 260px">Anything it should aim for<input id="ow" placeholder="End on the night of the flood"></label></div><div><button class="ai" data-act="outline">Suggest chapters</button></div>`}
${trouble()}
${o ? `<div class="stack">${o.map((c, i) => `<label class="tick"><input type="checkbox" data-pick="outline" data-i="${i}" ${c.on ? 'checked' : ''}><span><b>${esc(c.title)}</b><br><span style="white-space:pre-wrap">${esc(c.plan)}</span></span></label>`).join('')}<div class="row"><button class="ai" data-act="useOutline">Add the ticked chapters</button><button class="bare" data-act="dropOutline">Dismiss</button></div></div>` : ''}</div></div>`;
  },

  write() {
    const cs = chapters(), c = chapter(S.arg);
    if (!c) return `<div class="pad stack"><h1>No chapters yet</h1><p>Start with a blank page, or plan a few chapters first.</p><div class="row"><button class="main" data-act="addChapter" data-open="1">Start chapter 1</button><a href="${link('outline')}">Go to the outline</a></div></div>`;
    return `<div class="desk"><nav aria-label="Chapters">${cs.map((x, i) => `<a href="${link('write', x.id)}" ${x === c ? 'aria-current="page"' : ''}>${i + 1}. ${esc(chapterName(x))}<small>${plural(countWords(x.text), 'word')}</small></a>`).join('')}<button class="bare" data-act="addChapter" data-open="1">Add a chapter</button></nav>
<section class="sheet"><div class="head"><select id="jump" aria-label="Chapter">${cs.map((x, i) => `<option value="${x.id}" ${x === c ? 'selected' : ''}>${i + 1}. ${esc(chapterName(x))}</option>`).join('')}</select>
<input data-b="chapter|${c.id}|title" value="${esc(c.title)}" placeholder="Chapter title" aria-label="Chapter title">
<div class="row"><small id="count"></small><button class="bare" data-act="history">Earlier versions</button><button class="openhelp ai push" data-act="sheet">Claude</button></div></div>
<textarea id="text" spellcheck="true" aria-label="Chapter text" placeholder="Start writing, or ask Claude for a first draft from your plan.">${esc(c.text)}</textarea></section>
<aside class="help ${S.sheet ? 'on' : ''}" id="help">${this.help(c)}</aside></div>`;
  },
  help(c) {
    const tabs = [['plan', 'Plan'], ['ask', 'Claude'], ['check', 'Check'], ['cast', 'In scene']];
    return `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" data-act="tab" data-k="${k}" aria-selected="${S.tab === k}">${t}</button>`).join('')}<button class="close" data-act="sheet" aria-label="Close and return to the chapter">Close</button></div><div class="pane stack" role="tabpanel">${this['pane_' + S.tab](c)}</div>`;
  },
  pane_plan(c) {
    return `<label>What happens in this chapter${area(`chapter|${c.id}|plan`, c.plan, 'One beat per line', 'rows="8"')}</label>
${busy('plan') ? thinking('Claude is planning') : `<button class="ai" data-act="plan">Suggest a plan</button>`}${S.tab === 'plan' ? trouble() : ''}
${S.proposal?.plan && S.proposal.id === c.id ? `<div class="msg c">${esc(S.proposal.plan)}</div>${busy() ? '' : `<div class="row"><button data-act="usePlan">Use this plan</button><button class="bare" data-act="dropPlan">Dismiss</button></div>`}` : ''}
${openThreads(c).length ? `<div><h3>Loose ends from earlier chapters</h3><ul class="stack" style="gap:6px;margin-top:6px">${openThreads(c).map(x => `<li>${esc(x.t)} <small>Chapter ${chapterNo(x.id)}</small></li>`).join('')}</ul></div>` : ''}`;
  },
  pane_ask(c) {
    const ms = S.msgs[c.id] || [], unread = chapters().filter(x => x.order < c.order && ['new', 'stale'].includes(recorded(x)));
    return `${unread.length ? `<p class="note small">${unread.map(x => 'Chapter ' + chapterNo(x.id)).join(', ')} ${unread.length > 1 ? 'have' : 'has'} not been recorded since the last edit, so Claude may miss what happened there. Open it and use Check to record it.</p>` : ''}
${ms.map((m, i) => (m.r === 'u' ? `<div class="msg u">${esc(m.t)}</div>` : `<div class="msg c ${m.kind === 'chat' ? '' : 'p'}">${esc(m.t) || '…'}</div>${m.fresh?.length ? `<div class="note small"><b>New details Claude made up:</b><ul>${m.fresh.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}${m.cut ? '<p class="small bad">This stopped early. Use what’s here, then choose Continue.</p>' : ''}${m.live ? '' : m.used ? `<p class="small">${m.used}</p>` : `<div class="row">${{ rewrite: `<button data-act="put" data-i="${i}" data-how="swap">Replace the passage</button>`, draft: `<button data-act="put" data-i="${i}" data-how="end">Add to the chapter</button>`, continue: `<button data-act="put" data-i="${i}" data-how="at">Insert it</button>` }[m.kind] || ''}<button class="bare" data-act="copy" data-i="${i}">Copy</button></div>`}`)).join('')}
${busy('ask') ? thinking('Claude is working') : ''}${trouble()}
<p id="sel" class="small"></p>
<label>Ask a question, or say what you want from a draft<textarea id="ask" placeholder="Would Mara really forgive him here?">${esc(S.ask)}</textarea></label>
<button class="ai" data-act="chat">Ask</button>
<div class="row"><button data-act="draft">Draft this chapter</button><button data-act="continue">Continue from cursor</button><button data-act="rewrite">Rewrite selection</button></div>
<label>Draft length<select id="len">${[[400, 'A short passage'], [1000, 'About 1,000 words'], [2000, 'About 2,000 words'], [3500, 'About 3,500 words']].map(([n, t]) => `<option value="${n}" ${S.len === n ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  },
  pane_check(c) {
    const found = S.issues[c.id], state = recorded(c), r = S.review?.id === c.id ? S.review : null;
    const why = { empty: 'Write something first.', new: 'When the chapter is finished, let Claude note what the rest of the book must remember.', stale: 'You’ve edited this chapter since it was last recorded.', done: 'Recorded. Later chapters know what happened here.' }[state];
    const ticks = (k, title) => { const xs = r.items.map((x, i) => ({ ...x, i })).filter(x => x.k === k); return xs.length ? `<div><h3>${title}</h3>${xs.map(x => `<label class="tick"><input type="checkbox" data-pick="review" data-i="${x.i}" ${x.on ? 'checked' : ''}><span>${x.name ? `<b>${esc(x.name)}:</b> ` : ''}${esc(x.t)}</span></label>`).join('')}</div>` : ''; };
    return `<h2>Check for contradictions</h2><p class="small">Compares this chapter with the story bible and the chapters around it.</p>
${busy('check') ? thinking('Claude is reading the chapter') : `<button class="ai" data-act="check" ${state === 'empty' ? 'disabled' : ''}>Check this chapter</button>`}
${busy('record') ? '' : trouble()}
${found ? (found.length ? found.map((x, i) => `<div class="issue"><q>${esc(x.quote)}</q><p>${esc(x.problem)}</p><small>${esc(x.source)}${x.certain ? '' : '. Could be deliberate'}</small>${x.fix ? `<div class="fix">${esc(x.fix)}</div>` : ''}<div class="row"><button data-act="show" data-i="${i}">Show</button>${x.fix ? `<button data-act="fix" data-i="${i}">Use the fix</button>` : ''}${findEntry(x.entry) ? `<a href="${link('bible', findEntry(x.entry).id)}">Change the record</a>` : ''}<button class="bare" data-act="waive" data-i="${i}">Ignore</button></div></div>`).join('') : `<p class="note claude">${found.dealt ? 'You’ve dealt with everything Claude found.' : 'No contradictions found.'}</p>`) : ''}
<h2 style="margin-top:20px">Record what happened</h2><p class="small">${why}</p>
${busy('record') ? thinking('Claude is taking notes') : `<button class="${state === 'done' ? '' : 'ai'}" data-act="record" ${state === 'empty' ? 'disabled' : ''}>${state === 'done' ? 'Record it again' : 'Record this chapter'}</button>`}
${r ? `<div class="note claude stack"><p>Untick anything that’s wrong. Nothing is saved until you confirm.</p><label>Summary<textarea id="rsum" rows="6">${esc(r.summary)}</textarea></label>${ticks('new', 'New to the story bible')}${ticks('fact', 'New details')}${ticks('change', 'What changed')}${ticks('thread', 'Loose ends opened')}${ticks('closed', 'Loose ends tied up')}<div class="row"><button class="ai" data-act="keepReview">Save to the story bible</button><button class="bare" data-act="dropReview">Discard</button></div></div>` : c.summary ? `<label>Summary Claude uses for later chapters${area(`chapter|${c.id}|summary`, c.summary, '', 'rows="6"')}</label>` : ''}`;
  },
  pane_cast(c) {
    const here = S.entries.filter(e => mentions(e, c.text + '\n' + c.plan));
    return here.length ? here.map(e => `<div><h3><a href="${link('bible', e.id)}">${esc(e.name)}</a> <small>${KINDS[e.kind].one}</small></h3><div class="small" style="white-space:pre-wrap;color:inherit">${esc(entryText(e, c).split('\n').slice(1).map(l => l.trim().replace(/ \(the reader may[^)]*\)/, '')).join('\n') || e.summary)}</div></div>`).join('') : '<p class="small">Records for anyone or anything named in this chapter or its plan show up here, as they stand when the chapter opens.</p>';
  },

  book() {
    const b = book(), f = k => `book|${b.id}|${k}`, w = chapters().reduce((n, c) => n + countWords(c.text), 0), goal = +b.goal || 0;
    return `<div class="pad stack" style="max-width:900px"><h1>Book details</h1><p>Claude follows these in everything it writes. The interview fills them in as you talk.</p>
<div class="two"><label>Title<input data-b="${f('title')}" value="${esc(b.title)}"></label><label>Author name<input data-b="${f('author')}" value="${esc(b.author)}" placeholder="For the title page"></label><label>Kind of book<input data-b="${f('genre')}" value="${esc(b.genre)}"></label><label>Tone<input data-b="${f('tone')}" value="${esc(b.tone)}"></label><label>Point of view<input data-b="${f('pov')}" value="${esc(b.pov)}" placeholder="Close third person, one character per chapter"></label><label>Tense<input data-b="${f('tense')}" value="${esc(b.tense)}" placeholder="Past"></label></div>
<label>Premise${area(f('premise'), b.premise)}</label><label>Style${area(f('style'), b.style, 'Spelling, sentence length, humour, books it should feel like')}</label><label>Never do this${area(f('never'), b.never, 'No prologues. No dream sequences. Never harm the dog.')}</label>
<div class="row" style="align-items:end"><p><b style="font:700 40px/1 var(--read)">${w.toLocaleString()}</b> words${goal ? `, ${Math.round(100 * w / goal)}% of your goal` : ''}</p><label class="push" style="width:190px">Word goal<input type="number" min="0" step="1000" data-b="${f('goal')}" value="${esc(b.goal)}" placeholder="80000"></label></div>
<h2 style="margin-top:20px">Take it with you</h2><div class="row">${['docx|Word', 'epub|EPUB', 'md|Markdown'].map(x => x.split('|')).map(([k, t]) => `<button data-act="export" data-k="${k}" ${w ? '' : 'disabled'}>${t}</button>`).join('')}</div>
<div class="note stack"><h3>Backup</h3><p>This book exists only in this browser. A backup file holds everything, including the story bible, and opens again from the library on any device.</p><p class="small">${b.backed ? 'Last backup: ' + new Date(b.backed).toLocaleString() : 'No backup yet.'}</p><div><button class="main" data-act="backup">Save a backup</button></div></div>
<div><button class="bare" data-act="cutBook">Delete this book</button></div></div>`;
  },
};

/* ---------- Small repaints that leave the manuscript and its cursor alone ---------- */
const here = () => chapter(S.arg);
function paintHelp() {
  const c = here(), el = $('#help'); if (S.view !== 'write' || !c || !el) return;
  const pane = $('.pane', el), end = pane && pane.scrollHeight - pane.scrollTop - pane.clientHeight < 60, top = pane?.scrollTop || 0;
  const id = document.activeElement?.id;
  el.innerHTML = Views.help(c); const p = $('.pane', el);
  p.scrollTop = S.tab === 'ask' && end ? p.scrollHeight : top;
  if (id === 'ask') $('#ask')?.focus();
  showSel();
}
function paintLive() { const el = [...document.querySelectorAll('#help .msg.c')].at(-1), m = S.msgs[S.arg]?.at(-1); if (el && m && S.tab === 'ask') { el.textContent = m.t; el.scrollTop = el.scrollHeight; } }
const paintIf = v => () => { if (S.view === v) render(); };
function showCount() { const c = here(), el = $('#count'); if (c && el) { const n = plural(countWords(c.text), 'word'); el.textContent = n; const s = $('.desk nav [aria-current] small'); if (s) s.textContent = n; } }
function showSel() {
  const t = $('#text'), el = $('#sel'); if (!t || !el) return;
  const s = t.value.slice(t.selectionStart, t.selectionEnd).trim();
  el.textContent = s ? `Selected: “${s.length > 70 ? s.slice(0, 70) + '…' : s}”` : '';
}
function endOfTalk() { const d = $('.dialog'), q = $('.q'); if ((S.talks[S.arg]?.turns || []).length && d && q) q.scrollIntoView({ block: 'center' }); else if (d) d.scrollTop = d.scrollHeight; }

/* ---------- Manuscript edits ---------- */
async function keepVersion(c, why) {
  if (!c.text.trim()) return;
  const col = `books/${S.bookId}/versions`;
  await LocalDb.doc(`${col}/${newId()}`).set({ ch: c.id, text: c.text, at: Date.now(), why });
  const old = (await versions(c.id)).slice(20);
  for (const v of old) await LocalDb.doc(`${col}/${v.id}`).delete();
}
const versions = async ch => (await LocalDb.collection(`books/${S.bookId}/versions`).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(v => v.ch === ch).sort((a, b) => b.at - a.at);
// Goes through the browser's own editing, so Ctrl+Z works.
function swap(from, to, text) {
  const t = $('#text'); t.focus(); t.setSelectionRange(from, to);
  if (!document.execCommand('insertText', false, text)) { t.setRangeText(text, from, to, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); }
  reveal(from, from + text.length);
}
function locate(hay, needle) {
  if (!needle) return null;
  const flat = s => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\u00a0/g, ' ');
  const i = flat(hay).indexOf(flat(needle)); return i < 0 ? null : [i, i + needle.length];
}
function reveal(from, to) {
  const t = $('#text'); S.sheet = false; $('#help')?.classList.remove('on');
  t.focus({ preventScroll: true }); t.setSelectionRange(from, to);
  const m = document.createElement('div'), cs = getComputedStyle(t);
  m.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;width:${t.clientWidth}px;font:${cs.font};line-height:${cs.lineHeight};padding:${cs.padding}`;
  m.style.paddingBottom = 0; m.textContent = t.value.slice(0, from) + '|'; document.body.append(m);
  t.scrollTop = m.offsetHeight - t.clientHeight / 2; m.remove();
}

/* ---------- Asking Claude ---------- */
async function talk(topic, said) {
  const t = TOPICS.find(x => x.id === topic);
  if (said) { saveTalk(topic, [...(S.talks[topic]?.turns || []), { r: 'u', t: said }]); S.answer = ''; S.undo = null; }
  await job('talk', paintIf('world'), async signal => {
    const turns = S.talks[topic].turns, a = await AI.ask(Prompt.interview(t, turns), { signal, schema: Shape.interview });
    const saved = list(a.records).map(r => mergeRecord(unrecord(r), 'you', true)).filter(Boolean);
    const b = unpair(a.book), was = Object.fromEntries(Object.keys(b).map(k => [k, book()[k] || '']));
    if (Object.keys(b).length) edit('book', S.bookId, b, 0);
    S.undo = saved.length ? { saved, was } : null;
    saveTalk(topic, [...turns, { r: 'c', t: str(a.reply), q: str(a.question) || 'What else should I know?', c: list(a.choices).map(x => str(x, 200)).filter(Boolean).slice(0, 4), k: [...new Set(saved.map(x => x.id))], enough: !!a.enough }]);
  });
}
async function prose(kind, task, extra) {
  const c = here(), wish = S.ask.trim(), ms = (S.msgs[c.id] ||= []);
  if (!AI.on()) return connect();
  if (S.job) return toast('Claude is still working on the last request.');
  const label = { draft: 'Draft this chapter', continue: 'Continue from here', rewrite: 'Rewrite this passage' }[kind];
  const m = { r: 'c', kind, t: '', live: true, ...extra };
  ms.push({ r: 'u', kind, t: wish ? `${label}: ${wish}` : label }, m); S.ask = ''; S.tab = 'ask';
  await job('ask', paintHelp, async signal => {
    const cut = t => t.split(/\n*=== NEW DETAILS ===\n*/);
    try {
      const a = await AI.ask(Prompt.prose(c, task, wish), { signal, onText: t => { m.t = cut(t)[0].trim(); if (here() === c) paintLive(); } });
      const [body, notes = ''] = cut(a.text); m.t = body.trim(); m.cut = a.truncated;
      m.fresh = notes.split('\n').map(l => l.replace(/^[-*\s]+/, '').trim()).filter(Boolean);
    } catch (e) {
      if (e.code === 'refused' || !m.t) ms.splice(ms.indexOf(m), 1); else m.cut = true;
      if (!m.t) S.ask = wish;
      throw e;
    } finally { m.live = false; }
  });
}

/* ---------- Actions ---------- */
const A = {
  connect, stop() { S.job?.ctl.abort(); }, retrySave() { Store.retry(); }, library() { location.hash = ''; if (!location.hash) route(); },
  async saveKey(el) {
    const mode = $('input[name=mode]:checked').value, key = $('#key').value.trim(), model = $('#model').value, msg = $('#keymsg'), keep = $('#keep').checked;
    if (mode === 'key' && !key) { msg.textContent = 'Paste your API key first.'; return; }
    el.disabled = true; el.textContent = 'Connecting'; msg.textContent = '';
    try { if (mode === 'local') await AI.testLocal(); else await AI.test(key, model); AI.save(mode, model, key, keep); dlg.close('ok'); head(); toast('Claude is connected.'); }
    catch (e) { msg.textContent = e.code === 'bad_key' ? 'Anthropic didn’t accept that key. Check that you copied all of it.' : troubleFor(e); } finally { el.disabled = false; el.textContent = 'Connect'; }
  },
  dropKey() { AI.save(AI.mode === 'key' ? '' : AI.mode, AI.model, ''); dlg.close(''); head(); toast('Key removed from this browser.'); },
  openFile() {
    const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    f.onchange = async () => { try { const id = await Export.restore(f.files[0]); toast('Backup opened as a new book.'); location.hash = `#write-${id}`; } catch { toast('That file isn’t a Bindery backup.'); } };
    f.click();
  },

  choose(el) { const t = $('#answer'); t.value = [t.value.trim(), el.dataset.t].filter(Boolean).join('. '); S.answer = t.value; t.focus(); },
  answer() { const t = S.answer.trim(); if (!t) { $('#answer').focus(); return; } if (!AI.on()) return connect(); talk(topicId(), t); },
  surprise() { if (!AI.on()) return connect(); talk(topicId(), 'Surprise me: choose for me.'); },
  skip() { if (!AI.on()) return connect(); talk(topicId(), 'Skip this one. Ask me something else.'); },
  again() { talk(topicId()); },
  takeBack() { const k = topicId(), ts = S.talks[k].turns; S.answer = ts.at(-1).t; S.trouble = ''; saveTalk(k, ts.slice(0, -1)); render(); },
  undoRecord() {
    // Newest first, so a record touched twice ends at its original state.
    for (const { id, before } of S.undo.saved.slice().reverse()) { if (before) { const { id: _, ...data } = before; edit('entry', id, data, 0); } else if (entry(id)) remove('entry', id); }
    edit('book', S.bookId, S.undo.was, 0); S.undo = null;
    const k = topicId(), ts = S.talks[k].turns.slice(); ts[ts.length - 1] = { ...ts.at(-1), k: [] }; saveTalk(k, ts); render();
  },

  addEntry(el) { go('bible', create('entry', newEntry(el.dataset.k))); setTimeout(() => $('.big')?.focus(), 50); },
  async cutEntry() { const e = entry(S.arg); if (await sure(`Delete ${e.name || 'this record'}?`, 'Claude will no longer know about it. Your chapters don’t change.', 'Delete record')) { remove('entry', e.id); go('bible'); } },
  addFact() { const e = entry(S.arg); edit('entry', e.id, { facts: [...e.facts, { t: '', src: 'you' }] }); render(); [...document.querySelectorAll('[data-b*="|facts."]')].at(-1).focus(); },
  cutFact(el) { const e = entry(S.arg); edit('entry', e.id, { facts: e.facts.filter((_, i) => i !== +el.dataset.i) }); render(); },
  cutLog(el) { const e = entry(S.arg); edit('entry', e.id, { log: e.log.filter((_, i) => i !== +el.dataset.i) }); render(); },
  gaps() {
    const e = entry(S.arg); if (!e.name) return toast('Give it a name first.');
    job('gaps', paintIf('bible'), async signal => {
      const a = await AI.ask(Prompt.gaps(e), { signal, schema: Shape.gaps }), f = unpair(a.fields), K = KINDS[e.kind].f;
      S.proposal = { id: e.id, items: [...(!e.summary && str(a.summary) ? [{ k: 'summary', label: 'In one sentence', t: str(a.summary) }] : []), ...Object.keys(K).filter(k => f[k] && !e.fields[k]).map(k => ({ k, label: K[k], t: f[k] })), ...list(a.facts).map(x => str(x)).filter(Boolean).map(t => ({ k: '', label: 'Detail', t }))] };
    });
  },
  useGap(el) {
    const e = entry(S.arg), [x] = S.proposal.items.splice(+el.dataset.i, 1);
    edit('entry', e.id, x.k === 'summary' ? { summary: x.t } : x.k ? { fields: { ...e.fields, [x.k]: x.t } } : { facts: [...e.facts, { t: x.t, src: 'you' }] }); render();
  },
  dropGap() { S.proposal = null; render(); },

  addChapter(el) { const id = create('chapter', newChapter()); if (el.dataset.open) go('write', id); else { render(); $(`[data-b="chapter|${id}|title"]`)?.focus(); } },
  open(el) { go('write', el.dataset.id); },
  move(el) { const cs = chapters(), i = cs.findIndex(c => c.id === el.dataset.id), a = cs[i], b = cs[i + +el.dataset.d]; if (!b) return; const o = a.order; edit('chapter', a.id, { order: b.order }, 0); edit('chapter', b.id, { order: o }, 0); render(); },
  async cutChapter(el) {
    const c = chapter(el.dataset.id);
    if ((c.text.trim() || c.plan.trim()) && !(await sure(`Delete “${chapterName(c)}”?`, `Its ${plural(countWords(c.text), 'word')} can’t be recovered. Details it added to the story bible stay.`, 'Delete chapter'))) return;
    for (const v of await versions(c.id)) await LocalDb.doc(`books/${S.bookId}/versions/${v.id}`).delete();
    remove('chapter', c.id); tally(); render();
  },
  outline() {
    const n = Math.min(40, Math.max(1, +$('#on').value || 6)), wish = $('#ow').value.trim();
    job('outline', paintIf('outline'), async signal => { const a = await AI.ask(Prompt.outline(n, wish), { signal, schema: Shape.outline }); S.outline = list(a.chapters).map(c => ({ title: str(c.title, 200), plan: str(c.plan), on: true })); });
  },
  useOutline() { for (const c of S.outline) if (c.on) create('chapter', newChapter(c.title, c.plan)); S.outline = null; render(); },
  dropOutline() { S.outline = null; render(); },

  tab(el) { S.tab = el.dataset.k; if (!S.job) S.trouble = ''; paintHelp(); }, sheet() { S.sheet = !S.sheet; $('#help').classList.toggle('on', S.sheet); showSel(); },
  plan() {
    const c = here();
    job('plan', paintHelp, async signal => {
      S.proposal = { id: c.id, plan: '' };
      const a = await AI.ask(Prompt.plan(c, ''), { signal, onText: t => { S.proposal = { id: c.id, plan: t }; } }); S.proposal = { id: c.id, plan: a.text.trim() };
    });
  },
  usePlan() { const c = here(); edit('chapter', c.id, { plan: [c.plan.trim(), S.proposal.plan].filter(Boolean).join('\n') }); S.proposal = null; paintHelp(); },
  dropPlan() { S.proposal = null; paintHelp(); },
  draft() { prose('draft', here().text.trim() ? `The chapter is partly written. Carry on from where the text stops, in about ${S.len} words, covering the next part of the plan.` : `Write the opening of this chapter in about ${S.len} words, following the plan. If the plan fits in that length, finish the chapter.`); },
  continue() {
    const t = $('#text'), at = t.selectionEnd, tail = t.value.slice(at, at + 600);
    prose('continue', `Write about ${S.len} words that go directly after this passage:\n<before>\n${t.value.slice(Math.max(0, at - 1500), at) || '(the chapter starts here)'}\n</before>${tail.trim() ? `\nYour text must lead naturally into what follows it:\n<after>\n${tail}\n</after>` : ''}\nDo not repeat either passage.`, { at, near: t.value.slice(Math.max(0, at - 80), at) });
  },
  rewrite() {
    const t = $('#text'), orig = t.value.slice(t.selectionStart, t.selectionEnd);
    if (!orig.trim()) return toast('Select the passage in your chapter first.');
    prose('rewrite', `Rewrite this passage. Keep what happens, and keep roughly the same length unless told otherwise. It must still fit the text around it.\n<passage>\n${orig}\n</passage>`, { orig, at: t.selectionStart });
  },
  chat() {
    const c = here(), q = S.ask.trim(); if (!q) { $('#ask').focus(); return; }
    if (!AI.on()) return connect(); if (S.job) return toast('Claude is still working on the last request.');
    const ms = (S.msgs[c.id] ||= []), m = { r: 'c', kind: 'chat', t: '', live: true };
    ms.push({ r: 'u', kind: 'chat', t: q }); const turns = ms.filter(x => x.kind === 'chat' && x.t).slice(-21).map(x => ({ role: x.r === 'u' ? 'user' : 'assistant', content: x.t }));
    ms.push(m); S.ask = '';
    job('ask', paintHelp, async signal => {
      try { const a = await AI.ask([{ role: 'user', content: Prompt.chat(c) }, ...turns], { signal, cache: true, onText: t => { m.t = t; if (here() === c) paintLive(); } }); m.t = a.text.trim(); m.cut = a.truncated; }
      catch (e) { if (e.code === 'refused' || !m.t) { ms.splice(ms.length - 2, 2); S.ask = q; } throw e; } finally { m.live = false; }
    });
  },
  async put(el) {
    const c = here(), m = S.msgs[c.id][+el.dataset.i], t = $('#text'), v = t.value; let a, b, text = m.t;
    if (el.dataset.how === 'swap') {
      a = v.slice(m.at, m.at + m.orig.length) === m.orig ? m.at : v.indexOf(m.orig);
      if (a < 0) return toast('That passage has changed since. Copy the new version instead.');
      b = a + m.orig.length; text = m.orig.match(/^\s*/)[0] + text + m.orig.match(/\s*$/)[0];
    } else if (el.dataset.how === 'at') {
      a = v.slice(Math.max(0, m.at - m.near.length), m.at) === m.near ? m.at : m.near ? v.indexOf(m.near) + m.near.length : 0;
      if (m.near && !v.includes(m.near)) return toast('The text around that spot has changed. Copy it instead.');
      const before = v.slice(0, a), after = v.slice(a);
      b = a; text = (!before.trim() || before.endsWith('\n\n') || / $/.test(before) ? '' : /[.!?…"”’'*]$/.test(before) ? '\n\n' : before.endsWith('\n') ? '\n' : ' ') + text + (!after.trim() || after.startsWith('\n') ? '' : '\n\n');
    } else { a = b = v.trimEnd().length; b = v.length; text = (v.trim() ? '\n\n' : '') + text; }
    await keepVersion(c, 'Before adding Claude’s text');
    if (here() !== c) return;
    m.used = 'Added to the chapter. Ctrl+Z undoes it.'; swap(a, b, text); paintHelp(); $('#text').focus();
  },
  copy(el) { navigator.clipboard.writeText(S.msgs[S.arg][+el.dataset.i].t).then(() => toast('Copied.'), () => toast('Your browser blocked copying. Select the text instead.')); },

  check() {
    const c = here();
    job('check', paintHelp, async signal => { delete S.issues[c.id]; const a = await AI.ask(Prompt.check(c), { signal, schema: Shape.check, effort: 'high' }); S.issues[c.id] = list(a.issues).filter(x => str(x.problem)); });
  },
  show(el) { const r = locate($('#text').value, S.issues[S.arg][+el.dataset.i].quote); if (r) reveal(...r); else toast('Those words aren’t in the chapter any more.'); },
  async fix(el) {
    const c = here(), xs = S.issues[c.id], x = xs[+el.dataset.i]; if (!locate($('#text').value, x.quote)) return toast('Those words aren’t in the chapter any more.');
    await keepVersion(c, 'Before a continuity fix'); const r = here() === c && locate($('#text').value, x.quote); if (!r) return;
    swap(...r, x.fix); xs.splice(xs.indexOf(x), 1); xs.dealt = true; paintHelp(); toast('Fixed. Ctrl+Z undoes it.');
  },
  waive(el) { const xs = S.issues[S.arg]; xs.splice(+el.dataset.i, 1); xs.dealt = true; paintHelp(); },
  record() {
    const c = here(), mark = hash(c.text);
    job('record', paintHelp, async signal => {
      const a = await AI.ask(Prompt.record(c), { signal, schema: Shape.record, effort: 'high' });
      const line = (k, xs) => list(xs).filter(x => str(x.text) && findEntry(x.name)).map(x => ({ k, name: findEntry(x.name).name, id: findEntry(x.name).id, t: str(x.text, 500), on: true }));
      const added = list(a.new).map(unrecord).filter(r => str(r.name)).map(r => ({ k: 'new', name: str(r.name, 120), t: str(r.summary), rec: r, on: true }));
      const fresh = new Set(added.map(x => normName(x.name)));
      const loose = (k, xs) => list(xs).filter(x => str(x.text) && !findEntry(x.name) && fresh.has(normName(x.name))).map(x => ({ k, name: str(x.name, 120), t: str(x.text, 500), on: true }));
      const open = openThreads(c);
      S.review = { id: c.id, mark, summary: str(a.summary), items: [...added, ...line('fact', a.facts), ...loose('fact', a.facts), ...line('change', a.changes), ...loose('change', a.changes), ...list(a.threads).map(t => str(t, 400)).filter(Boolean).map(t => ({ k: 'thread', t, on: true })), ...list(a.closed).filter(t => open.some(o => sameFact(o.t, str(t)))).map(t => ({ k: 'closed', t: str(t), on: true }))] };
    });
  },
  keepReview() {
    const r = S.review, c = here(), on = r.items.filter(x => x.on);
    // Replace whatever an earlier reading of this chapter left behind.
    for (const e of S.entries) if ([...e.facts, ...e.log].some(x => x.src === c.id)) edit('entry', e.id, { facts: e.facts.filter(x => x.src !== c.id), log: e.log.filter(x => x.src !== c.id) }, 0);
    for (const x of on) if (x.k === 'new') mergeRecord(x.rec, c.id, false);
    for (const x of on) {
      const e = ['fact', 'change'].includes(x.k) && (entry(x.id) || findEntry(x.name)); if (!e) continue;
      const k = x.k === 'fact' ? 'facts' : 'log'; if (!e[k].some(y => sameFact(y.t, x.t))) edit('entry', e.id, { [k]: [...e[k], { t: x.t, src: c.id }] }, 0);
    }
    edit('chapter', c.id, { summary: $('#rsum').value.trim(), threads: on.filter(x => x.k === 'thread').map(x => x.t), closed: on.filter(x => x.k === 'closed').map(x => x.t), mark: r.mark }, 0);
    S.review = null; paintHelp(); toast('Saved to the story bible.');
  },
  dropReview() { S.review = null; paintHelp(); },
  async history() {
    const c = here(), vs = await versions(c.id);
    const v = await dialog(`<h2>Earlier versions</h2>${vs.length ? '<p class="small">Bindery keeps the last 20 versions from before Claude’s text went in, or before you restored one.</p>' + vs.map(x => `<div class="note"><b>${new Date(x.at).toLocaleString()}</b> <small>${plural(countWords(x.text), 'word')}. ${esc(x.why)}</small><p class="small">${esc(x.text.slice(0, 140))}…</p><button value="${x.id}">Restore</button></div>`).join('') : '<p>None yet. A copy is kept each time Claude’s text goes into the chapter.</p>'}<div><button value="">Close</button></div>`);
    const x = vs.find(y => y.id === v); if (!x || here() !== c) return;
    await keepVersion(c, 'Before restoring'); swap(0, $('#text').value.length, x.text); toast('Restored.');
  },

  async export(el) { try { Store.flush(); await Export[el.dataset.k](); } catch (e) { console.error(e); toast('That export didn’t work. Try again.'); } },
  backup() { Export.backup(); render(); },
  async cutBook() {
    const b = book(); if (!(await sure(`Delete “${b.title}”?`, 'This erases every chapter and the whole story bible from this browser. Save a backup first if there’s any chance you’ll want it.', 'Delete book'))) return;
    const id = b.id; for (const k of ['chapters', 'entries', 'talks', 'versions']) for (const d of (await LocalDb.collection(`books/${id}/${k}`).get()).docs) await LocalDb.doc(`books/${id}/${k}/${d.id}`).delete();
    location.hash = ''; closeBook(); remove('book', id); route();
  },
};
const topicId = () => (TOPICS.some(t => t.id === S.arg) ? S.arg : TOPICS[0].id);
function tally() { const n = S.chapters.reduce((s, c) => s + countWords(c.text), 0); if (book() && book().words !== n) edit('book', S.bookId, { words: n, at: Date.now() }, 2500); }

/* ---------- Events ---------- */
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) { if (el.closest('form')) e.preventDefault(); A[el.dataset.act](el); } });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'text') { const c = here(); edit('chapter', c.id, { text: t.value, at: Date.now() }); Drafts.put(c.id, t.value); showCount(); tally(); return; }
  if (t.id === 'ask') S.ask = t.value; else if (t.id === 'answer') S.answer = t.value; else if (t.id === 'rsum') S.review.summary = t.value;
  else if (t.id === 'find') { S.find = t.value; const f = S.find.toLowerCase(); $('#entries').innerHTML = Views.entries(x => stable([x.name, x.aka, x.summary, x.fields, x.facts]).toLowerCase().includes(f)); }
  if (!t.dataset.b) return;
  const [kind, id, key] = t.dataset.b.split('|'), [k, sub] = key.split('.'), row = rows(kind).find(r => r.id === id); if (!row) return;
  edit(kind, id, { [k]: sub === undefined ? t.value : Array.isArray(row[k]) ? row[k].map((x, i) => (i === +sub ? { ...x, t: t.value } : x)) : { ...row[k], [sub]: t.value } });
  if (kind === 'book' && k === 'title') $('#top .name').textContent = t.value;
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'mode') { for (const x of document.querySelectorAll('[data-mode]')) x.hidden = x.dataset.mode !== t.value; $('#keymsg').textContent = ''; }
  if (t.id === 'jump') go('write', t.value); else if (t.id === 'len') S.len = +t.value;
  else if (t.dataset.pick) (t.dataset.pick === 'review' ? S.review.items : S.outline)[+t.dataset.i].on = t.checked;
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'newbook') return; e.preventDefault();
  const id = create('book', { title: $('#nt').value.trim(), genre: $('#ng').value.trim(), premise: $('#ni').value.trim(), words: 0, at: Date.now() });
  navigator.storage?.persist?.(); location.hash = `#world-${id}`;
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { if (e.target.id === 'answer') A.answer(); if (e.target.id === 'ask') A.chat(); } });
document.addEventListener('selectionchange', () => { if (document.activeElement?.id === 'text') showSel(); });
addEventListener('pagehide', () => Store.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); });
addEventListener('beforeunload', e => { Store.flush(); if (Store.failed) e.preventDefault(); });

/* ---------- Loading and moving between views ---------- */
let subs = [], loading = null;
function closeBook() { S.job?.ctl.abort(); S.job = null; subs.forEach(f => f()); subs = []; Store.flush(); loading = null; Object.assign(S, { bookId: '', entries: [], chapters: [], talks: {}, msgs: {}, issues: {}, review: null, proposal: null, outline: null, undo: null, trouble: '', ask: '', answer: '', find: '' }); }
function openBook(id) {
  closeBook(); S.bookId = id;
  const watch = (col, take) => new Promise((ok, no) => {
    let first = true; const base = `books/${id}/${col}`;
    subs.push(LocalDb.collection(base).onSnapshot(s => { if (S.bookId !== id) return; const moved = take(Store.read(s, base)); if (first) { first = false; ok(); } else if (moved) outside(); }, no));
  });
  const into = k => rowsNow => { const was = stable(S[k].slice().sort((a, b) => (a.id < b.id ? -1 : 1))), now = rowsNow.sort((a, b) => (a.id < b.id ? -1 : 1)); if (stable(now) === was) return false; S[k] = now; return true; };
  return (loading = Promise.all([watch('entries', into('entries')), watch('chapters', into('chapters')), watch('talks', ds => { const t = Object.fromEntries(ds.map(d => [d.id, d])); if (stable(t) === stable(S.talks)) return false; S.talks = t; return true; })]).then(() => { if (S.bookId === id && S.chapters.filter(Drafts.recover).length) toast('Recovered writing that hadn’t been saved.'); }));
}
// Another tab changed this book. Take the change, but never pull a field out from under someone typing.
function outside() {
  const t = $('#text'), c = here();
  if (t && c && S.view === 'write') { if (t.value !== c.text) { const [a, b] = [t.selectionStart, t.selectionEnd]; t.value = c.text; t.setSelectionRange(a, b); showCount(); } if (!$('#help').contains(document.activeElement)) paintHelp(); return; }
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) render();
}
async function route() {
  const [view, id, arg = ''] = location.hash.slice(1).split('-');
  Store.flush();
  if (!id || !TABS.some(([v]) => v === view) || !S.books.some(b => b.id === id)) { if (S.bookId) closeBook(); S.view = 'library'; render(); return; }
  if (S.bookId !== id) { main.innerHTML = '<p class="wait">Opening your book</p>'; await openBook(id); } else if (loading) await loading;
  if (S.bookId !== id) return;
  if (arg !== S.arg || view !== S.view) { S.trouble = ''; S.answer = ''; S.sheet = false; if (view !== 'write' && S.view !== 'write' && S.job?.name !== 'talk') S.proposal = null; }
  S.view = view; S.arg = arg;
  if (view === 'world') S.arg = topicId();
  if (view === 'write' && !here()) S.arg = (chapter(book().ch) || chapters().at(-1))?.id || '';
  if (view === 'write' && S.arg && book().ch !== S.arg) edit('book', id, { ch: S.arg });
  if (book().last !== view && view !== 'book') edit('book', id, { last: view });
  render(); showCount(); main.scrollTop = 0;
}
AI.load();
LocalDb.collection('books').onSnapshot(s => {
  const now = Store.read(s, 'books'), same = stable(now) === stable(S.books); S.books = now;
  if (!S.booksReady) { S.booksReady = true; addEventListener('hashchange', route); route(); } else if (!same && S.view === 'library' && !$('#newbook :focus')) render();
}, () => { main.innerHTML = '<p class="wait">Bindery can’t store books in this browser window. Private windows often block storage, so try a normal one.</p>'; });
