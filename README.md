# Tagesliste

Eine installierbare, deutschsprachige Tagescheckliste für das iPhone. Die statischen Dateien laufen auf GitHub Pages ohne Build-Schritt. Aufgaben und Erledigungen werden lokal in IndexedDB gespeichert.

## Auf dem iPhone

Öffne [Tagesliste](https://amirhossin27-dev.github.io/daily-tasks/) in Safari und wähle **Teilen → Zum Home-Bildschirm**. Öffne die installierte App einmal online, damit ihre Dateien für den Offline-Betrieb gespeichert werden. Lege Aufgaben am besten direkt in der installierten App an. Beim Löschen ihrer Website-Daten gehen lokal gespeicherte Aufgaben verloren. Sichere sie deshalb regelmäßig über **Daten sichern** unten in der Liste. Die JSON-Datei spielst du über **Wiederherstellen** wieder ein. Aufgaben, die auch in der Sicherung stehen, bekommen dabei deren Stand. Alle anderen bleiben erhalten.

- Mit den Pfeilen wechselst du den Tag. Ein Tipp auf das Datum öffnet den Monatskalender.
- Über den runden **＋**-Button oben rechts legst du Titel und Uhrzeit fest. Die optionale Dauer erscheint in Minuten oder Stunden direkt hinter dem Titel.
- Über das **Mikrofon** links neben dem ＋ legst du eine Aufgabe per Sprache an. Das Feld öffnet sich mit Tastatur. Tippe auf das Mikrofon der iPhone-Tastatur und sprich, z. B. „Morgen um 8 Zahnarzt eine Stunde“ oder „Jeden Montag 18 Uhr Sport“. Die App erkennt direkt auf dem Gerät Tag (heute, morgen, übermorgen, Wochentag, 24.12.), Uhrzeit (um 8, 14:30, halb 7, heute Abend um 7, in 30 Minuten), Dauer und Wiederholung (täglich, jeden Montag, wöchentlich, monatlich). Der Rest wird zum Titel. Ohne Uhrzeit schlägt sie die nächste volle Stunde vor. **Fertig** auf der Tastatur oder **Aufgabe anlegen** legt sie sofort an, die Liste springt zu ihrem Tag. Die Bestätigung bietet **Bearbeiten** und **Rückgängig**. Die Spracherkennung im Browser steht in Apps vom Home-Bildschirm nicht zur Verfügung, deshalb läuft das Diktat über die Tastatur.
- Halte eine Aufgabe kurz gedrückt, bis sie sich anhebt, und ziehe sie nach oben oder unten. Sie bekommt die Uhrzeit zwischen ihren neuen Nachbarn (zwischen 08:00 und 09:00 wird sie 08:30). Ganz oben landet sie 30 Minuten vor der ersten, ganz unten 30 Minuten nach der letzten Aufgabe. Bei Serien ändert sich nur dieser Termin, der Bearbeitungsdialog zeigt weiter die Uhrzeit der Serie. Die Bestätigung bietet **Rückgängig**.
- Ein Tipp auf den Kreis hakt genau diesen Termin ab. Über den Titel bearbeitest du die Aufgabe. Änderungen und Löschung einer Serie gelten für die gesamte Serie.
- Wische eine Aufgabe über die halbe Zeile nach links und lass los, um sie auf den Folgetag zu verschieben. Wischst du kürzer, tippe auf **Morgen** (an anderen Kalendertagen **Folgetag**). Im Bearbeitungsdialog ist dieselbe Aktion mit Zieldatum verfügbar. Bei Serien verschiebst du nur den gewählten Termin. Die Bestätigung bietet **Rückgängig**.
- Über **Diesen Termin priorisieren** hebst du seine Uhrzeit hervor. **Als Favorit merken** macht Titel, Uhrzeit und Dauer im Formular für neue Aufgaben wiederverwendbar. Wähle die Vorlage im Dropdown **Favorit auswählen**. Über **Bearbeiten** lassen sich Vorlagen entfernen.
- Bei Mahlzeiten wie **Frühstück**, **Mittagessen**, **Abendessen**, **Snack** oder **Lunch** steht unter dem Titel, was du gegessen hast. Tippe auf **＋ Essen eintragen** oder auf die Essenszeile. Mahlzeiten erkennst du am Besteck-Symbol hinter dem Titel. Tippe Chips unter **Zuletzt gegessen** an, tippe Neues ein oder übernimm mit **Wie gestern** die letzte Mahlzeit dieser Aufgabe. Unter **Details** kannst du optional Menge und Kalorien angeben, die beim nächsten Mal vorgeschlagen werden. Titel wie „Abendessen kochen“ zählen nicht als Mahlzeit. Über den Schalter **Essen erfassen** im Bearbeitungsdialog aktivierst oder deaktivierst du das für jede Aufgabe, und Favoriten merken sich diese Einstellung. Leerst du eine Mahlzeit, kannst du das in der Bestätigung rückgängig machen. Löschst du eine ganze Aufgabe, bleibt ihr eingetragenes Essen für die Vorschläge erhalten.
- Wische über die halbe Zeile nach rechts und bestätige den Termin im Löschdialog. Ein kurzer Wisch legt den Button **Löschen** frei. Bei einer Serie betrifft das nur diesen Eintrag. Die Bestätigung bietet **Rückgängig**. Gespeicherte Favoriten bleiben als Vorlage verfügbar.
- Wiederholungen unterstützen beliebige Intervalle in Tagen, Wochen oder Monaten. Wochen können mehrere Wochentage enthalten. Monatliche Serien überspringen Monate ohne den gewählten Kalendertag.
- Erinnerungen erscheinen bei geöffneter, sichtbarer App. Für Hinweise bei geschlossener App öffne eine gespeicherte Aufgabe und wähle **In Kalender übernehmen (.ics)**. Importiere die Datei in einen Kalender mit aktivierten Mitteilungen. Sie enthält Wiederholung und Alarm. Änderungen an der Tagesliste werden nicht mit importierten Terminen synchronisiert.

## Lokal starten

Im Projektordner `python3 -m http.server 3000` ausführen und `http://localhost:3000` öffnen. HTTPS oder localhost ist für den Service Worker erforderlich. Bei Änderungen an den ausgelieferten Dateien die Cache-Version in `sw.js` erhöhen.

## GitHub Pages

Unter **Settings → Pages → Deploy from a branch** den Branch **main** und den Ordner **/(root)** wählen. Die relativen Asset-URLs unterstützen den Projektpfad `/daily-tasks/`.
