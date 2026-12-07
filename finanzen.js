// ============================================================
// Finanzen (Reiter Heute → Abschnitt „Finanzen“, Setup → Finanzen)
// ============================================================
// finanzen/aktuell.json  Kennzahlen aus dem Finanz-Cockpit (Knopf „Für Lebensapp“), Schema lebensapp-finanzen/1.
// Liegt nur im privaten Daten-Repo und lokal im Browser. Der Code hier enthält keine Zahlen.
// Wird vor app.js geladen; auf oberster Ebene daher keine Aufrufe von Funktionen aus app.js.
//
// { schema, stand, gehalt: { betrag, naechstes, tage }, frei_bis_gehalt, frei_pro_tag, btc_moeglich,
//   tiefpunkt: { betrag, datum }, monatsende: { datum, stand }, puffer, alltag_pro_tag, bank,
//   kreditkarte: { offen, vor_gehalt, nach_gehalt, abbuchungen: [{ datum, betrag, zeitraum }] },
//   bis_gehalt: [{ datum, was, betrag }], fixkosten_monat, monat: { alltag_bisher, pro_tag }, plan? }

const FIN_SCHEMA = 'lebensapp-finanzen/1';
const FIN_PATH = 'finanzen/aktuell.json';
const finUi = { msg: '', busy: false };
let finMem = null;               // { sha, data }
const finKey = () => `la.fin.${repoKey()}`;

const fEur = (n) => (n == null || isNaN(n) ? '–' : `${Math.round(n).toLocaleString('de-DE')} €`);
const fDat = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.` : '');

function finLoad() {
  if (finMem === null) finMem = LS.get(finKey(), false) || false;
  return finMem || null;
}

function finProblem(f) {
  if (!f || typeof f !== 'object') return 'Die Datei ist kein JSON-Objekt.';
  if (f.schema !== FIN_SCHEMA) return `Falsches Format: erwartet „${FIN_SCHEMA}“ (Knopf „Für Lebensapp“ im Finanz-Cockpit).`;
  if (!f.stand || f.frei_bis_gehalt == null) return 'Es fehlen Stand oder „frei bis Gehalt“.';
  return null;
}

function finStore(sha, data) {
  finMem = { sha, data };
  LS.set(finKey(), finMem);
}

/** Beim Sync: aktuell.json nur bei neuer sha laden. */
async function ensureFinanzen() {
  finLoad();
  const files = await GH.listDir('finanzen');
  const f = files.find((x) => x.name === 'aktuell.json');
  if (!f) { if (finMem) { finMem = false; LS.del(finKey()); return true; } return false; }
  if (finMem && finMem.sha === f.sha) return false;
  const text = await GH.getRaw(FIN_PATH);
  if (text == null) return false;
  let data = null;
  try { data = JSON.parse(text); } catch { return false; }
  if (finProblem(data)) return false;
  finStore(f.sha, data);
  return true;
}

const finAge = (f) => Math.round((Date.parse(logicalToday()) - Date.parse(f.stand)) / 864e5);

/** Abschnitt im Reiter Heute (nur für heute). */
function finanzSection(date) {
  const m = finLoad();
  if (!m || date !== logicalToday()) return null;
  const f = m.data, age = finAge(f), k = f.kreditkarte || {};
  const old = age > 7;
  const salaryPassed = f.gehalt && f.gehalt.naechstes && f.gehalt.naechstes <= logicalToday();
  const frei = f.frei_bis_gehalt;
  return section('finanzen', 'Finanzen', { text: `frei ${fEur(frei)}` }, [
    h('div', { class: 'kpis' },
      h('div', { class: `kpi fin-main${frei < 0 ? ' neg' : ''}` },
        h('div', { class: 'label' }, 'Frei bis zum Gehalt'),
        h('div', { class: 'value' }, fEur(frei)),
        h('div', { class: 'sub' }, `${f.gehalt ? `${f.gehalt.tage} Tage · Gehalt ca. ${fDat(f.gehalt.naechstes)}` : ''}${f.frei_pro_tag != null ? ` · ${fEur(f.frei_pro_tag)}/Tag` : ''}`)),
      h('div', { class: 'kpi' },
        h('div', { class: 'label' }, '₿ jetzt möglich'),
        h('div', { class: 'value' }, fEur(f.btc_moeglich)),
        h('div', { class: 'sub' }, f.tiefpunkt ? `Tiefpunkt ${fEur(f.tiefpunkt.betrag)} am ${fDat(f.tiefpunkt.datum)}` : '')),
      h('div', { class: 'kpi' },
        h('div', { class: 'label' }, 'Bank jetzt'),
        h('div', { class: 'value' }, fEur(f.bank)),
        h('div', { class: 'sub' }, f.monatsende ? `Monatsende ca. ${fEur(f.monatsende.stand)}` : '')),
      h('div', { class: 'kpi' },
        h('div', { class: 'label' }, 'Kreditkarte'),
        h('div', { class: 'value' }, fEur(-(k.vor_gehalt || 0))),
        h('div', { class: 'sub' }, k.offen ? `vor dem Gehalt fällig · ${fEur(k.nach_gehalt)} erst danach` : 'nichts offen'))),
    f.bis_gehalt && f.bis_gehalt.length ? [
      h('p', { class: 'subhead' }, 'Geht bis zum Gehalt noch ab'),
      h('div', { class: 'rows fin-rows' }, f.bis_gehalt.map((e) => h('div', { class: 'row' }, h('div', { class: 'row-main' },
        h('span', { class: 'muted fin-d' }, fDat(e.datum)),
        h('span', { style: 'flex:1' }, e.was),
        h('b', { class: e.betrag < 0 ? 'fin-neg' : 'fin-pos' }, fEur(e.betrag)))))),
    ] : null,
    f.plan ? h('p', { class: 'hint' }, `Monatsplan: Tag ${f.plan.tag} von ${f.plan.tage} · variabel ${fEur(f.plan.variabel_verbraucht)} von ${fEur(f.plan.variabel_budget)} · ₿ ${fEur(f.plan.btc_gekauft)} von ${fEur(f.plan.btc_ziel)}`) : null,
    h('p', { class: 'hint' }, `Stand ${fDat(f.stand)} aus dem Finanz-Cockpit${old || salaryPassed ? ' – veraltet, bitte neu exportieren.' : '.'} Alltag eingerechnet: ${fEur(f.alltag_pro_tag)} pro Tag.`),
  ]);
}

// ---------- Setup → Finanzen ----------

async function importFinFile(file) {
  finUi.msg = '';
  let data = null;
  try { data = JSON.parse(await file.text()); } catch { finUi.msg = 'Das ist keine gültige JSON-Datei.'; softRender(); return; }
  const problem = finProblem(data);
  if (problem) { finUi.msg = `Nicht importiert: ${problem}`; softRender(); return; }
  finUi.busy = true; finUi.msg = 'Wird hochgeladen …'; softRender();
  try {
    const files = await GH.listDir('finanzen');
    const cur = files.find((x) => x.name === 'aktuell.json');
    const sha = await GH.putRaw(FIN_PATH, JSON.stringify(data), cur ? cur.sha : null, `finanzen: Stand ${data.stand}`);
    finStore(sha, data);
    finUi.msg = `Stand ${fDat(data.stand)} importiert. Du findest ihn unter Heute → Finanzen.`;
  } catch (e) { finUi.msg = `Upload fehlgeschlagen: ${e.message}`; }
  finUi.busy = false;
  softRender();
}

function finanzSetup() {
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden-file', onchange: (e) => { const f = e.target.files[0]; if (f) importFinFile(f); e.target.value = ''; } });
  const m = finLoad();
  return [
    h('p', { class: 'hint' }, m ? `Aktueller Stand: ${fDat(m.data.stand)} · frei bis Gehalt ${fEur(m.data.frei_bis_gehalt)}` : 'Noch keine Finanzdaten.'),
    h('button', { type: 'button', class: 'btn block', disabled: finUi.busy, onclick: () => input.click() }, 'Finanzen importieren (.json)'), input,
    finUi.msg ? h('p', { class: 'hint' }, finUi.msg) : null,
    h('p', { class: 'hint' }, 'Im Finanz-Cockpit auf „Für Lebensapp“ tippen. Die Datei hier importieren oder Claude schicken. Sie liegt nur in deinem privaten Daten-Repo unter finanzen/.'),
  ];
}
