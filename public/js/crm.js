/*
 * Kleine Bequemlichkeiten. Das CRM funktioniert vollständig auch ohne dieses Skript.
 */
(function () {
  'use strict';

  // Rückmeldung („… wurde gespeichert“) nur einmal zeigen: Der Schlüssel verschwindet
  // aus der Adresse, damit „Neu laden“ oder ein Lesezeichen sie nicht wiederholt.
  var adresse = new URL(window.location.href);
  if (adresse.searchParams.has('ok')) {
    adresse.searchParams.delete('ok');
    window.history.replaceState(null, '', adresse.pathname + adresse.search + adresse.hash);
  }

  // Doppeltes Absenden verhindern: Nach dem ersten Klick sind die Schaltflächen des
  // Formulars gesperrt. Erst danach sperren, sonst fehlt der Wert der geklickten Schaltfläche.
  document.addEventListener('submit', function (ereignis) {
    var formular = ereignis.target;
    if (formular.method !== 'post') return;
    if (formular.dataset.gesendet === '1') {
      ereignis.preventDefault();
      return;
    }
    formular.dataset.gesendet = '1';
    window.setTimeout(function () {
      formular.querySelectorAll('button').forEach(function (knopf) {
        knopf.disabled = true;
      });
    }, 0);
  });

  // Kommt die Seite aus dem Zwischenspeicher zurück (Zurück-Taste), wieder freigeben.
  window.addEventListener('pageshow', function () {
    document.querySelectorAll('form[data-gesendet]').forEach(function (formular) {
      delete formular.dataset.gesendet;
      formular.querySelectorAll('button').forEach(function (knopf) {
        knopf.disabled = false;
      });
    });
  });
})();
