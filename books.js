// ============================================================
// Bücher (Reiter Erkenntnisse → Bücher)
// ============================================================
// books/<id>.json        Buch im Schema lebensapp-book/1 – nur gelesen, lokal in IndexedDB (zu groß für localStorage)
// books/<id>.state.json  Lesestand und eigene Notizen – über Store/Sync wie days/, Konflikte pro Abschnitt
// Wird vor app.js geladen; auf oberster Ebene daher keine Aufrufe von Funktionen aus app.js.

const BOOK_SCHEMA = 'lebensapp-book/1';
const bookPath = (id) => `books/${id}.json`;
const bookStatePath = (id) => `books/${id}.state.json`;
const INTRO_ID = 'intro';

const booksUi = { mode: null, book: null, view: 'chapters', theme: null, section: null, query: '', openChapters: new Set(), interpOpen: false, msg: '', openedAt: 0 };
const bookMem = {};          // id → { sha, size, data, flat, byId }
let booksLoaded = null;      // Promise: lokaler Cache aus IndexedDB geladen

// ---------- IndexedDB ----------

const BookDB = {
  db: null,
  open() {
    if (!this.db) {
      this.db = new Promise((resolve, reject) => {
        const r = indexedDB.open('lebensapp-books', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('books');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    }
    return this.db;
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction('books', mode);
      const req = fn(t.objectStore('books'));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  },
  get: (k) => BookDB.run('readonly', (s) => s.get(k)),
  put: (k, v) => BookDB.run('readwrite', (s) => s.put(v, k)),
  del: (k) => BookDB.run('readwrite', (s) => s.delete(k)),
  keys: () => BookDB.run('readonly', (s) => s.getAllKeys()),
};
const bookKey = (id) => `${repoKey()}:${id}`;

/** Buch für die schnelle Navigation aufbereiten: flache Abschnittsliste und Index. */
function prepareBook(entry) {
  entry.flat = [];
  for (const ch of entry.data.books) for (const s of ch.sections) entry.flat.push({ s, ch });
  entry.byId = new Map(entry.flat.map((x, i) => [x.s.id, i]));
  return entry;
}

/** Bücher dieses Repos aus IndexedDB in den Speicher holen (einmal pro Start). */
function loadCachedBooks() {
  if (!booksLoaded) {
    booksLoaded = (async () => {
      if (!('indexedDB' in window)) return 0;
      const prefix = `${repoKey()}:`;
      let n = 0;
      for (const k of await BookDB.keys()) {
        if (typeof k !== 'string' || !k.startsWith(prefix)) continue;
        const v = await BookDB.get(k);
        if (v && v.data) { bookMem[k.slice(prefix.length)] = prepareBook({ sha: v.sha, size: v.size, data: v.data }); n++; }
      }
      return n;
    })().catch((e) => { console.warn('Bücher-Cache:', e.message); return 0; });
  }
  return booksLoaded;
}

async function storeBook(id, sha, data, size) {
  bookMem[id] = prepareBook({ sha, size, data });
  try { await BookDB.put(bookKey(id), { sha, size, data }); } catch (e) { console.warn('Buch nicht lokal gespeichert:', e.message); }
}

/** Prüft das Schema; liefert eine verständliche Fehlermeldung oder null. */
function bookProblem(b) {
  if (!b || typeof b !== 'object') return 'Die Datei ist kein JSON-Objekt.';
  if (b.schema !== BOOK_SCHEMA) return `Falsches Format: erwartet „${BOOK_SCHEMA}“.`;
  if (!b.id || !/^[a-z0-9][a-z0-9-]*$/.test(b.id)) return 'Es fehlt eine gültige „id“ (Kleinbuchstaben, Ziffern, Bindestriche).';
  if (!Array.isArray(b.books) || !b.books.length) return 'Es fehlen die Kapitel („books“).';
  for (const ch of b.books) {
    if (!Array.isArray(ch.sections) || !ch.sections.length) return `Kapitel ${ch.nr ?? '?'} hat keine Abschnitte.`;
    for (const s of ch.sections) if (!s.id || typeof s.text !== 'string') return `Ein Abschnitt in Kapitel ${ch.nr ?? '?'} hat keine „id“ oder keinen „text“.`;
  }
  return null;
}

/** Verzeichnis books/ abgleichen: Lesestände wie Tagesdateien, Bücher nur bei neuem sha. */
async function ensureBooks() {
  await loadCachedBooks();
  const files = await GH.listDir('books');
  const idx = {}, sidx = {};
  for (const f of files) {
    let m = /^(.+)\.state\.json$/.exec(f.name);
    if (m) { sidx[m[1]] = f.sha; continue; }
    m = /^(.+)\.json$/.exec(f.name);
    if (m) idx[m[1]] = f.sha;
  }
  meta.bindex = idx;
  saveMeta();
  let changed = false;
  for (const [id, sha] of Object.entries(sidx)) {
    const path = bookStatePath(id);
    if (Store.isPending(path)) continue;
    const cached = Store.get(path);
    if (cached && cached.sha === sha) continue;
    const f = await GH.getFile(path);
    if (f && !Store.isPending(path)) { Store.put(path, f.data, f.sha); changed = true; }
  }
  for (const [id, sha] of Object.entries(idx)) {
    if (bookMem[id] && bookMem[id].sha === sha) continue;
    const text = await GH.getRaw(bookPath(id));
    if (text == null) continue;
    let data = null;
    try { data = JSON.parse(text); } catch { continue; }
    if (bookProblem(data)) continue;
    await storeBook(id, sha, data, text.length);
    changed = true;
  }
  for (const id of Object.keys(bookMem)) {
    if (id in idx) continue;
    delete bookMem[id];
    BookDB.del(bookKey(id)).catch(() => {});
    changed = true;
  }
  return changed;
}

// ---------- Lesestand ----------

const bookState = (id) => { const f = Store.get(bookStatePath(id)); return (f && f.data) || { bookId: id, sections: {} }; };
const secState = (id, sid) => (bookState(id).sections || {})[sid] || {};

function changeBookState(id, fn) {
  const d = clone(bookState(id));
  d.bookId = id;
  d.sections = d.sections || {};
  fn(d);
  d.updatedAt = isoLocal();
  meta.commitMsg = Object.assign(meta.commitMsg || {}, { [bookStatePath(id)]: `book: ${id}` });
  Store.change(bookStatePath(id), d);
}

/** Abschnitt ändern; leere Felder entfallen, updatedAt bleibt für das Zusammenführen stehen. */
function setSection(id, sid, patch) {
  changeBookState(id, (d) => {
    const s = { ...(d.sections[sid] || {}), ...patch, updatedAt: isoLocal() };
    for (const k of Object.keys(s)) if (s[k] === false || s[k] === '' || s[k] == null) delete s[k];
    d.sections[sid] = s;
  });
}

/** Zwei Geräte: pro Abschnitt gewinnt die jüngere Änderung, Position nach Zeitpunkt. */
function mergeBookState(remote, local) {
  const r = remote || {}, l = local || {};
  const sections = { ...(r.sections || {}) };
  for (const [sid, s] of Object.entries(l.sections || {})) {
    if (!sections[sid] || (s.updatedAt || '') >= (sections[sid].updatedAt || '')) sections[sid] = s;
  }
  const rp = r.position, lp = l.position;
  const position = !rp ? lp : !lp ? rp : ((lp.at || '') >= (rp.at || '') ? lp : rp);
  return { bookId: l.bookId || r.bookId, updatedAt: [l.updatedAt, r.updatedAt].filter(Boolean).sort().pop(), position, sections };
}

function bookProgress(id) {
  const b = bookMem[id];
  const st = bookState(id).sections || {};
  const read = b ? b.flat.filter((x) => (st[x.s.id] || {}).read).length : 0;
  return { read, total: b ? b.flat.length : 0 };
}

/** Wo weiterlesen: letzte Position, sonst erster ungelesener Abschnitt. */
function resumeId(id) {
  const b = bookMem[id];
  if (!b) return null;
  const pos = (bookState(id).position || {}).sectionId;
  if (pos && (pos === INTRO_ID || b.byId.has(pos))) return pos;
  const st = bookState(id).sections || {};
  const next = b.flat.find((x) => !(st[x.s.id] || {}).read);
  return next ? next.s.id : b.flat[0].s.id;
}

const sectionTitle = (x) => (x ? `${x.s.id}${x.s.title ? ` ${x.s.title}` : ''}` : '');
const bookSettings = () => Object.assign({ hideInterp: true, dailyThought: false }, config.bookSettings);

// ---------- Navigation ----------

function openSection(id, sid) {
  booksUi.mode = 'books';
  booksUi.book = id;
  booksUi.section = sid;
  booksUi.interpOpen = !bookSettings().hideInterp;
  booksUi.openedAt = Date.now();
  LS.set('la.ui.notesMode', 'books');
  changeBookState(id, (d) => { d.position = { sectionId: sid, at: isoLocal() }; });
  if (ui.tab !== 'notes') setTab('notes'); else { render(); window.scrollTo(0, 0); }
}

/** Nachbarabschnitt (über Kapitelgrenzen); markiert den aktuellen beim Weiterblättern als gelesen. */
function stepSection(dir) {
  const id = booksUi.book, b = bookMem[id];
  if (!b) return;
  const cur = booksUi.section;
  let next = null;
  if (cur === INTRO_ID) next = dir > 0 ? b.flat[0].s.id : null;
  else {
    const i = b.byId.get(cur);
    if (dir > 0 && !secState(id, cur).read) setSection(id, cur, { read: true, readAt: isoLocal() });
    const j = i + dir;
    next = j >= 0 && j < b.flat.length ? b.flat[j].s.id : (j < 0 && b.data.intro ? INTRO_ID : null);
  }
  if (next) { haptic(); openSection(id, next); } else if (dir > 0) { booksUi.msg = 'Ende des Buches erreicht.'; softRender(); }
}

// ---------- Ansichten ----------

function notesSwitch() {
  const mode = booksMode() ? 'books' : 'notes';
  const set = (m) => { booksUi.mode = m; LS.set('la.ui.notesMode', m); if (m === 'books') { booksUi.section = null; } render(); window.scrollTo(0, 0); };
  return h('div', { class: 'segmented' },
    h('button', { type: 'button', class: mode === 'notes' ? 'on' : '', onclick: () => set('notes') }, 'Erkenntnisse'),
    h('button', { type: 'button', class: mode === 'books' ? 'on' : '', onclick: () => set('books') }, 'Bücher'));
}

function booksMode() {
  if (booksUi.mode == null) booksUi.mode = LS.get('la.ui.notesMode', 'notes');
  return booksUi.mode === 'books';
}

function viewBooks() {
  if (booksLoaded == null) loadCachedBooks().then((n) => { if (n && ui.tab === 'notes') softRender(); });
  const b = booksUi.book && bookMem[booksUi.book];
  if (b && booksUi.section) return readerView(booksUi.book, b);
  if (b) return bookView(booksUi.book, b);
  booksUi.book = null;
  return shelfView();
}

function progressBar(p) {
  return h('div', { class: 'bar thin' }, h('i', { style: `width:${p.total ? Math.round((p.read / p.total) * 100) : 0}%` }));
}

function shelfView() {
  const ids = Object.keys(bookMem).sort((a, b) => bookMem[a].data.title.localeCompare(bookMem[b].data.title));
  const waiting = Object.keys(meta.bindex || {}).filter((id) => !bookMem[id]);
  return h('div', {},
    h('h1', {}, 'Erkenntnisse'),
    notesSwitch(),
    ids.length ? h('div', { class: 'shelf' }, ids.map((id) => {
      const bk = bookMem[id].data, p = bookProgress(id), rid = resumeId(id);
      const rx = rid === INTRO_ID ? null : bookMem[id].flat[bookMem[id].byId.get(rid)];
      return h('div', { class: 'book-card' },
        h('button', { type: 'button', class: 'book-open', onclick: () => { booksUi.book = id; booksUi.section = null; booksUi.query = ''; render(); window.scrollTo(0, 0); } },
          h('b', {}, bk.title), h('span', { class: 'muted' }, bk.author || ''),
          h('small', { class: 'muted' }, `${p.read} / ${p.total} gelesen`), progressBar(p)),
        h('button', { type: 'button', class: 'btn primary block', onclick: () => openSection(id, rid) },
          `Weiterlesen · ${rid === INTRO_ID ? 'Einleitung' : sectionTitle(rx)}`));
    })) : null,
    waiting.length ? h('p', { class: 'hint' }, `${waiting.length} Buch${waiting.length > 1 ? 'er' : ''} wird geladen …`) : null,
    !ids.length && !waiting.length ? h('p', { class: 'hint' }, 'Noch kein Buch. Importieren kannst du eines unter Setup → Bücher.') : null);
}

/** Zeile in Listen: Nummer, Titel, Kernsatz, Marker. Langer Druck schaltet „gelesen“ um. */
function sectionRow(id, x, extra) {
  const st = secState(id, x.s.id);
  const el = h('button', { type: 'button', class: 'sec-row' },
    h('span', { class: 'sec-nr' }, x.s.id),
    h('span', { class: 'sec-main' },
      h('b', {}, x.s.title || `Abschnitt ${x.s.nr ?? ''}`),
      h('small', {}, extra || x.s.keyQuote || x.s.text.slice(0, 120))),
    h('span', { class: 'sec-marks' }, st.read ? h('i', { class: 'm-read' }, '✓') : null, st.note ? h('i', { class: 'm-note' }, '●') : null, st.fav ? h('i', { class: 'm-fav' }, '★') : null));
  pressable(el, () => openSection(id, x.s.id), () => { setSection(id, x.s.id, st.read ? { read: false, readAt: null } : { read: true, readAt: isoLocal() }); softRender(); });
  return el;
}

const BOOK_VIEWS = { chapters: 'Kapitel', themes: 'Themen', start: 'Einstieg', notes: 'Notizen', favs: 'Favoriten' };

function bookView(id, b) {
  const bk = b.data, p = bookProgress(id), rid = resumeId(id);
  const st = bookState(id).sections || {};
  const q = booksUi.query.trim().toLowerCase();
  let body;
  if (q) {
    const hits = b.flat.filter((x) => `${x.s.text} ${x.s.title || ''} ${x.s.gist || ''} ${x.s.interpretation || ''} ${(st[x.s.id] || {}).note || ''}`.toLowerCase().includes(q));
    body = [h('p', { class: 'subhead first' }, `${hits.length} Treffer`), h('div', { class: 'sec-list' }, hits.slice(0, 200).map((x) => sectionRow(id, x)))];
  } else if (booksUi.view === 'chapters') {
    body = [
      bk.intro ? h('button', { type: 'button', class: 'sec-row intro', onclick: () => openSection(id, INTRO_ID) },
        h('span', { class: 'sec-nr' }, '·'), h('span', { class: 'sec-main' }, h('b', {}, bk.intro.title || 'Einleitung'), h('small', {}, bk.intro.author || ''))) : null,
      bk.books.map((ch) => {
        const open = booksUi.openChapters.has(ch.nr);
        const done = ch.sections.filter((s) => (st[s.id] || {}).read).length;
        return h('div', { class: `chapter${open ? ' open' : ''}` },
          h('button', { type: 'button', class: 'chapter-head', onclick: () => { if (open) booksUi.openChapters.delete(ch.nr); else booksUi.openChapters.add(ch.nr); softRender(); } },
            h('span', {}, h('b', {}, ch.title || `Kapitel ${ch.nr}`), h('small', {}, `${done} / ${ch.sections.length}`)), h('span', { class: 'chev' }, '›')),
          open ? [ch.summary ? h('p', { class: 'hint chapter-sum' }, ch.summary) : null,
            h('div', { class: 'sec-list' }, ch.sections.map((s) => sectionRow(id, b.flat[b.byId.get(s.id)])))] : null);
      }),
    ];
  } else if (booksUi.view === 'themes') {
    const themes = bk.themes || [];
    const t = themes.find((x) => x.id === booksUi.theme);
    if (t) {
      const list = b.flat.filter((x) => (x.s.themes || []).includes(t.id))
        .sort((a, c) => ((a.s.themes[0] === t.id ? 0 : 1) - (c.s.themes[0] === t.id ? 0 : 1)) || (b.byId.get(a.s.id) - b.byId.get(c.s.id)));
      body = [h('button', { type: 'button', class: 'link', onclick: () => { booksUi.theme = null; softRender(); } }, '‹ Alle Themen'),
        h('h2', {}, t.label), t.description ? h('p', { class: 'hint' }, t.description) : null,
        h('div', { class: 'sec-list' }, list.map((x) => sectionRow(id, x)))];
    } else {
      body = h('div', { class: 'theme-grid' }, themes.map((x) => h('button', { type: 'button', class: 'theme-tile', onclick: () => { booksUi.theme = x.id; softRender(); window.scrollTo(0, 0); } },
        h('b', {}, x.label), h('small', { class: 'muted' }, `${b.flat.filter((y) => (y.s.themes || []).includes(x.id)).length} Abschnitte`),
        x.description ? h('span', {}, x.description) : null)));
    }
  } else if (booksUi.view === 'start') {
    const ids = (bk.startPath && bk.startPath.ids) || [];
    body = [bk.startPath && bk.startPath.title ? h('p', { class: 'hint' }, bk.startPath.title) : null,
      h('div', { class: 'sec-list' }, ids.filter((x) => b.byId.has(x)).map((x) => sectionRow(id, b.flat[b.byId.get(x)])))];
    if (!ids.length) body = h('p', { class: 'hint' }, 'Dieses Buch hat keinen Einstiegspfad.');
  } else if (booksUi.view === 'notes') {
    const list = b.flat.filter((x) => (st[x.s.id] || {}).note).sort((a, c) => ((st[c.s.id].updatedAt || '') > (st[a.s.id].updatedAt || '') ? 1 : -1));
    body = list.length ? h('div', { class: 'sec-list' }, list.map((x) => sectionRow(id, x, st[x.s.id].note))) : h('p', { class: 'hint' }, 'Noch keine eigenen Gedanken notiert.');
  } else {
    const list = b.flat.filter((x) => (st[x.s.id] || {}).fav);
    body = list.length ? h('div', { class: 'sec-list' }, list.map((x) => sectionRow(id, x))) : h('p', { class: 'hint' }, 'Noch keine Favoriten. In der Leseansicht mit ★ markieren.');
  }
  const rx = rid === INTRO_ID ? null : b.flat[b.byId.get(rid)];
  return h('div', {},
    h('button', { type: 'button', class: 'link back', onclick: () => { booksUi.book = null; render(); window.scrollTo(0, 0); } }, '‹ Bücher'),
    h('h1', { class: 'book-title' }, bk.title),
    h('p', { class: 'muted book-author' }, [bk.author, `${p.read} / ${p.total} gelesen`].filter(Boolean).join(' · ')),
    progressBar(p),
    h('button', { type: 'button', class: 'btn primary block resume', onclick: () => openSection(id, rid) }, `Weiterlesen · ${rid === INTRO_ID ? 'Einleitung' : sectionTitle(rx)}`),
    h('input', { type: 'search', placeholder: 'Suchen in Text, Deutung, eigenen Notizen …', value: booksUi.query,
      onchange: (e) => { booksUi.query = e.target.value; render(); }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } }),
    q ? null : h('div', { class: 'segmented book-views' }, Object.entries(BOOK_VIEWS).map(([k, label]) => h('button', {
      type: 'button', class: booksUi.view === k ? 'on' : '', onclick: () => { booksUi.view = k; booksUi.theme = null; softRender(); },
    }, label))),
    body,
    h('button', { type: 'button', class: 'btn block book-claude', onclick: () => copyText(bookForClaude(id), `${id}-notizen.md`) }, 'Notizen und Favoriten für Claude kopieren'));
}

/** Text mit hervorgehobenem Kernsatz. */
function quoteText(s) {
  const i = s.keyQuote ? s.text.indexOf(s.keyQuote) : -1;
  if (i < 0) return h('div', { class: 'read-text' }, s.text);
  return h('div', { class: 'read-text' }, s.text.slice(0, i), h('mark', {}, s.keyQuote), s.text.slice(i + s.keyQuote.length));
}

let noteTimer = null;

function readerView(id, b) {
  const bk = b.data, sid = booksUi.section;
  const intro = sid === INTRO_ID;
  const x = intro ? null : b.flat[b.byId.get(sid)];
  if (!intro && !x) { booksUi.section = null; return bookView(id, b); }
  const s = intro ? null : x.s;
  const st = intro ? {} : secState(id, sid);
  const i = intro ? -1 : b.byId.get(sid);
  const themes = intro ? [] : (s.themes || []).map((t) => (bk.themes || []).find((y) => y.id === t)).filter(Boolean);

  let status = null;
  const note = intro ? null : h('textarea', { class: 'read-note', rows: 3, placeholder: s.question || 'Was denkst du dazu?',
    oninput: (e) => {
      autoGrow(e.target);
      status.textContent = '…';
      clearTimeout(noteTimer);
      const v = e.target.value;
      noteTimer = setTimeout(() => { setSection(id, sid, { note: v.trim() ? v : null }); status.textContent = 'gespeichert'; }, 1500);
    },
    onblur: (e) => { clearTimeout(noteTimer); const v = e.target.value; if ((v.trim() ? v : undefined) !== secState(id, sid).note) setSection(id, sid, { note: v.trim() ? v : null }); } });
  if (note) { note.value = st.note || ''; setTimeout(() => autoGrow(note), 0); }
  status = h('small', { class: 'muted note-status' }, st.note ? 'gespeichert' : '');

  const end = h('div', { class: 'read-end' });
  if (!intro && !st.read && 'IntersectionObserver' in window) {
    // Bis zum Ende gescrollt (und nicht nur kurz drübergeblättert) = gelesen
    const opened = booksUi.openedAt;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((en) => en.isIntersecting)) return;
      const wait = Math.max(0, 8000 - (Date.now() - opened));
      setTimeout(() => {
        if (booksUi.section === sid && booksUi.openedAt === opened && end.isConnected && !secState(id, sid).read) {
          setSection(id, sid, { read: true, readAt: isoLocal() });
        }
      }, wait);
      io.disconnect();
    });
    setTimeout(() => io.observe(end), 0);
  }

  const prevLabel = intro ? null : i > 0 ? b.flat[i - 1].s.id : bk.intro ? 'Einleitung' : null;
  const nextLabel = intro ? b.flat[0].s.id : i + 1 < b.flat.length ? b.flat[i + 1].s.id : null;
  const root = h('div', { class: 'reader' },
    h('div', { class: 'reader-top' },
      h('button', { type: 'button', class: 'link back', onclick: () => { booksUi.section = null; render(); window.scrollTo(0, 0); } }, `‹ ${bk.title}`),
      h('small', { class: 'muted' }, intro ? '' : `${i + 1} / ${b.flat.length}`)),
    h('p', { class: 'small muted read-where' }, intro ? (bk.intro.author || '') : `${x.ch.title || `Kapitel ${x.ch.nr}`} · ${s.nr ?? s.id}`),
    h('h1', { class: 'read-title' }, intro ? (bk.intro.title || 'Einleitung') : (s.title || s.id)),
    themes.length ? h('div', { class: 'tag-chips' }, themes.map((t) => h('button', { type: 'button', class: 'tag', onclick: () => { booksUi.section = null; booksUi.view = 'themes'; booksUi.theme = t.id; render(); window.scrollTo(0, 0); } }, t.label))) : null,
    intro ? h('div', { class: 'read-text' }, bk.intro.text) : quoteText(s),
    intro ? null : [
      h('p', { class: 'subhead' }, 'Meine Gedanken'),
      note, status,
      s.gist || s.interpretation || s.practice ? h('div', { class: `interp${booksUi.interpOpen ? ' open' : ''}` },
        h('button', { type: 'button', class: 'btn block', onclick: () => { booksUi.interpOpen = !booksUi.interpOpen; softRender(); } }, booksUi.interpOpen ? 'Deutung verbergen' : 'Deutung zeigen'),
        booksUi.interpOpen ? [
          s.gist ? h('p', { class: 'interp-gist' }, s.gist) : null,
          s.interpretation ? h('p', {}, s.interpretation) : null,
          s.practice ? h('p', {}, h('b', {}, 'Übung: '), s.practice) : null,
          s.question ? h('p', {}, h('b', {}, 'Frage: '), s.question) : null,
          (s.refs || []).length ? h('div', { class: 'tag-chips' }, s.refs.map((r) => h('span', { class: 'note-tag' }, r))) : null,
        ] : null) : null,
      h('div', { class: 'read-actions' },
        h('button', { type: 'button', class: `btn${st.fav ? ' fav-on' : ''}`, 'aria-pressed': st.fav ? 'true' : 'false', onclick: () => { setSection(id, sid, { fav: !st.fav }); softRender(); } }, st.fav ? '★ Favorit' : '☆ Favorit'),
        h('button', { type: 'button', class: 'btn', onclick: () => saveAsInsight(id, x) }, st.insightId ? 'Erkenntnis aktualisieren' : 'Als Erkenntnis speichern'),
        h('button', { type: 'button', class: 'btn', onclick: () => copyText(sectionForClaude(id, x), `${id}-${sid}.md`) }, 'Für Claude kopieren')),
      booksUi.msg ? h('p', { class: 'hint' }, booksUi.msg) : null,
    ],
    end,
    h('div', { class: 'read-nav' },
      h('button', { type: 'button', class: 'btn', disabled: !prevLabel, onclick: () => stepSection(-1) }, prevLabel ? `‹ ${prevLabel}` : '‹'),
      h('button', { type: 'button', class: 'btn primary', disabled: !nextLabel, onclick: () => stepSection(1) }, nextLabel ? `${nextLabel} ›` : 'Ende')));
  booksUi.msg = '';
  attachSwipe(root, () => stepSection(1), () => stepSection(-1));
  return root;
}

// ---------- Erkenntnis, Claude ----------

const bookSource = (bk, sid) => `${bk.author ? `${bk.author}, ` : ''}${bk.title} ${sid}`;

function saveAsInsight(id, x) {
  const bk = bookMem[id].data, sid = x.s.id;
  const pendingNote = document.querySelector('.read-note');
  if (pendingNote) { clearTimeout(noteTimer); const v = pendingNote.value; if ((v.trim() ? v : undefined) !== secState(id, sid).note) setSection(id, sid, { note: v.trim() ? v : null }); }
  const st = secState(id, sid);
  const text = (st.note || '').trim() || x.s.keyQuote || x.s.text.slice(0, 280);
  const tag = config.noteTags.includes('Philosophie') ? 'Philosophie' : config.noteTags[0];
  const existing = st.insightId ? allNotes().find((n) => n.id === st.insightId) : null;
  if (existing) updateNote(existing, { text, source: bookSource(bk, sid) });
  else { const n = addNote({ text, source: bookSource(bk, sid), tags: tag ? [tag] : [] }); setSection(id, sid, { insightId: n.id }); }
  haptic();
  booksUi.msg = existing ? 'Erkenntnis aktualisiert.' : 'Als Erkenntnis gespeichert – steht jetzt auch im Archiv.';
  softRender();
}

function sectionForClaude(id, x) {
  const bk = bookMem[id].data, s = x.s, st = secState(id, s.id);
  return [
    `## ${bk.author ? `${bk.author}, ` : ''}${bk.title} ${s.id}${s.title ? ` – ${s.title}` : ''}`,
    '', '**Originaltext**', '', `> ${s.text.replace(/\n+/g, '\n> ')}`,
    '', '**Mein Gedanke**', '', (st.note || '').trim() || '_(noch keiner)_',
    s.gist || s.interpretation ? ['', '**Deutung**', '', s.gist ? `**${s.gist}**` : '', s.interpretation || '',
      s.practice ? `\nÜbung: ${s.practice}` : '', s.question ? `Frage: ${s.question}` : ''].filter((l) => l !== '').join('\n') : '',
    '', 'Hilf mir, diesen Gedanken weiterzudenken.',
  ].join('\n');
}

function bookForClaude(id) {
  const b = bookMem[id], bk = b.data, st = bookState(id).sections || {};
  const list = b.flat.filter((x) => (st[x.s.id] || {}).note || (st[x.s.id] || {}).fav);
  return [
    `# Meine Notizen zu ${bk.author ? `${bk.author}, ` : ''}${bk.title}`,
    `${list.length} Stellen mit eigener Notiz oder ★. Bitte finde wiederkehrende Themen in meinen Gedanken und schlage mir 3 Fragen zum Weiterdenken vor.`,
    '',
    ...list.map((x) => {
      const s = st[x.s.id];
      return `### ${x.s.id}${x.s.title ? ` ${x.s.title}` : ''}${s.fav ? ' ★' : ''}\n> ${x.s.keyQuote || x.s.text.slice(0, 200)}\n\n${(s.note || '').trim() || '_(nur Favorit)_'}\n`;
    }),
  ].join('\n');
}

async function copyText(text, fileName) {
  try { await navigator.clipboard.writeText(text); booksUi.msg = 'Kopiert – jetzt in einen Claude-Chat einfügen.'; } catch { await shareFile(fileName, text, 'text/markdown'); }
  softRender();
}

// ---------- Reiter Heute: Gedanke des Tages ----------

function bookThought(date) {
  if (!bookSettings().dailyThought) return null;
  const id = Object.keys(bookMem).sort()[0];
  if (!id) return null;
  const b = bookMem[id], st = bookState(id).sections || {};
  // Pro Tag fest: einmal gewählt, bleibt der Abschnitt bis morgen
  let pick = LS.get(`la.ui.thought:${id}`, null);
  if (!pick || pick.date !== date || !b.byId.has(pick.sid)) {
    const unread = (sid) => !(st[sid] || {}).read;
    const start = ((b.data.startPath && b.data.startPath.ids) || []).filter((sid) => b.byId.has(sid) && unread(sid));
    const rest = b.flat.map((x) => x.s.id).filter(unread);
    let sid = start[0] || rest[0];
    if (!sid) { let hash = 0; for (const ch of date) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0; sid = b.flat[hash % b.flat.length].s.id; }
    pick = { date, sid };
    LS.set(`la.ui.thought:${id}`, pick);
  }
  const x = b.flat[b.byId.get(pick.sid)];
  return h('button', { type: 'button', class: 'reminder thought', onclick: () => openSection(id, x.s.id) },
    h('span', { class: 'small muted' }, `Gedanke des Tages · ${b.data.author || b.data.title} ${x.s.id}${x.s.title ? ` · ${x.s.title}` : ''}`),
    h('p', {}, x.s.keyQuote || x.s.text.slice(0, 240)));
}

// ---------- Setup → Bücher ----------

const bookSetupUi = { msg: '', busy: false };

async function importBookFile(file) {
  bookSetupUi.msg = '';
  let text = '';
  try { text = await file.text(); } catch { bookSetupUi.msg = 'Datei konnte nicht gelesen werden.'; softRender(); return; }
  let data = null;
  try { data = JSON.parse(text); } catch { bookSetupUi.msg = 'Das ist keine gültige JSON-Datei.'; softRender(); return; }
  const problem = bookProblem(data);
  if (problem) { bookSetupUi.msg = `Nicht importiert: ${problem}`; softRender(); return; }
  const sha = (meta.bindex || {})[data.id] || (bookMem[data.id] && bookMem[data.id].sha) || null;
  if (sha && !confirm(`„${data.title || data.id}“ ist schon vorhanden. Ersetzen? Dein Lesestand und deine Notizen bleiben erhalten.`)) return;
  bookSetupUi.busy = true; bookSetupUi.msg = 'Wird hochgeladen …'; softRender();
  try {
    const compact = JSON.stringify(data);
    const newSha = await GH.putRaw(bookPath(data.id), compact, sha, `book: import ${data.id}`);
    meta.bindex = Object.assign(meta.bindex || {}, { [data.id]: newSha });
    saveMeta();
    await storeBook(data.id, newSha, data, compact.length);
    bookSetupUi.msg = `„${data.title || data.id}“ importiert.`;
  } catch (e) {
    bookSetupUi.msg = `Upload fehlgeschlagen: ${e.message}`;
  }
  bookSetupUi.busy = false;
  softRender();
}

async function removeBook(id) {
  const bk = bookMem[id] ? bookMem[id].data : { title: id };
  if (!confirm(`„${bk.title}“ entfernen? Dein Lesestand und deine Notizen bleiben im Daten-Repo erhalten.`)) return;
  try {
    const sha = (meta.bindex || {})[id] || (bookMem[id] && bookMem[id].sha);
    if (sha) await GH.deleteFile(bookPath(id), sha, `book: remove ${id}`);
    delete (meta.bindex || {})[id];
    saveMeta();
    delete bookMem[id];
    await BookDB.del(bookKey(id)).catch(() => {});
    if (booksUi.book === id) { booksUi.book = null; booksUi.section = null; }
    bookSetupUi.msg = 'Entfernt.';
  } catch (e) { bookSetupUi.msg = `Entfernen fehlgeschlagen: ${e.message}`; }
  softRender();
}

async function refreshBook(id) {
  bookSetupUi.msg = 'Wird aktualisiert …'; softRender();
  try {
    if (bookMem[id]) bookMem[id].sha = null;
    await ensureBooks();
    bookSetupUi.msg = 'Aktuell.';
  } catch (e) { bookSetupUi.msg = `Aktualisieren fehlgeschlagen: ${e.message}`; }
  softRender();
}

function booksSetup() {
  const s = bookSettings();
  const toggle = (key, label) => h('button', {
    type: 'button', class: `toggle${s[key] ? ' on' : ''}`,
    onclick: () => { config.bookSettings = { ...s, [key]: !s[key] }; commitConfig('books', true); },
  }, `${label}: ${s[key] ? 'an' : 'aus'}`);
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden-file', onchange: (e) => { const f = e.target.files[0]; if (f) importBookFile(f); e.target.value = ''; } });
  const ids = Object.keys(bookMem);
  return [
    ids.length ? h('div', { class: 'rows' }, ids.map((id) => {
      const bk = bookMem[id].data, p = bookProgress(id);
      return h('div', { class: 'row' }, h('div', { class: 'row-main' },
        h('span', { style: 'flex:1' }, h('b', {}, bk.title), h('br'), h('small', { class: 'muted' }, `${bk.author || ''} · ${Math.round((bookMem[id].size || 0) / 1024)} KB · ${p.read}/${p.total} gelesen${bk.created ? ` · Stand ${bk.created}` : ''}`)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Aktualisieren', onclick: () => refreshBook(id) }, '↻'),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Entfernen', onclick: () => removeBook(id) }, '×')));
    })) : h('p', { class: 'hint' }, 'Noch keine Bücher.'),
    h('button', { type: 'button', class: 'btn block', disabled: bookSetupUi.busy, onclick: () => input.click() }, 'Buch importieren (.json)'), input,
    bookSetupUi.msg ? h('p', { class: 'hint' }, bookSetupUi.msg) : null,
    h('div', { class: 'btn-row' }, toggle('hideInterp', 'Deutung zuerst verbergen')),
    h('div', { class: 'btn-row' }, toggle('dailyThought', 'Gedanke des Tages im Reiter Heute')),
    h('p', { class: 'hint' }, 'Bücher liegen in deinem privaten Daten-Repo unter books/. Lesestand und Notizen stehen getrennt in <id>.state.json und bleiben beim Ersetzen oder Entfernen erhalten.'),
  ];
}

// ---------- Export ----------

function bookStatesExport() {
  const out = {};
  const ids = new Set([...Object.keys(bookMem), ...Object.keys(meta.bindex || {})]);
  for (const p of Object.keys(mem)) { const m = /^books\/(.+)\.state\.json$/.exec(p); if (m && mem[p]) ids.add(m[1]); }
  for (const id of ids) { const f = Store.get(bookStatePath(id)); if (f && f.data) out[id] = f.data; }
  return out;
}

function bookCsvRows(add) {
  for (const [id, state] of Object.entries(bookStatesExport())) {
    for (const [sid, s] of Object.entries(state.sections || {})) {
      const date = (s.updatedAt || '').slice(0, 10);
      if (s.read) add(date, `${id}:${sid}`, 'read');
      if (s.fav) add(date, `${id}:${sid}`, 'fav');
      if (s.note) add(date, `${id}:${sid}`, `note: ${s.note}`);
    }
  }
}
