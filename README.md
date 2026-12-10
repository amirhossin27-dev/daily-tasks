# Tagesliste

Eine installierbare, deutschsprachige Tagescheckliste für das iPhone. Die statischen Dateien laufen auf GitHub Pages ohne Build-Schritt. Aufgaben und Erledigungen werden lokal in IndexedDB gespeichert.

## Auf dem iPhone

Öffne [Tagesliste](https://amirhossin27-dev.github.io/daily-tasks/) in Safari und wähle **Teilen → Zum Home-Bildschirm**. Öffne die installierte App einmal online, damit ihre Dateien für den Offline-Betrieb gespeichert werden. Lege Aufgaben am besten direkt in der installierten App an. Beim Löschen ihrer Website-Daten gehen lokal gespeicherte Aufgaben verloren.

- Mit den Pfeilen wechselst du den Tag. Ein Tipp auf das Datum öffnet den Monatskalender.
- Über **Aufgabe hinzufügen** legst du Titel und Uhrzeit fest. Die optionale Dauer erscheint in Minuten oder Stunden direkt hinter dem Titel.
- Ein Tipp auf den Kreis hakt genau diesen Termin ab. Über den Titel bearbeitest du die Aufgabe. Änderungen und Löschung einer Serie gelten für die gesamte Serie.
- Wische eine Aufgabe nach links und tippe auf **Morgen** (an anderen Kalendertagen **Folgetag**). Im Bearbeitungsdialog ist dieselbe Aktion mit Zieldatum verfügbar. Bei Serien verschiebst du nur den gewählten Termin. Die Bestätigung bietet **Rückgängig**.
- Über **Diesen Termin priorisieren** hebst du seine Uhrzeit hervor. **Als Favorit merken** macht Titel, Uhrzeit und Dauer im Formular für neue Aufgaben wiederverwendbar. Dort lassen sich Vorlagen auch wieder entfernen.
- Wische nach rechts, tippe auf **Löschen** und bestätige den Termin. Bei einer Serie betrifft das nur diesen Eintrag. Gespeicherte Favoriten bleiben als Vorlage verfügbar.
- Wiederholungen unterstützen beliebige Intervalle in Tagen, Wochen oder Monaten. Wochen können mehrere Wochentage enthalten. Monatliche Serien überspringen Monate ohne den gewählten Kalendertag.
- Erinnerungen erscheinen bei geöffneter, sichtbarer App. Für Hinweise bei geschlossener App öffne eine gespeicherte Aufgabe und wähle **In Kalender übernehmen (.ics)**. Importiere die Datei in einen Kalender mit aktivierten Mitteilungen. Sie enthält Wiederholung und Alarm. Änderungen an der Tagesliste werden nicht mit importierten Terminen synchronisiert.

## Lokal starten

Im Projektordner `python3 -m http.server 3000` ausführen und `http://localhost:3000` öffnen. HTTPS oder localhost ist für den Service Worker erforderlich. Bei Änderungen an den ausgelieferten Dateien die Cache-Version in `sw.js` erhöhen.

## GitHub Pages

Unter **Settings → Pages → Deploy from a branch** den Branch **main** und den Ordner **/(root)** wählen. Die relativen Asset-URLs unterstützen den Projektpfad `/daily-tasks/`.
