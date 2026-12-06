// ============================================================
// Mobility (Reiter Heute → Training)
// ============================================================
// mobility/<id>.json  Routine im Schema lebensapp-mobility/1 – mit Fotos, daher nur im privaten
// Daten-Repo und lokal in IndexedDB. Der Code hier enthält keine Inhalte.
// Wird vor app.js geladen; auf oberster Ebene daher keine Aufrufe von Funktionen aus app.js.
//
// { schema, id, title, subtitle?, order?, intro?, warn?,
//   sections: [{ title, note?, cards: [{ title, zone?, dur?, img?, steps: [..], note? }] }] }

const MOB_SCHEMA = 'lebensapp-mobility/1';
const mobPath = (id) => `mobility/${id}.json`;
const mobMem = {};           // id → { sha, size, data }
let mobLoaded = null;
const mobUi = { msg: '', busy: false, open: new Set() };

const MobDB = {
  db: null,
  open() {
    if (!this.db) {
      this.db = new Promise((resolve, reject) => {
        const r = indexedDB.open('lebensapp-mobility', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('packs');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    }
    return this.db;
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction('packs', mode);
      const req = fn(t.objectStore('packs'));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  },
  get: (k) => MobDB.run('readonly', (s) => s.get(k)),
  put: (k, v) => MobDB.run('readwrite', (s) => s.put(v, k)),
  del: (k) => MobDB.run('readwrite', (s) => s.delete(k)),
  keys: () => MobDB.run('readonly', (s) => s.getAllKeys()),
};
const mobKey = (id) => `${repoKey()}:${id}`;

function loadCachedMobility() {
  if (!mobLoaded) {
    mobLoaded = (async () => {
      if (!('indexedDB' in window)) return 0;
      const prefix = `${repoKey()}:`;
      let n = 0;
      for (const k of await MobDB.keys()) {
        if (typeof k !== 'string' || !k.startsWith(prefix)) continue;
        const v = await MobDB.get(k);
        if (v && v.data) { mobMem[k.slice(prefix.length)] = v; n++; }
      }
      return n;
    })().catch((e) => { console.warn('Mobility-Cache:', e.message); return 0; });
  }
  return mobLoaded;
}

async function storeMob(id, sha, data, size) {
  mobMem[id] = { sha, size, data };
  try { await MobDB.put(mobKey(id), { sha, size, data }); } catch (e) { console.warn('Mobility nicht lokal gespeichert:', e.message); }
}

function mobProblem(m) {
  if (!m || typeof m !== 'object') return 'Die Datei ist kein JSON-Objekt.';
  if (m.schema !== MOB_SCHEMA) return `Falsches Format: erwartet „${MOB_SCHEMA}“.`;
  if (!m.id || !/^[a-z0-9][a-z0-9-]*$/.test(m.id)) return 'Es fehlt eine gültige „id“.';
  if (!m.title) return 'Es fehlt der Titel.';
  if (!Array.isArray(m.sections) || !m.sections.length) return 'Es fehlen die Abschnitte („sections“).';
  for (const s of m.sections) {
    if (!Array.isArray(s.cards)) return `Abschnitt „${s.title || '?'}“ hat keine Karten.`;
    for (const c of s.cards) if (!c.title || !Array.isArray(c.steps)) return 'Eine Karte hat keinen Titel oder keine Schritte.';
  }
  return null;
}

/** Verzeichnis mobility/ abgleichen; Routinen nur bei neuem sha laden. */
async function ensureMobility() {
  await loadCachedMobility();
  const files = await GH.listDir('mobility');
  const idx = {};
  for (const f of files) { const m = /^(.+)\.json$/.exec(f.name); if (m) idx[m[1]] = f.sha; }
  meta.mindex = idx;
  saveMeta();
  let changed = false;
  for (const [id, sha] of Object.entries(idx)) {
    if (mobMem[id] && mobMem[id].sha === sha) continue;
    const text = await GH.getRaw(mobPath(id));
    if (text == null) continue;
    let data = null;
    try { data = JSON.parse(text); } catch { continue; }
    if (mobProblem(data)) continue;
    await storeMob(id, sha, data, text.length);
    changed = true;
  }
  for (const id of Object.keys(mobMem)) {
    if (id in idx) continue;
    delete mobMem[id];
    MobDB.del(mobKey(id)).catch(() => {});
    changed = true;
  }
  return changed;
}

const mobIds = () => Object.keys(mobMem).sort((a, b) =>
  (mobMem[a].data.order ?? 99) - (mobMem[b].data.order ?? 99) || mobMem[a].data.title.localeCompare(mobMem[b].data.title));

// ---------- Ansicht ----------

/** Kacheln unter Training: eine pro Routine. open = aktuell geöffnete id (ohne Präfix). */
function mobilityTiles(openId, toggle) {
  if (mobLoaded == null) loadCachedMobility().then((n) => { if (n && ui.tab === 'today') softRender(); });
  const ids = mobIds();
  if (!ids.length) return null;
  return h('div', { class: 'mob-tiles' },
    h('small', { class: 'mob-label' }, 'Mobility'),
    h('div', { class: 'train-tiles' }, ids.map((id) => h('button', {
      type: 'button', class: `tile${openId === id ? ' open' : ''}`, onclick: () => toggle(id),
    }, mobMem[id].data.short || mobMem[id].data.title, h('small', {}, mobMem[id].data.subtitle || ' ')))));
}

function mobilityPanel(id) {
  const m = mobMem[id] && mobMem[id].data;
  if (!m) return null;
  let n = 0;
  const card = (c) => {
    const key = `${id}:${n}`;
    const num = ++n;
    const open = mobUi.open.has(key);
    return h('div', { class: `mob-card${open ? ' open' : ''}` },
      h('button', {
        type: 'button', class: 'mob-head',
        onclick: () => { if (open) mobUi.open.delete(key); else mobUi.open.add(key); softRender(); },
      },
        h('span', { class: 'mob-num' }, c.num || num),
        h('span', { class: 'mob-title' }, h('b', {}, c.title), h('small', {}, [c.zone, c.dur].filter(Boolean).join(' · '))),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
      open ? h('div', { class: 'mob-body' },
        c.img ? h('img', { src: c.img, alt: c.title, loading: 'lazy' }) : null,
        h('ol', {}, c.steps.map((s) => h('li', {}, s))),
        c.note ? h('p', { class: 'mob-note' }, c.note) : null) : null);
  };
  return h('div', { class: 'mob-panel' },
    h('h3', {}, m.title),
    m.intro ? h('p', { class: 'mob-box' }, m.intro) : null,
    m.warn ? h('p', { class: 'mob-box warn' }, m.warn) : null,
    m.sections.map((s) => [
      s.title ? h('p', { class: 'subhead' }, s.title) : null,
      s.note ? h('p', { class: 'mob-box' }, s.note) : null,
      s.cards.map(card),
    ]),
    m.source ? h('p', { class: 'hint' }, m.source) : null);
}

// ---------- Setup → Mobility ----------

async function importMobFile(file) {
  mobUi.msg = '';
  let data = null;
  try { data = JSON.parse(await file.text()); } catch { mobUi.msg = 'Das ist keine gültige JSON-Datei.'; softRender(); return; }
  const problem = mobProblem(data);
  if (problem) { mobUi.msg = `Nicht importiert: ${problem}`; softRender(); return; }
  const sha = (meta.mindex || {})[data.id] || (mobMem[data.id] && mobMem[data.id].sha) || null;
  if (sha && !confirm(`„${data.title}“ ist schon vorhanden. Ersetzen?`)) return;
  mobUi.busy = true; mobUi.msg = 'Wird hochgeladen …'; softRender();
  try {
    const compact = JSON.stringify(data);
    const newSha = await GH.putRaw(mobPath(data.id), compact, sha, `mobility: import ${data.id}`);
    meta.mindex = Object.assign(meta.mindex || {}, { [data.id]: newSha });
    saveMeta();
    await storeMob(data.id, newSha, data, compact.length);
    mobUi.msg = `„${data.title}“ importiert. Du findest es unter Heute → Training.`;
  } catch (e) { mobUi.msg = `Upload fehlgeschlagen: ${e.message}`; }
  mobUi.busy = false;
  softRender();
}

async function removeMob(id) {
  const m = mobMem[id] ? mobMem[id].data : { title: id };
  if (!confirm(`„${m.title}“ entfernen?`)) return;
  try {
    const sha = (meta.mindex || {})[id] || (mobMem[id] && mobMem[id].sha);
    if (sha) await GH.deleteFile(mobPath(id), sha, `mobility: remove ${id}`);
    delete (meta.mindex || {})[id];
    saveMeta();
    delete mobMem[id];
    await MobDB.del(mobKey(id)).catch(() => {});
    mobUi.msg = 'Entfernt.';
  } catch (e) { mobUi.msg = `Entfernen fehlgeschlagen: ${e.message}`; }
  softRender();
}

function mobilitySetup() {
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden-file', onchange: (e) => { const f = e.target.files[0]; if (f) importMobFile(f); e.target.value = ''; } });
  const ids = mobIds();
  return [
    ids.length ? h('div', { class: 'rows' }, ids.map((id) => {
      const m = mobMem[id].data, cards = m.sections.reduce((a, s) => a + s.cards.length, 0);
      return h('div', { class: 'row' }, h('div', { class: 'row-main' },
        h('span', { style: 'flex:1' }, h('b', {}, m.title), h('br'), h('small', { class: 'muted' }, `${cards} Karten · ${Math.round((mobMem[id].size || 0) / 1024)} KB`)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Entfernen', onclick: () => removeMob(id) }, '×')));
    })) : h('p', { class: 'hint' }, 'Noch keine Routinen.'),
    h('button', { type: 'button', class: 'btn block', disabled: mobUi.busy, onclick: () => input.click() }, 'Routine importieren (.json)'), input,
    mobUi.msg ? h('p', { class: 'hint' }, mobUi.msg) : null,
    h('p', { class: 'hint' }, 'Routinen mit Fotos liegen nur in deinem privaten Daten-Repo unter mobility/ und erscheinen unter Heute → Training.'),
  ];
}
