// Everything Claude is told, and how its answers are checked before they are used.
'use strict';

const TOPICS = [
  { id: 'spark', name: 'The idea', about: 'the premise: what the book is about, its genre, its tone, and what makes it worth telling', q: 'What picture, person or question made you want to write this book?', c: ['A person who finds something they were never meant to see', 'A place I keep imagining', 'A question I can’t answer about people'] },
  { id: 'place', name: 'Where and when', about: 'the main setting: places, era, landscape, climate, daily life and how people get around', q: 'Your first scene opens. Where are we, and what would someone standing there notice first?', c: ['A crowded city with a buried past', 'A remote place cut off by weather', 'Somewhere ordinary where one thing is off'] },
  { id: 'rules', name: 'How it works', about: 'the hard rules of this world: magic, technology, faith, law, class or money, with their limits and costs. In a realistic book, the rules of the family, job or town', q: 'What can people do here, or never do here, that would surprise a visitor?', c: ['There is a power, and using it costs something', 'A technology changed everything', 'It’s our world, but this community has its own rules'] },
  { id: 'power', name: 'Who holds power', about: 'peoples, families, institutions and factions, what each wants, and the history between them', q: 'Who decides how things are run here, and who wishes they didn’t?', c: ['An old family losing its grip', 'An institution everyone depends on', 'Nobody, and that is the problem'] },
  { id: 'cast', name: 'The people', about: 'the main characters: names, looks, voices, wants, fears, secrets and ties to one another', q: 'Who is your story about, and what do they want badly enough to make a mistake?', c: ['Someone trying to go home', 'Someone hiding who they were', 'Two people who need opposite things'] },
  { id: 'trouble', name: 'The trouble', about: 'the central conflict, stakes, what sets it off, what could go wrong and a sense of the ending', q: 'What goes wrong first, and why can’t they just walk away?', c: ['They caused it', 'Someone they love is caught in it', 'Walking away costs more'] },
  { id: 'voice', name: 'How it’s told', about: 'point of view, tense, prose style, reading level, humour, and what the writer never wants to see on the page', q: 'Whose voice is telling this, and how should it feel to read?', c: ['Close third person, past tense', 'First person, looking back', 'Several people take turns'] },
];

const FACTS_ARE_LAW = 'The records are the truth of this book. Never contradict them. If the writer asks for something that does, say so.';

function entryText(e, c, brief) {
  const out = [`[${KINDS[e.kind].one}] ${e.name}${e.aka ? ` (also called ${e.aka})` : ''}: ${e.summary || 'no summary yet'}`];
  if (brief) return out[0];
  for (const [k, label] of Object.entries(KINDS[e.kind].f)) if (e.fields[k]) out.push(`  ${label}${k === 'secret' ? ' (the reader may not know this yet; do not reveal it unless the plan says to)' : ''}: ${e.fields[k]}`);
  for (const f of e.facts) if (known(f.src, c)) out.push(`  - ${f.t}`);
  const log = e.log.filter(l => chapter(l.src) && known(l.src, c)).sort((a, b) => chapter(a.src).order - chapter(b.src).order);
  for (const l of log) out.push(`  - Since chapter ${chapterNo(l.src)}: ${l.t}`);
  return out.join('\n');
}

// The book as it stands when chapter `c` opens. Nothing from later chapters leaks in, except as a labelled plan.
function context(c, { later = false, room = 150000 } = {}) {
  const b = book(), all = chapters(), past = c ? all.filter(x => x.order < c.order) : all, parts = [];
  const about = [['Title', b.title], ['Genre', b.genre], ['Premise', b.premise], ['Tone', b.tone], ['Point of view', b.pov], ['Tense', b.tense], ['Style', b.style], ['Never do this', b.never]].filter(([, v]) => v);
  parts.push('<book>\n' + about.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n</book>');

  const near = c ? [c.title, c.plan, c.text, past.at(-1)?.text].join('\n') : '';
  const live = S.entries.filter(e => e.name && known(e.src, c)).map(e => ({ e, hot: !c || mentions(e, near) })).sort((a, z) => z.hot - a.hot);
  let left = room * 0.6;
  const recs = live.map(({ e }) => { let t = entryText(e, c); if (bytes(t) > left) t = entryText(e, c, true); left -= bytes(t); return t; });
  parts.push('<records>\n' + (recs.join('\n') || 'Nothing recorded yet.') + '\n</records>');

  left = room * 0.4;
  const story = past.slice().reverse().map(x => {
    const head = `Chapter ${chapterNo(x.id)}, ${chapterName(x)}: `;
    let t = x.summary || (x.text.trim() ? (bytes(x.text) < left - 12000 ? 'full text follows.\n' + x.text : 'written, but not summarised.') : 'not written yet. Plan: ' + (x.plan || 'none'));
    left -= bytes(t); return head + t;
  }).reverse();
  if (story.length) parts.push('<story_so_far>\n' + story.join('\n') + '\n</story_so_far>');
  const loose = openThreads(c);
  if (loose.length) parts.push('<loose_ends>\n' + loose.map(x => '- ' + x.t).join('\n') + '\n</loose_ends>');
  if (c) {
    const prev = past.filter(x => x.text.trim()).at(-1);
    if (prev) parts.push(`<end_of_previous_chapter>\n${prev.text.slice(-6000)}\n</end_of_previous_chapter>`);
    const next = all.filter(x => x.order > c.order);
    if (next.length) parts.push('<later_chapters note="Do not use these events early. Do not block them either.">\n' + next.map(x => `Chapter ${chapterNo(x.id)}, ${chapterName(x)}: ${(later && x.summary) || x.plan || 'no plan'}`).join('\n') + '\n</later_chapters>');
  }
  return parts.join('\n\n');
}
const thisChapter = c => `<this_chapter number="${chapterNo(c.id)}" title="${c.title}">\n<plan>\n${c.plan || 'No plan.'}\n</plan>\n<text>\n${c.text || 'Nothing written yet.'}\n</text>\n</this_chapter>`;

const FIELD_GUIDE = 'In "fields", use only the keys for that kind. ' + Object.entries(KINDS).map(([k, v]) => `${k}: ${Object.entries(v.f).map(([f, l]) => `${f} (${l.toLowerCase()})`).join(', ')}`).join('; ') + '. "summary" is one sentence. "facts" are short fixed details, one per string.';

/* Answer shapes. The API enforces these, so nothing has to be fished out of prose. */
const text = { type: 'string' }, texts = { type: 'array', items: text };
const obj = p => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
const arr = items => ({ type: 'array', items });
const pairs = keys => arr(obj({ key: { type: 'string', enum: keys }, text }));
const FIELDS = pairs([...new Set(Object.values(KINDS).flatMap(k => Object.keys(k.f)))]);
const BOOK_KEYS = ['genre', 'premise', 'tone', 'pov', 'tense', 'style', 'never'];
const RECORD = { kind: { type: 'string', enum: Object.keys(KINDS) }, name: text, summary: text, facts: texts, fields: FIELDS };
const Shape = {
  interview: obj({ reply: text, question: text, choices: texts, records: arr(obj({ ...RECORD, replaces: texts })), book: pairs(BOOK_KEYS), enough: { type: 'boolean' } }),
  gaps: obj({ summary: text, fields: FIELDS, facts: texts }),
  outline: obj({ chapters: arr(obj({ title: text, plan: text })) }),
  check: obj({ issues: arr(obj({ quote: text, problem: text, source: text, entry: text, fix: text, certain: { type: 'boolean' } })) }),
  record: obj({ summary: text, new: arr(obj(RECORD)), facts: arr(obj({ name: text, text })), changes: arr(obj({ name: text, text })), threads: texts, closed: texts }),
};
const unpair = a => Object.fromEntries(list(a).filter(x => str(x.text)).map(x => [x.key, str(x.text)]));
const unrecord = r => ({ ...r, fields: unpair(r.fields) });

const Prompt = {
  interview: (t, turns) => `You are interviewing a novelist to help them build the world of their book. The current topic is ${t.about}.

${context(null)}

<conversation topic="${t.name}">
${[{ r: 'c', q: t.q }, ...turns].slice(-24).map(x => (x.r === 'u' ? 'Writer: ' + x.t : 'You: ' + [x.t, x.q].filter(Boolean).join(' '))).join('\n')}
</conversation>

Respond to the writer's last message.
- Record only what the writer said, agreed to, or asked you to choose. Your own ideas belong in the choices until they pick one.
- If the writer says to surprise them, choose something specific that fits, say what you chose, and record it.
- If they skip, record nothing and ask something different.
- If their answer contradicts a record, do not record it. Your question should name the clash and ask which is right. When they settle it, record the new version and list the outdated facts, word for word, in "replaces".
- If they simply change their mind, do the same: record the new version with "replaces".
- Use the existing name exactly when you add to an existing record.
- Then ask one question. Build on what they just said, and prefer questions whose answers cause trouble for the characters or set limits on the world. Never ask what is already recorded.
- Offer 3 choices: specific, different from each other, true to this book, under 14 words each, written as answers the writer could give.
- Set "enough" to true once this topic could support a first draft.

"reply" is one or two sentences reacting to what they said, without flattery. "question" is one question. ${FIELD_GUIDE} In "book", include only what the writer has just settled: genre, premise, tone, pov (point of view), tense, style, or never (things to avoid).`,

  gaps: e => `Help a novelist fill in one story bible entry.

${context(null)}

The entry to complete is "${e.name}" (${KINDS[e.kind].one}). Suggest content for these empty parts only: ${[...(e.summary ? [] : ['summary']), ...Object.keys(KINDS[e.kind].f).filter(k => !e.fields[k])].join(', ') || 'none, so suggest facts only'}. Add up to 3 new fixed details that would be useful in scenes. Be specific, fit the records, and create possibilities for the plot. ${FACTS_ARE_LAW}

${FIELD_GUIDE} Leave "summary" empty if it is not in the list.`,

  outline: (n, wish) => `Outline the next ${n} chapters of this novel.

${context(null)}
${wish ? `\nThe writer asks: ${wish}\n` : ''}
Continue from the chapters that already exist; do not repeat them. In each chapter something must change because of a choice someone makes, and the world's rules and the characters' wants should drive events. ${FACTS_ARE_LAW}

"plan" is 3 to 6 short lines, one beat per line.`,

  plan: (c, wish) => `Plan chapter ${chapterNo(c.id)} of this novel.

${context(c)}

${thisChapter(c)}
${wish ? `\nThe writer asks: ${wish}\n` : ''}
Write 4 to 8 beats, one per line, each starting with "- ". Each beat says who does what, and what it changes. Pick up a loose end where it fits naturally. ${FACTS_ARE_LAW} Reply with the beats only.`,

  prose: (c, task, wish) => `You are drafting prose for a novelist, in their voice.

${context(c)}

${thisChapter(c)}

<task>
${task}${wish ? `\nThe writer adds: ${wish}` : ''}
</task>

- ${FACTS_ARE_LAW} Characters know only what they have learned by this point.
- Match the voice, rhythm, tense and point of view of the writer's existing text. If there is none, follow the book's style notes.
- Write scenes: concrete detail, action, and dialogue that sounds different for each speaker. Avoid stock phrases, summary, and closing lines that explain the meaning.
- Follow the plan and stop where the task ends. Do not use events planned for later chapters.
- Separate paragraphs with a blank line. Mark a scene break with * * * on its own line. Use *asterisks* for italics and no other formatting. No heading.
- Reply with the prose only. If you had to invent a lasting fact that is not in the records (a name, date, injury, place), add a last line reading === NEW DETAILS === and list each one below it, starting with "- ".`,

  chat: c => `You are a novelist's assistant and first reader, talking with them while they write.

${context(c)}

${thisChapter(c)}

Answer from the records and the text. ${FACTS_ARE_LAW} If something is not established, say that it isn't before suggesting anything. Be candid and specific, and keep it short unless asked for more. Use plain text without Markdown. The writer's messages follow.`,

  check: c => `Check one chapter of a novel for continuity errors.

${context(c, { later: true })}

${thisChapter(c)}

Find places where the text contradicts the records, the earlier chapters, a later chapter that is already written, or itself. Look at names and spelling, appearance, ages, relationships, who knows what, where people and objects are, injuries, time of day, dates and travel time, the world's rules and their costs, how each character speaks, point of view and tense.

Report only real contradictions that you can point to. Something new is not an error, and neither is a character who lies or is mistaken. Do not comment on style. An empty list is a good answer.

- "quote": the exact words from the text, copied character for character, under 200 characters.
- "problem": what clashes, in one or two sentences.
- "source": where the established fact comes from, for example "Mara's record" or "Chapter 2".
- "entry": the record's exact name, or empty.
- "fix": a replacement for the quoted words, or empty if it needs the writer's decision.
- "certain": false if it could be deliberate.`,

  record: c => `Read a finished chapter and note what the rest of the novel must remember.

${context(c)}

${thisChapter(c)}

${S.entries.filter(e => e.src === c.id).length ? `Records already made from an earlier reading of this chapter; reuse these exact names: ${S.entries.filter(e => e.src === c.id).map(e => e.name).join(', ')}.\n\n` : ''}Note only what is in the text and could matter later. Skip anything the records already say. Do not record what a character merely claims or guesses as if it were true.
- "summary": 80 to 160 words, past tense: what happened, who learned what, and how things stand at the end.
- "new": records for named or recurring people, places, groups, rules, objects and past events that have no record yet.
- "facts": lasting details about existing records, such as eye colour, a birthday, or a layout.
- "changes": how someone or something is different at the end: injuries, location, possessions, knowledge, relationships, deaths.
- "threads": questions or promises this chapter opens.
- "closed": loose ends listed above that this chapter resolves, copied word for word.

${FIELD_GUIDE}`,
};

const TROUBLE = {
  cancelled: '', bad_key: 'Anthropic didn’t accept your API key. Check it under Connect Claude.', no_credit: 'Your Anthropic account is out of credit. Add some in the Claude Console, then try again.',
  local_off: 'Couldn’t reach the helper on this computer. Open “Start Bindery” in your bindery folder, keep its window open, and choose Allow if your browser asks about local network access.',
  local_signin: 'Claude Code isn’t signed in. Open a terminal, run claude, and sign in. Then try again.', plan_limit: 'You’ve reached your Claude plan’s usage limit for now. Your work is safe; try again after it resets.',
  offline: 'Couldn’t reach Claude. Check your internet connection, then try again.', rate_limited: 'Your Anthropic account has hit its rate limit. Wait a minute, then try again.',
  busy: 'Claude is having trouble answering right now. Try again in a minute.', refused: 'Claude declined this one. Try changing what you asked for.',
  garbled: 'Claude’s answer came back incomplete. Try again.', empty: 'Claude came back with nothing. Try asking for something smaller.',
};
const troubleFor = e => (e?.code === 'local_failed' ? 'Claude Code couldn’t answer: ' + e.message : e?.code === 'bad_request' ? 'Anthropic turned the request down: ' + e.message : TROUBLE[e?.code] ?? 'Something went wrong on this page. Try again.');

// One request at a time. `work` gets an abort signal; `paint` redraws the part of the page waiting on it.
async function job(name, paint, work) {
  if (S.job) { toast('Claude is still working on the last request.'); return; }
  if (!AI.on()) { connect(); return; }
  const ctl = new AbortController(), mine = (S.job = { name, ctl }), at = S.bookId;
  S.trouble = ''; paint();
  try {
    await work(ctl.signal);
  } catch (e) {
    if (!e?.code) console.error(e);
    if (S.bookId === at) S.trouble = troubleFor(e);
  } finally {
    if (S.job === mine) S.job = null;
    if (S.bookId === at) paint();
  }
}
