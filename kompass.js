// ============================================================
// Kompass (Reiter Heute → Abschnitt „Kompass“)
// ============================================================
// Morgens: das Eine, das heute zählt. Abends: Abendprüfung mit drei Fragen (nach Seneca).
// Was du dir für morgen vornimmst, steht am nächsten Morgen oben. Die Woche lässt sich
// mit einem Tipp für Sokrates (Claude) kopieren.
// Daten: day.kompass = { fokus, fokusOk (true/false), gut, nicht, morgen } im Tages-JSON des Daten-Repos.
// Wird vor app.js geladen; auf oberster Ebene daher keine Aufrufe von Funktionen aus app.js.

const KOMPASS_EVENING = 17 * 60;   // ab 17 Uhr ist die Abendprüfung offen
const kompassUi = { eveOpen: null, msg: '' };

const KOMPASS_FIELDS = [
  { id: 'gut', q: 'Was ist mir heute gelungen?' },
  { id: 'nicht', q: 'Wo war ich heute nicht der, der ich sein will?' },
  { id: 'morgen', q: 'Was mache ich morgen besser?' },
];

const kompassOf = (date) => ((getDay(date) || {}).kompass) || {};

function setKompass(date, key, value) {
  updateDay(date, (d) => {
    const k = { ...(d.kompass || {}) };
    if (value === '' || value == null) delete k[key]; else k[key] = value;
    if (key === 'fokus' && !k.fokus) delete k.fokusOk;
    d.kompass = k;
    if (!Object.keys(k).length) delete d.kompass;
  });
}

function kompassArea(date, key, value, placeholder) {
  const area = h('textarea', {
    class: 'day-note', rows: 1, placeholder,
    oninput: (e) => autoGrow(e.target),
    onchange: (e) => { setKompass(date, key, e.target.value.trim()); softRender(); },
  });
  area.value = value || '';
  setTimeout(() => autoGrow(area), 30);
  return area;
}

const kompassShort = (t, n = 34) => (t.length > n ? `${t.slice(0, n - 1).trim()}…` : t);

function kompassWeek(date) {
  const days = weekDates(mondayOf(date)).filter((d) => d <= date);
  let set = 0, ok = 0, eve = 0;
  for (const d of days) {
    const k = kompassOf(d);
    if (k.fokus) { set++; if (k.fokusOk === true) ok++; }
    if (k.gut || k.nicht || k.morgen) eve++;
  }
  return { set, ok, eve };
}

/** Abschnitt im Reiter Heute. */
function kompassSection(date) {
  const today = logicalToday();
  const k = kompassOf(date);
  const prev = kompassOf(addDays(date, -1));
  const eveFilled = KOMPASS_FIELDS.some((f) => k[f.id]);
  const eveOpen = date !== today || nowMin() >= KOMPASS_EVENING || nowMin() < 6 * 60 || eveFilled || kompassUi.eveOpen === date;
  const w = kompassWeek(date);

  const summary = k.fokus ? `${k.fokusOk === true ? '✓ ' : ''}${kompassShort(k.fokus)}` : 'das Eine festlegen';

  return section('kompass', 'Kompass', { text: summary }, [
    prev.morgen ? h('div', { class: 'kompass-prev' },
      h('span', { class: 'small muted' }, date === today ? 'Gestern Abend vorgenommen' : 'Am Vortag vorgenommen'),
      h('p', {}, prev.morgen)) : null,

    h('div', { class: 'block' },
      h('p', { class: 'block-title' }, h('span', {}, 'Das Eine heute')),
      kompassArea(date, 'fokus', k.fokus, 'Wenn heute nur eine Sache gelingt – welche?'),
      k.fokus ? h('div', { class: 'kompass-ok' },
        h('button', { type: 'button', class: `btn${k.fokusOk === true ? ' primary' : ''}`, onclick: () => { haptic(); setKompass(date, 'fokusOk', k.fokusOk === true ? null : true); softRender(); } }, 'Geschafft'),
        h('button', { type: 'button', class: `btn${k.fokusOk === false ? ' primary' : ''}`, onclick: () => { haptic(); setKompass(date, 'fokusOk', k.fokusOk === false ? null : false); softRender(); } }, 'Nicht geschafft'))
        : null),

    eveOpen ? h('div', { class: 'block' },
      h('p', { class: 'block-title' }, h('span', {}, 'Abendprüfung')),
      KOMPASS_FIELDS.map((f) => [
        h('p', { class: 'kompass-q' }, f.q),
        kompassArea(date, f.id, k[f.id], f.id === 'morgen' ? 'Steht morgen früh hier oben.' : 'Ein Satz genügt.'),
      ]),
      h('p', { class: 'hint' }, 'Seneca fragte sich jeden Abend: Welches Übel habe ich heute geheilt? Welchem Fehler widerstanden? Worin bin ich besser geworden?'))
      : h('button', { type: 'button', class: 'link kompass-open', onclick: () => { kompassUi.eveOpen = date; softRender(); } }, 'Abendprüfung (öffnet ab 17 Uhr) – jetzt öffnen'),

    h('p', { class: 'hint' }, `Diese Woche: das Eine ${w.ok} von ${w.set} geschafft · ${w.eve} ${w.eve === 1 ? 'Abendprüfung' : 'Abendprüfungen'}.`),
    h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn block', onclick: () => copyKompass(date) }, 'Letzte 7 Tage für Sokrates kopieren')),
    kompassUi.msg ? h('p', { class: 'hint' }, kompassUi.msg) : null,
  ]);
}

function exportKompass(date, n = 7) {
  const lines = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(date, -i);
    const k = kompassOf(d);
    if (!Object.keys(k).length) continue;
    const day = parseYmd(d);
    lines.push(`${WD_SHORT[day.getDay()]} ${formatDateShort(d)}`);
    if (k.fokus) lines.push(`- Das Eine: ${k.fokus}${k.fokusOk === true ? ' (geschafft)' : k.fokusOk === false ? ' (nicht geschafft)' : ''}`);
    for (const f of KOMPASS_FIELDS) if (k[f.id]) lines.push(`- ${f.q} ${k[f.id]}`);
  }
  if (!lines.length) return null;
  return [
    'Sokrates, hier ist mein Kompass der letzten Tage aus der Lebensapp: morgens das Eine, abends die Abendprüfung.',
    'Prüfe ihn wie ein Lehrer: Was fällt dir auf? Wo weiche ich aus oder wiederhole mich? Welche eine Sache soll ich in den nächsten Tagen üben? Kurz, direkt, auf Deutsch.',
    '', ...lines,
  ].join('\n');
}

async function copyKompass(date) {
  const text = exportKompass(date);
  if (!text) { kompassUi.msg = 'Noch keine Einträge in den letzten 7 Tagen.'; softRender(); return; }
  try {
    await navigator.clipboard.writeText(text);
    kompassUi.msg = 'Kopiert – jetzt in den Chat mit Sokrates einfügen.';
  } catch {
    await shareFile(`kompass-${date}.txt`, text, 'text/plain');
    kompassUi.msg = '';
  }
  softRender();
}
