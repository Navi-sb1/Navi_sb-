'use strict';

/**
 * Zehn frei erfundene Kunden zum Ausprobieren und für die Abnahmetests.
 *
 * Alles hier ist fiktiv: Firmen und Personen gibt es nicht, die Straßen sind
 * Platzhalter, E-Mail- und Internetadressen enden auf die reservierte Endung
 * „.example“, und die Telefonnummern stammen aus den Nummernblöcken, die die
 * Bundesnetzagentur für Film und Fernsehen freihält (sie sind nicht vergeben).
 *
 * Termine sind relativ zum heutigen Tag angegeben (inTagen: -3 = vor drei Tagen),
 * damit es immer überfällige, heute fällige und kommende Wiedervorlagen gibt.
 *
 * weg:  die Status, durch die eine Verkaufschance nach dem Anlegen („Neu“) geführt wird
 */
const KUNDEN = [
  {
    firma: 'Österle Feinblech KG',
    status: 'aktiv',
    branche: 'Blechbearbeitung',
    strasse: 'Musterweg 12',
    plz: '50667',
    ort: 'Köln',
    land: 'Deutschland',
    telefon: '0221 4710 101',
    email: 'info@oesterle-feinblech.example',
    website: 'www.oesterle-feinblech.example',
    notizen: 'Stammkunde seit 2019. Bestellt Feinblech in Tafeln, Lieferung bevorzugt dienstags.',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'René', nachname: 'Weiß', funktion: 'Einkaufsleitung', telefon: '0221 4710 102', mobil: '0171 39200 11', email: 'rene.weiss@oesterle-feinblech.example' },
      { anrede: 'Frau', vorname: 'Aylin', nachname: 'Öztürk', funktion: 'Geschäftsführung', telefon: '0221 4710 100', mobil: '', email: 'aylin.oeztuerk@oesterle-feinblech.example' },
    ],
    verkaufschancen: [
      { titel: 'Rahmenvertrag Feinblech 2027', wert: '48.500,00', abschlussInTagen: 21, ansprechpartner: 0, weg: ['qualifiziert', 'angebot'], beschreibung: 'Jahresbedarf ca. 60 t DC01, Abruf in Monatslosen.' },
      { titel: 'Edelstahl-Zuschnitte Sonderformat', wert: '7.250,00', abschlussInTagen: -4, ansprechpartner: 0, weg: ['qualifiziert', 'angebot', 'gewonnen'], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Angebot Rahmenvertrag nachfassen', inTagen: -3, chance: 0, ansprechpartner: 0, notiz: 'Herr Weiß wollte die Mengen intern abstimmen.' },
      { betreff: 'Liefertermin Sonderformat bestätigen', inTagen: 0, chance: 1, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Brückner & Söhne Stahlbau GmbH',
    status: 'aktiv',
    branche: 'Stahlbau',
    strasse: 'Beispielstraße 48',
    plz: '20095',
    ort: 'Hamburg',
    land: 'Deutschland',
    telefon: '040 66969 210',
    email: 'kontakt@brueckner-stahlbau.example',
    website: 'www.brueckner-stahlbau.example',
    notizen: 'Familienbetrieb, Hallenbau und Treppenanlagen.',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'Jörg', nachname: 'Brückner', funktion: 'Geschäftsführer', telefon: '040 66969 211', mobil: '0171 39200 24', email: 'joerg.brueckner@brueckner-stahlbau.example' },
      { anrede: 'Frau', vorname: 'Svenja', nachname: 'Petersen', funktion: 'Einkauf', telefon: '040 66969 214', mobil: '', email: 'svenja.petersen@brueckner-stahlbau.example' },
    ],
    verkaufschancen: [
      { titel: 'Träger und Profile Hallenneubau', wert: '132.000,00', abschlussInTagen: 35, ansprechpartner: 1, weg: ['qualifiziert', 'angebot', 'verhandlung'], beschreibung: 'HEA/HEB-Profile, ca. 85 t, Lieferung in drei Abschnitten.' },
    ],
    wiedervorlagen: [
      { betreff: 'Preisgespräch Hallenneubau vorbereiten', inTagen: 2, chance: 0, ansprechpartner: 0, notiz: 'Staffelpreise und Zahlungsziel klären.' },
    ],
  },
  {
    firma: 'Nordkante Maschinenbau AG',
    status: 'interessent',
    branche: 'Maschinenbau',
    strasse: 'Am Testfeld 3',
    plz: '22113',
    ort: 'Hamburg',
    land: 'Deutschland',
    telefon: '040 66969 330',
    email: 'einkauf@nordkante-maschinenbau.example',
    website: 'https://www.nordkante-maschinenbau.example',
    notizen: 'Kontakt von der Fachmesse. Sucht Zweitlieferanten für Präzisionsstahlrohre.',
    ansprechpartner: [
      { anrede: 'Frau', vorname: 'Dr. Katharina', nachname: 'Lindqvist', funktion: 'Leitung strategischer Einkauf', telefon: '040 66969 331', mobil: '0176 040690 15', email: 'k.lindqvist@nordkante-maschinenbau.example' },
    ],
    verkaufschancen: [
      { titel: 'Präzisionsstahlrohre Erstauftrag', wert: '18.900,00', abschlussInTagen: 45, ansprechpartner: 0, weg: ['qualifiziert'], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Muster und Werkszeugnisse zusenden', inTagen: -1, chance: 0, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Weißgerber Apparatebau GmbH',
    status: 'aktiv',
    branche: 'Apparate- und Behälterbau',
    strasse: 'Probeallee 7',
    plz: '80331',
    ort: 'München',
    land: 'Deutschland',
    telefon: '089 99998 410',
    email: 'office@weissgerber-apparatebau.example',
    website: 'www.weissgerber-apparatebau.example',
    notizen: '',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'Maximilian', nachname: 'Weißgerber', funktion: 'Technischer Leiter', telefon: '089 99998 412', mobil: '', email: 'm.weissgerber@weissgerber-apparatebau.example' },
      { anrede: 'Frau', vorname: 'Zoë', nachname: 'Krämer', funktion: 'Disposition', telefon: '089 99998 415', mobil: '0171 39200 37', email: 'zoe.kraemer@weissgerber-apparatebau.example' },
    ],
    verkaufschancen: [
      { titel: 'Edelstahlbleche 1.4404 für Behälterserie', wert: '64.800,00', abschlussInTagen: 14, ansprechpartner: 0, weg: ['qualifiziert', 'angebot', 'verhandlung'], beschreibung: 'Bleche 6 und 8 mm, mit Abnahmeprüfzeugnis 3.1.' },
      { titel: 'Rohrbögen Nachbestellung', wert: '3.480,00', abschlussInTagen: -10, ansprechpartner: 1, weg: ['qualifiziert', 'angebot', 'verhandlung', 'verloren'], verlustgrund: 'Wettbewerber war rund 8 % günstiger und konnte ab Lager liefern.', beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Entscheidung Behälterserie abfragen', inTagen: 0, chance: 0, ansprechpartner: 0, notiz: 'Angekündigt für diese Woche.' },
      { betreff: 'Jahresgespräch terminieren', inTagen: 12, chance: null, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Fördertechnik Grünwald GmbH',
    status: 'aktiv',
    branche: 'Fördertechnik',
    strasse: 'Musterring 21',
    plz: '60311',
    ort: 'Frankfurt am Main',
    land: 'Deutschland',
    telefon: '069 90009 520',
    email: 'info@foerdertechnik-gruenwald.example',
    website: 'www.foerdertechnik-gruenwald.example',
    notizen: 'Zahlt zuverlässig, legt Wert auf feste Liefertermine.',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'Tobias', nachname: 'Grünwald', funktion: 'Inhaber', telefon: '069 90009 521', mobil: '0176 040690 28', email: 't.gruenwald@foerdertechnik-gruenwald.example' },
    ],
    verkaufschancen: [
      { titel: 'Rollenbahn-Profile Quartalsbedarf', wert: '22.400,00', abschlussInTagen: 9, ansprechpartner: 0, weg: ['qualifiziert', 'angebot'], beschreibung: '' },
      { titel: 'Verzinkte Konsolen Sonderanfertigung', wert: '9.900,00', abschlussInTagen: 28, ansprechpartner: 0, weg: [], beschreibung: 'Zeichnung liegt noch nicht vor.' },
    ],
    wiedervorlagen: [
      { betreff: 'Zeichnung Konsolen anfordern', inTagen: 3, chance: 1, ansprechpartner: 0, notiz: '' },
      { betreff: 'Rückruf wegen Lieferterminen', inTagen: -8, chance: null, ansprechpartner: 0, notiz: 'Erledigt – Termine telefonisch bestätigt.', erledigt: true },
    ],
  },
  {
    firma: 'Kupferhof Elektrotechnik e. K.',
    status: 'interessent',
    branche: 'Elektrotechnik',
    strasse: 'Beispielgasse 5',
    plz: '10115',
    ort: 'Berlin',
    land: 'Deutschland',
    telefon: '030 23125 610',
    email: 'post@kupferhof-elektro.example',
    website: '',
    notizen: 'Kleiner Betrieb, fragt Kupferschienen in Kleinmengen an.',
    ansprechpartner: [
      { anrede: 'Frau', vorname: 'Małgorzata', nachname: 'Nowak', funktion: 'Inhaberin', telefon: '030 23125 610', mobil: '0171 39200 46', email: 'm.nowak@kupferhof-elektro.example' },
    ],
    verkaufschancen: [
      { titel: 'Kupferschienen Probebestellung', wert: '1.950,00', abschlussInTagen: 6, ansprechpartner: 0, weg: [], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Bedarf und Mengen telefonisch klären', inTagen: 5, chance: 0, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Alpenrand Fassadenbau GmbH',
    status: 'aktiv',
    branche: 'Fassaden- und Metallbau',
    strasse: 'Am Musterhang 9',
    plz: '81667',
    ort: 'München',
    land: 'Deutschland',
    telefon: '089 99998 730',
    email: 'info@alpenrand-fassadenbau.example',
    website: 'www.alpenrand-fassadenbau.example',
    notizen: '',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'Florian', nachname: 'Huber', funktion: 'Projektleitung', telefon: '089 99998 733', mobil: '0176 040690 39', email: 'f.huber@alpenrand-fassadenbau.example' },
      { anrede: 'Frau', vorname: 'Lea', nachname: 'Strauß', funktion: 'Kalkulation', telefon: '089 99998 735', mobil: '', email: 'l.strauss@alpenrand-fassadenbau.example' },
    ],
    verkaufschancen: [
      { titel: 'Aluminium-Verbundplatten Bürogebäude', wert: '86.300,00', abschlussInTagen: -2, ansprechpartner: 0, weg: ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'], beschreibung: 'Auftrag erteilt, Lieferung in zwei Teillieferungen.' },
      { titel: 'Unterkonstruktion Edelstahl', wert: '15.600,00', abschlussInTagen: 18, ansprechpartner: 1, weg: ['qualifiziert', 'angebot'], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Auftragsbestätigung Verbundplatten versenden', inTagen: -5, chance: 0, ansprechpartner: 0, notiz: '' },
      { betreff: 'Kalkulation Unterkonstruktion besprechen', inTagen: 6, chance: 1, ansprechpartner: 1, notiz: '' },
    ],
  },
  {
    firma: 'Mainufer Aufzugskomponenten GmbH',
    status: 'interessent',
    branche: 'Aufzugsbau',
    strasse: 'Probestraße 30',
    plz: '60327',
    ort: 'Frankfurt am Main',
    land: 'Deutschland',
    telefon: '069 90009 840',
    email: 'einkauf@mainufer-aufzug.example',
    website: 'www.mainufer-aufzug.example',
    notizen: 'Benötigt Führungsschienen-Halter und Blechteile für Kabinen.',
    ansprechpartner: [
      { anrede: 'Herr', vorname: 'Emre', nachname: 'Yıldız', funktion: 'Einkauf', telefon: '069 90009 842', mobil: '', email: 'e.yildiz@mainufer-aufzug.example' },
    ],
    verkaufschancen: [
      { titel: 'Kabinenbleche gebürstet, Serie A', wert: '27.750,00', abschlussInTagen: 40, ansprechpartner: 0, weg: ['qualifiziert'], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Erstbesuch vereinbaren', inTagen: 1, chance: 0, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Spreewerk Metallwaren UG',
    status: 'inaktiv',
    branche: 'Metallwaren',
    strasse: 'Musterufer 2',
    plz: '12435',
    ort: 'Berlin',
    land: 'Deutschland',
    telefon: '030 23125 950',
    email: 'hallo@spreewerk-metallwaren.example',
    website: '',
    notizen: 'Seit zwei Jahren keine Bestellung mehr.',
    ansprechpartner: [
      { anrede: '', vorname: 'Kim', nachname: 'Schäfer', funktion: 'Geschäftsführung', telefon: '030 23125 950', mobil: '', email: 'kim.schaefer@spreewerk-metallwaren.example' },
    ],
    verkaufschancen: [
      { titel: 'Reaktivierung: Lochbleche Standardprogramm', wert: '4.200,00', abschlussInTagen: -20, ansprechpartner: 0, weg: ['verloren'], verlustgrund: 'Kein Bedarf, Fertigung wurde eingestellt.', beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'In einem halben Jahr erneut nachfragen', inTagen: 180, chance: null, ansprechpartner: 0, notiz: '' },
    ],
  },
  {
    firma: 'Rheinbogen Kälte- und Klimatechnik GmbH',
    status: 'aktiv',
    branche: 'Kälte- und Klimatechnik',
    strasse: 'Beispielplatz 14',
    plz: '50679',
    ort: 'Köln',
    land: 'Deutschland',
    telefon: '0221 4710 660',
    email: 'info@rheinbogen-klima.example',
    website: 'www.rheinbogen-klima.example',
    notizen: 'Schwesterfirma in Österreich fragt gelegentlich mit an.',
    ansprechpartner: [
      { anrede: 'Frau', vorname: 'Hannah', nachname: 'Vogel', funktion: 'Leitung Beschaffung', telefon: '0221 4710 662', mobil: '0171 39200 58', email: 'h.vogel@rheinbogen-klima.example' },
      { anrede: 'Herr', vorname: 'Stefan', nachname: 'Müller', funktion: 'Arbeitsvorbereitung', telefon: '0221 4710 668', mobil: '', email: 's.mueller@rheinbogen-klima.example' },
    ],
    verkaufschancen: [
      { titel: 'Kupferrohre und Fittings Jahresbedarf', wert: '39.000,00', abschlussInTagen: 25, ansprechpartner: 0, weg: ['qualifiziert', 'angebot', 'verhandlung'], beschreibung: '' },
      { titel: 'Gehäusebleche verzinkt', wert: '11.300,00', abschlussInTagen: 50, ansprechpartner: 1, weg: [], beschreibung: '' },
    ],
    wiedervorlagen: [
      { betreff: 'Gegenangebot Jahresbedarf prüfen', inTagen: -2, chance: 0, ansprechpartner: 0, notiz: 'Frau Vogel erwartet Rückmeldung zum Kupferzuschlag.' },
      { betreff: 'Musterbleche abholen lassen', inTagen: 4, chance: 1, ansprechpartner: 1, notiz: '' },
      { betreff: 'Bonitätsauskunft erneuern', inTagen: -15, chance: null, ansprechpartner: null, notiz: '', erledigt: true },
    ],
  },
];

module.exports = { KUNDEN };
