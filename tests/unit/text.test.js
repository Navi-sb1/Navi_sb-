'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normA, normB, suchbegriffe, enthaelt, rufnummer, ohneUnsichtbares } = require('../../src/text');

function findet(text, eingabe) {
  return suchbegriffe(eingabe).every((begriff) => enthaelt(text, begriff.a, begriff.b));
}

test('Normalisierung in zwei Lesarten', () => {
  assert.equal(normA('Müller'), 'muller');
  assert.equal(normB('Müller'), 'mueller');
  assert.equal(normA('WEISS & Söhne'), 'weiss & sohne');
  assert.equal(normA('Weiß'), 'weiss');
  assert.equal(normB('Österle'), 'oesterle');
  assert.equal(normA('René'), 'rene');
  assert.equal(normA(null), '');
  assert.equal(normB(undefined), '');
});

test('Buchstaben ohne Unicode-Zerlegung werden trotzdem gefunden', () => {
  assert.equal(normA('Małgorzata'), 'malgorzata');
  assert.equal(normA('Yıldız'), 'yildiz');
  assert.equal(normA('İstanbul'), 'istanbul');
  assert.equal(normA('Đorđević'), 'dordevic');
  assert.equal(normB('Đorđević'), 'djordjevic');
  assert.equal(normA('Søren Æbelø'), 'soren aebelo');
});

test('Suche ist unabhängig von Groß-/Kleinschreibung und Umlautschreibweise', () => {
  const text = 'Österle Feinblech KG Köln René Weiß Aylin Öztürk';
  for (const eingabe of ['österle', 'OSTERLE', 'oesterle', 'köln', 'koeln', 'Koln', 'weiss', 'weiß', 'rene', 'René', 'öztürk', 'ozturk', 'oeztuerk']) {
    assert.equal(findet(text, eingabe), true, `„${eingabe}“ muss gefunden werden`);
  }
  assert.equal(findet('Mueller Metallbau', 'müller'), true, 'ausgeschriebener Umlaut im Bestand');
  assert.equal(findet(text, 'hamburg'), false);
});

test('Vorab zerlegte Umlaute (a + Trema) verhalten sich wie zusammengesetzte', () => {
  const zerlegt = 'A\u0308rztebedarf Mu\u0308ller';
  assert.equal(findet(zerlegt, 'ärztebedarf'), true);
  assert.equal(findet(zerlegt, 'aerztebedarf'), true);
  assert.equal(findet(zerlegt, 'mueller'), true);
  assert.equal(findet('Ärztebedarf', 'a\u0308rzte'), true);
});

test('Mehrere Suchbegriffe müssen alle vorkommen', () => {
  const text = 'Weißgerber Apparatebau GmbH München';
  assert.equal(findet(text, 'gmbh münchen'), true);
  assert.equal(findet(text, 'gmbh hamburg'), false);
  assert.equal(findet(text, '   weissgerber    '), true, 'überzählige Leerzeichen stören nicht');
});

test('suchbegriffe: leere Eingabe ergibt keine Begriffe, höchstens acht Begriffe', () => {
  assert.deepEqual(suchbegriffe(''), []);
  assert.deepEqual(suchbegriffe('   '), []);
  assert.deepEqual(suchbegriffe(null), []);
  assert.equal(suchbegriffe('a b c d e f g h i j k').length, 8);
});

test('Zeichen mit Sonderbedeutung in SQL oder Mustern sind gewöhnlicher Text', () => {
  assert.equal(findet('100 % Stahl_Handel', '%'), true);
  assert.equal(findet('Müller GmbH', '%'), false);
  assert.equal(findet('Stahl_Handel', '_'), true);
  assert.equal(findet("O'Brien Metals", "o'brien"), true);
});

test('rufnummer: nur Ziffern, deutsche Ländervorwahl wird zur führenden 0', () => {
  const { rufnummer } = require('../../src/text');
  assert.equal(rufnummer('0221 4710 101'), '02214710101');
  assert.equal(rufnummer('0221/4710-101'), '02214710101');
  assert.equal(rufnummer('(0221) 4710 101'), '02214710101');
  assert.equal(rufnummer('+49 221 4710 101'), '02214710101');
  assert.equal(rufnummer('+49 (0) 221 4710101'), '02214710101');
  assert.equal(rufnummer('0049 221 4710 101'), '02214710101');
  assert.equal(rufnummer('+43 1 23456'), '43123456');
  assert.equal(rufnummer('+43 (0) 1 23456'), '43123456');
  assert.equal(rufnummer('0049 (0)221 4710101'), '02214710101');
  // Ohne Ländervorwahl ist die eingeklammerte 0 die Null der Ortsvorwahl und bleibt.
  assert.equal(rufnummer('(0)221 4710101'), '02214710101');
  assert.equal(rufnummer('0043 1 23456'), '43123456');
  assert.equal(rufnummer(''), '');
  assert.equal(rufnummer(null), '');
});

test('rufnummerAusSuche: erkennt Rufnummern, lässt alles andere in Ruhe', () => {
  const { rufnummerAusSuche } = require('../../src/text');
  assert.equal(rufnummerAusSuche('02214710101'), '02214710101');
  assert.equal(rufnummerAusSuche(' +49 221 4710-101 '), '02214710101');
  assert.equal(rufnummerAusSuche('4710 101'), '4710101');
  assert.equal(rufnummerAusSuche('50667'), null, 'eine Postleitzahl ist keine Rufnummer');
  assert.equal(rufnummerAusSuche('0221'), null, 'zu kurz');
  assert.equal(rufnummerAusSuche('köln 0221 4710'), null, 'gemischte Suche bleibt eine Textsuche');
  assert.equal(rufnummerAusSuche('K-10001'), null);
  assert.equal(rufnummerAusSuche(''), null);
});

test('suchbegriffe: „K10007“ ohne Bindestrich steht auch für die Kundennummer K-10007', () => {
  assert.deepEqual(suchbegriffe('K10007'), [{ a: 'k10007', b: 'k-10007' }]);
  assert.deepEqual(suchbegriffe('k1234'), [{ a: 'k1234', b: 'k1234' }], 'zu kurz für eine Kundennummer');
  assert.deepEqual(suchbegriffe('K10007x'), [{ a: 'k10007x', b: 'k10007x' }]);
  assert.equal(findet('Österle Feinblech KG K-10007 Köln', 'k10007'), true, 'die Kundennummer');
  assert.equal(findet('K10007 Logistik GmbH K-10001 Berlin', 'k10007'), true, 'eine Firma, die so heißt');
  assert.equal(findet('Österle Feinblech KG K-10001 Köln', 'k10007'), false);
});

test('unsichtbare Zeichen spielen für die Suche keine Rolle', () => {
  assert.equal(normA('Stahl\u00adbau'), 'stahlbau');
  assert.equal(normB('Mül\u200bler'), 'mueller');
  assert.equal(findet('Stahl\u00adbau GmbH', 'stahlbau'), true);
  assert.deepEqual(suchbegriffe('stahl\u200bbau'), [{ a: 'stahlbau', b: 'stahlbau' }]);
  assert.deepEqual(suchbegriffe('\u200b \u00ad'), []);
});

test('ohneUnsichtbares: entfernt Formatierungszeichen; nur Unsichtbares ergibt leer', () => {
  assert.equal(ohneUnsichtbares('Stahl\u00adbau\u200b GmbH\ufeff'), 'Stahlbau GmbH');
  assert.equal(ohneUnsichtbares('\u202eGmbH'), 'GmbH', 'keine umgekehrte Schreibrichtung');
  for (const leer of ['\u200b\u2060', '\u3164', '\u2800 \u2800', '\u200d', '  ', '']) assert.equal(ohneUnsichtbares(leer), '');
  // Zusätze ohne Buchstaben, an dem sie hängen könnten: Varianten-Wähler, unsichtbarer Verbinder, einzelner Akzent
  for (const leer of ['\ufe0f', '\u034f', ' \u0301 ', '\u200d\ufe0f']) assert.equal(ohneUnsichtbares(leer), '');
  assert.equal(ohneUnsichtbares('Rene\u0301'), 'Rene\u0301', 'ein Akzent an einem Buchstaben bleibt');
  assert.equal(ohneUnsichtbares('A\u200dB'), 'A\u200dB', 'Verbindungszeichen zwischen sichtbaren Zeichen bleiben');
  assert.equal(ohneUnsichtbares(null), '');
});
