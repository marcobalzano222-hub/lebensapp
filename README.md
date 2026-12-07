# Lebensapp

Minimalistische Web-App (PWA) zum Erfassen von Gewohnheiten und Gesundheitsdaten – zwei kurze Check-ins am Tag, zusammen unter 30 Sekunden.

- **App:** https://marcobalzano222-hub.github.io/lebensapp/
- **Daten:** liegen *nicht* hier, sondern in einem eigenen, privaten Repo pro Person (`config.json`, `days/JJJJ-MM-TT.json`).
- **Kein Backend, kein Konto:** Die App spricht direkt mit der GitHub-API. Der Zugangs-Token bleibt nur auf deinem Gerät.

---

## Einrichtung für eine neue Person

Du brauchst ein GitHub-Konto. Alles Weitere dauert etwa 5 Minuten.

### 1. Privates Daten-Repo anlegen

1. Auf GitHub oben rechts **+ → New repository**.
2. Name, z. B. `lebensapp-data-deinname`.
3. **Private** auswählen (wichtig – es geht um Gesundheitsdaten).
4. **Create repository**. Das Repo darf leer bleiben.

### 2. Fine-grained Token anlegen

1. GitHub → Profilbild → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
   (direkt: https://github.com/settings/personal-access-tokens/new)
2. **Token name:** z. B. `Lebensapp iPhone`
3. **Expiration:** ein Ablaufdatum wählen (z. B. 1 Jahr). Danach einfach einen neuen Token anlegen und in der App eintragen.
4. **Repository access:** **Only select repositories** → nur dein Daten-Repo auswählen.
5. **Permissions → Repository permissions → Contents:** **Read and write**.
   (*Metadata: Read-only* wird automatisch gesetzt. Sonst nichts ändern.)
6. **Generate token** und den Token (`github_pat_…`) kopieren. Er wird nur einmal angezeigt.

> Der Token kann nur dein eigenes Daten-Repo lesen und schreiben – nicht die Daten anderer Personen.

### 3. App öffnen und verbinden

1. Auf dem iPhone in **Safari** die App-URL öffnen.
2. Teilen-Symbol → **Zum Home-Bildschirm**. Ab jetzt die App über das Icon starten.
3. GitHub-Benutzername, Name des Daten-Repos und Token eingeben → **Verbindung testen**.
4. Ist das Repo leer, legt die App eine Standardkonfiguration an und öffnet **Setup**. Dort Gewohnheiten, Kennzahlen, Training, Ziele, Mahlzeiten, Tagesablauf und Pause-Modi anpassen. Jede Änderung wird automatisch gespeichert.

Mehrere Personen nutzen dieselbe App-URL – jede mit eigenem Repo und eigenem Token.

### 4. Optional: Apple Health verbinden

Ein iOS-Kurzbefehl kann täglich Schritte, Schlaf, Gewicht, Blutdruck und Herzwerte aus Apple Health in dein Daten-Repo schreiben: **[Anleitung: HEALTH-SHORTCUT.md](HEALTH-SHORTCUT.md)**.

---

## Bedienung

| Reiter | Inhalt |
|---|---|
| **Heute** | Der ganze Tag auf einer Seite. Ganz oben der **Kompass**: morgens „Das Eine heute“ (mit Geschafft / Nicht geschafft), ab 17 Uhr die Abendprüfung mit drei Fragen nach Seneca; was du dir für morgen vornimmst, steht am nächsten Morgen oben; „Letzte 7 Tage für Sokrates kopieren“ für den Coach-Chat. Darunter Messwerte, Gewohnheiten, Ernährung, Training, Befinden, Negatives. Abschnitte lassen sich einklappen; erledigte werden grün. Wischen nach rechts = Vortag, nach links = zurück Richtung heute; Tap auf das Datum = heute. |
| **Auswertung** | Oben die **Lebensbilanz**: Training (eingetragene Einheiten pro Woche), Gewicht, Blutdruck, Schlaf, Befinden und Gespart (€) – gleitend über 30 Tage, mit Vergleich zum Vormonat und zu vor einem Jahr; Tap = Verlauf pro Monat über Jahre. Darunter Woche / Monat / 3 Monate: Wochen-Score (Körper, Treibstoff, Geist), Soll/Ist (Training, Schritte, Schlaf, Ernährung, Negative mit Wochenlimit, Gewohnheiten), „Was hilft mir?“ (Vergleiche, z. B. Tiefschlaf nach Meditation), Schlafphasen und Schlafrhythmus, Ruhepuls und HRV, Gewicht und Blutdruck mit 7-Tage-Trend, Durchschnitte, Gewohnheiten-Raster. |
| **Erkenntnisse** | Umschalter **Erkenntnisse / Bücher**. Bücher: Regal mit Fortschritt und „Weiterlesen“; je Buch Kapitel, Themen, Einstieg, eigene Notizen, Favoriten und Suche; Leseansicht mit Originaltext, „Meine Gedanken“ (Autosave), zugeklappter Deutung, ★, „Als Erkenntnis speichern“ und „Für Claude kopieren“; Wischen = vor/zurück. Erkenntnisse: kurze Notizen mit Tags (Philosophie, Ökonomie, Gesundheit, Training, Buch/Empfehlung, Idee) und optionaler Quelle. Archiv mit Suche und Tag-Filter, Bearbeiten/Löschen, „Für Claude kopieren“. Im Reiter Heute erscheint täglich eine ältere Erkenntnis. |
| **Setup** | Aufklappbare Gruppen: Ziele, Gewohnheiten, Messwerte, Training, Ernährung, Negatives, Erkenntnisse, Apple Health, Bücher (Import, Deutung zuerst verbergen, Gedanke des Tages), Sync & Daten (Status, „Jetzt synchronisieren“, Export JSON/CSV, „Für Claude kopieren“, Token entfernen), Allgemein. |

- **Kachel antippen** = erledigt, nochmal = zurück. **Lange drücken** = ausdrücklich „nicht gemacht“.
- **Blutdruck und Gewicht** sind mit dem letzten Wert vorbelegt (grau). „Übernehmen“ oder mit −/+ korrigieren; Tap auf die Zahl öffnet den Ziffernblock.
- **Nach Mitternacht:** Einträge bis 05:59 (einstellbar unter Setup → Tageswechsel) zählen zum Vortag.
- **Ernährung:** Lebensmittel-Chips mit kleinster sinnvoller Einheit (1 Ei, 25 g Nudeln roh …) – Tap = +1, langer Druck = −1. Oben die Tagessumme kcal · Protein · Fett · Carbs (Carbs als Obergrenze). Rezepte stellst du im Setup aus Chips zusammen. Süßes und Alkohol zählen automatisch bei den Negatives mit.
- **Krafttraining:** Kachel „Kraft“ → Pull / Push / Alle → Übung antippen = 1 Satz mit dem zuletzt verwendeten Gewicht. Mit −/+ korrigierst du das Gewicht des letzten Satzes; weitere Sätze übernehmen es. Langer Druck = Satz zurück. Die Auswertung zeigt Sätze pro Muskelgruppe (mit Wochenziel, z. B. Beine ≥ 5) und den Gewichtsverlauf je Übung.
- **Negatives** (z. B. Süßes, Alkohol, Stress): Tap = +1, „−“ bzw. langer Druck = −1. Optional mit Wochenlimit im Setup.
- **Tags** (z. B. Koffeinverzicht, Durchfall): pro Tag antippen, neue mit „+ Neu“. „Was hilft mir?“ vergleicht Tage mit und ohne Tag.
- **Notiz zum Befinden:** unter Körper und Geist „+ Notiz“ für freien Text, nur wenn es etwas gibt.
- **Sparplan** (Lebensbilanz → Gespart): Startdatum und € pro Stunde eintragen, die App rechnet laufend weiter; Extra-Käufe mit Betrag und Datum. Nur Euro, keine BTC-Menge.
- **Training** zählt nur, was du selbst einträgst – Workouts aus Apple Health werden nicht übernommen.
- **Pause** (z. B. krank, Reise): Der Tag zählt nicht in Durchschnitte und Wochenziele. Eingaben bleiben möglich.
- **Sync-Punkt oben rechts:** grün = synchron, gelb = ausstehend/offline, rot = Fehler (Details unter Setup → Sync & Daten; ein Tap auf den Punkt führt direkt dorthin).

Offline eingegebene Daten werden lokal gespeichert und automatisch übertragen, sobald wieder Netz da ist.
Löscht Safari den lokalen Speicher, startet die App im Onboarding. Nach erneuter Token-Eingabe sind alle synchronisierten Daten wieder da.

---

## Datenformat

```
lebensapp-data-<name>/
├── config.json              Einstellungen (Setup-Reiter)
├── days/2026-10-01.json     manuelle Eingaben, eine Datei pro Tag
├── health/2026-10-01.json   Apple Health, geschrieben vom Kurzbefehl (die App liest nur)
├── history/daily.json       Health-Historie aus dem Export (tools/import_health_export.py)
├── books/<id>.json          Buch im Schema lebensapp-book/1 (die App liest nur; lokal in IndexedDB)
├── books/<id>.state.json    Lesestand und eigene Notizen zum Buch
└── notes/2026-10.json       Erkenntnisse, eine Datei pro Monat
```

- Nicht erfasste Werte fehlen in der Datei; `false` heißt „nicht gemacht“.
- `refersTo: "previousDay"` (z. B. „Kein Handy vorm Schlafen“) wird am nächsten Tag eingegeben, aber in der Datei des Vortags gespeichert.
- Krafttraining: `strength` = Liste `{ id, sets: [kg, …], reps: [n, …] }` (ein Eintrag pro Satz; `null` = Gewicht noch unbekannt, `0` = Körpergewicht). Wiederholungen werden wie das Gewicht vom letzten Mal vorbelegt.
- Ernährung: `foods` und `recipes` (Anzahl Einheiten je ID) plus `foodSnap` mit den Nährwerten je Einheit zum Zeitpunkt der Eingabe, damit spätere Änderungen die Historie nicht verfälschen. Ältere Einträge (`meals`, `mealsSnapshot`, `food`) werden weiter mitgezählt.
- `tags` = Liste von Tag-IDs (Namen in `config.dayTags`), `notes` = `{ body: "…", mind: "…" }` (Notiz je Befindens-Skala).
- `history/daily.json` = `{ from, to, days: { "JJJJ-MM-TT": { steps, sleepMin, deepMin, remMin, coreMin, awakeMin, bed, wake, weight, bpSys, bpDia, hrv, restingHr, exerciseMin, workouts } } }`. Füllt Lücken, wo der Kurzbefehl nichts geliefert hat. Neu erzeugen: In Health „Alle Gesundheitsdaten exportieren“, entpacken, dann `python3 tools/import_health_export.py export.xml daily.json "Oura,Apple Watch von Marco"` und hochladen.
- Bücher: `<id>.json` = `{ schema: "lebensapp-book/1", id, title, author, themes, startPath, intro, books: [{ nr, title, summary, sections: [{ id, nr, text, title, themes, keyQuote, gist, interpretation, practice, question, refs }] }] }` – Pflicht sind nur `id`, `books[].sections[].id` und `text`. Import über Setup → Bücher. `<id>.state.json` = `{ position: { sectionId, at }, sections: { "<id>": { read, fav, note, insightId, updatedAt } } }`; bei Konflikten gewinnt pro Abschnitt die jüngere Änderung. Bücher gehören nur ins private Daten-Repo, nie ins App-Repo.
- Sparplan in `config.savings` = `{ start, rates: [{ from, perHour }], extras: [{ id, date, eur }] }`.
- Deaktivieren im Setup löscht nichts (`active: false`); IDs bleiben beim Umbenennen stabil.

**CSV-Export** (Long-Format): `date, source, category, key, value, pause`. `source` ist `app` oder `health`; Health liefert zusätzlich `metric`-Zeilen für `steps`, `sleep_min` und `weight` sowie `training`-Zeilen pro Workout (nicht zugeordnete Typen als `unmapped:<Typ>`).

| category | key | value |
|---|---|---|
| `habit` | Gewohnheits-ID | `true` / `false` |
| `metric` | z. B. `weight`, `body`, `bp_sys`, `bp_dia`, `bp_pulse` | Zahl |
| `training` | Trainings-ID (eine Zeile pro Einheit) | Minuten oder leer |
| `meal` | Mahlzeiten-ID | Anzahl |
| `nutrition` | `kcal`, `protein`, `carbs` | Tagessumme |
| `day` | `pause` | Pause-Modus |

---

## Entwicklung

Vanilla HTML/CSS/JS, kein Build-Schritt.

```bash
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen. Auf `localhost` ist der Service Worker abgeschaltet, damit Änderungen sofort sichtbar sind (erzwingen mit `?sw=1`).

**Release:** Änderungen nach `main` pushen und in `sw.js` die `CACHE_VERSION` erhöhen, sonst sehen installierte Apps das Update nicht.

## Bewusst noch nicht umgesetzt

Benachrichtigungen, Statistiken/Korrelationen in der App, Journal/Freitext, Streaks, Konten/Backend.
