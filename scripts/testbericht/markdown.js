'use strict';

/** Testbericht als Markdown – liest sich direkt im Repository. */

/** Text für eine Tabellenzelle: nichts darf die Tabelle oder die Darstellung sprengen. */
function zelle(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*/g, '\\*')
    .replace(/`/g, '\\`')
    .replace(/\r?\n/g, '<br>');
}

function tabelle(koepfe, zeilen) {
  const kopf = `| ${koepfe.map((eintrag) => eintrag.name ?? eintrag).join(' | ')} |`;
  const trenner = `| ${koepfe.map((eintrag) => (eintrag.zahl ? '---:' : '---')).join(' | ')} |`;
  return [kopf, trenner, ...zeilen.map((zeile) => `| ${zeile.join(' | ')} |`)].join('\n');
}

const ZEICHEN = { ok: '✅', fehler: '❌', offen: '⚪' };
const ergebnis = ({ art, text }) => `${ZEICHEN[art]} ${zelle(text)}`;
const bestanden = (ok) => ergebnis(ok ? { art: 'ok', text: 'bestanden' } : { art: 'fehler', text: 'fehlgeschlagen' });

function alsMarkdown(modell) {
  const teile = [];
  const absatz = (...zeilen) => teile.push(zeilen.join('\n'));

  absatz(`# ${modell.titel}`);
  absatz(`Stand ${modell.zeitpunkt} · erzeugt mit \`npm run testbericht\` · gestaltete Fassung: [Testbericht.html](Testbericht.html)`);
  absatz(`**${modell.ueberschrift}.**`);
  for (const text of modell.einleitung) absatz(text);
  absatz(tabelle(['Kennzahl', 'Wert', ''], modell.kennzahlen.map((zahl) => [zelle(zahl.name), `**${zelle(zahl.wert)}**`, zelle(zahl.zusatz)])));

  absatz('## 1 Zielerreichung');
  absatz(tabelle(['Ziel aus dem Auftrag', 'Nachweis', 'Ergebnis'], modell.ziele.map((z) => [`**${zelle(z.ziel)}**`, zelle(z.nachweis), ergebnis(z.ergebnis)])));
  absatz('Zusätzlich geprüft:');
  absatz(tabelle(['Thema', 'Nachweis', 'Ergebnis'], modell.ergaenzend.map((z) => [zelle(z.ziel), zelle(z.nachweis), ergebnis(z.ergebnis)])));

  absatz('## 2 Vorgehen');
  for (const text of modell.vorgehen.absaetze) absatz(text);
  absatz(modell.vorgehen.ebenen.map((ebene, i) => `${i + 1}. **${ebene.name}** (\`${ebene.ort}\`): ${ebene.text}`).join('\n'));
  for (const text of modell.vorgehen.danach) absatz(text);
  absatz(tabelle(['Umgebung des Testlaufs', 'Angabe'], modell.umgebung.map(([name, wert]) => [zelle(name), zelle(wert)])));

  absatz('## 3 Die zehn fiktiven Kunden');
  absatz(modell.kundenHinweis);
  absatz(
    tabelle(
      ['Nr.', 'Kunde', 'Ansprechpartner', 'Verkaufschancen und erreichter Status', 'Wiedervorlagen'],
      modell.kunden.map((kunde) => [
        zelle(kunde.nummer),
        `**${zelle(kunde.firma)}**<br>${zelle(kunde.ort)} · ${zelle(kunde.status)}`,
        kunde.ansprechpartner.map(zelle).join('<br>'),
        kunde.verkaufschancen.map((chance) => `${zelle(chance.titel)}, ${zelle(chance.wert)} € →&nbsp;**${zelle(chance.status)}**`).join('<br>'),
        zelle(kunde.wiedervorlagen),
      ]),
    ),
  );

  absatz('## 4 Abnahmetest im Browser');
  if (!modell.abnahme) {
    absatz(`> **Nicht ausgeführt.** ${modell.abnahmeGrund}`);
  } else {
    absatz(modell.abnahme.zusammenfassung);
    for (const gruppe of modell.abnahme.gruppen) {
      absatz(`### ${gruppe.buchstabe} · ${gruppe.name} (${gruppe.bestanden} von ${gruppe.gesamt} bestanden)`);
      absatz(
        tabelle(
          ['Nr.', 'Prüfung', 'Ergebnis'],
          gruppe.pruefungen.map((pruefung) => [
            `**${pruefung.id}**`,
            zelle(pruefung.titel) +
              (pruefung.hinweis ? `<br><sub>${zelle(pruefung.hinweis)}</sub>` : '') +
              (pruefung.fehler ? `<br><code>${zelle(pruefung.fehler)}</code>` : ''),
            bestanden(pruefung.ok),
          ]),
        ),
      );
    }
  }

  absatz('## 5 Definierte Status der Verkaufschancen');
  absatz(modell.statusText);
  absatz(tabelle(['Status', 'Bedeutung', 'Erlaubte nächste Status'], modell.status.map((s) => [`**${zelle(s.name)}**`, zelle(s.beschreibung), zelle(s.wechsel.join(', '))])));

  absatz('## 6 Automatische Tests');
  absatz(modell.automatisch.zusammenfassung);
  for (const gruppe of modell.automatisch.gruppen) {
    absatz(`### ${gruppe.name} (${gruppe.bestanden} von ${gruppe.tests} bestanden)`);
    absatz(
      tabelle(
        ['Datei', 'Geprüft wird', { name: 'Tests', zahl: true }, { name: 'bestanden', zahl: true }, 'Ergebnis'],
        gruppe.dateien.map((datei) => [
          `\`${datei.name}\``,
          zelle(datei.inhalt),
          datei.tests,
          datei.bestanden,
          ergebnis(datei.fehlgeschlagen === 0 ? { art: 'ok', text: 'bestanden' } : { art: 'fehler', text: `${datei.fehlgeschlagen} fehlgeschlagen` }),
        ]),
      ),
    );
  }
  if (modell.automatisch.fehler.length > 0) {
    absatz('### Fehlgeschlagene Tests');
    absatz(tabelle(['Datei', 'Test', 'Meldung'], modell.automatisch.fehler.map((f) => [`\`${f.datei}\``, zelle(f.name), `<code>${zelle(f.meldung)}</code>`])));
  }
  absatz(`**Beispieldaten:** ${bestanden(modell.demo.ok)} – ${modell.demo.text}`);

  absatz('## 7 Gefundene und behobene Fehler');
  absatz(modell.fehlerText);
  absatz(
    tabelle(
      ['Nr.', 'Fehler und Auswirkung', 'Gefunden durch', 'Behebung', 'Abgesichert durch'],
      modell.fehler.map((eintrag, i) => [
        i + 1,
        `**${zelle(eintrag.titel)}**<br>${zelle(eintrag.auswirkung)}`,
        zelle(eintrag.gefunden),
        zelle(eintrag.behebung),
        zelle(eintrag.nachtest),
      ]),
    ),
  );

  absatz('## 8 Bekannte Grenzen');
  absatz(modell.grenzenText);
  absatz(tabelle(['Thema', 'Stand'], modell.grenzen.map((eintrag) => [`**${zelle(eintrag.thema)}**`, zelle(eintrag.text)])));

  if (modell.bilder.length > 0) {
    absatz('## 9 Bildschirmfotos');
    absatz(modell.bilderText);
    modell.bilder.forEach((bild, i) => {
      absatz(`**Bild ${i + 1}** ${bild.titel}`, '', `<img src="bilder/${bild.datei}" alt="${zelle(bild.titel).replace(/"/g, '&quot;')}" width="${bild.schmal ? 390 : 960}">`);
    });
  }

  absatz(`## ${modell.bilder.length > 0 ? '10' : '9'} Tests wiederholen`);
  absatz(modell.wiederholenText);
  absatz(['```', ...modell.befehle.map(([befehl, zweck]) => `${befehl.padEnd(22)}# ${zweck}`), '```'].join('\n'));

  return `${teile.join('\n\n')}\n`;
}

module.exports = { alsMarkdown };
