import type { LegalTexts } from './types'

const de: LegalTexts = {
  privacy: {
    title: 'Datenschutzerklärung',
    intro: 'Diese Erklärung beschreibt, welche personenbezogenen Daten die Website von Yusuf Barber verarbeitet, wozu, wie lange, wer daran beteiligt ist und welche Rechte du hast. Sie beschreibt die Website so, wie sie heute funktioniert.',
    sections: [
      { h: '1. Verantwortlich', p: ['Yusuf Barber, {address}.', 'Telefon: {phone} · E-Mail: {email}. Du kannst uns auch persönlich im Salon fragen.'] },
      {
        h: '2. Aktueller technischer Stand',
        p: [
          'Die Online-Buchung, „Meine Termine“ und die Bewertungen laufen derzeit im Demo-Modus. Was du dort eingibst, wird nur im Speicher deines eigenen Browsers auf deinem Gerät gespeichert. Es wird nicht an den Salon oder an einen Server gesendet, und der Salon erhält es nicht. Für eine echte Buchung ruf bitte {phone} an.',
          'Bevor die Online-Buchung an einen Server angebunden wird, wird diese Erklärung aktualisiert.',
        ],
      },
      {
        h: '3. Welche Daten wir verarbeiten und wozu',
        list: [
          'Buchung: Vorname, Nachname, Telefonnummer, gewählte Leistungen, Barbier, Datum und Uhrzeit sowie eine optionale Notiz für den Barbier — um deinen Termin zu vereinbaren und zu verwalten. Eine E-Mail-Adresse oder ein Konto ist nicht nötig.',
          '„Meine Termine“: Vorname, Nachname und Telefonnummer, die du eingibst, werden mit den in deinem Browser gespeicherten Buchungen verglichen. Die Zeitpunkte deiner Suchen werden 10 Minuten gespeichert, um die Anzahl der Suchen zu begrenzen (Schutz vor Missbrauch).',
          'Bewertungen: Name, Sternebewertung, optionaler Kommentar, Sprache und Datum sowie eine zufällige Gerätekennung, die in deinem Browser erzeugt wird, um Spam und doppelte Bewertungen zu verhindern. Eine Bewertung wird erst nach Prüfung durch den Salon veröffentlicht, mit Name, Bewertung, Kommentar und Datum.',
          'Kontaktformular: Das Formular selbst sendet nichts. Es öffnet dein eigenes E-Mail-Programm mit einer Nachricht an {email}. Wenn du diese E-Mail sendest, erhalten wir deine E-Mail-Adresse und Nachricht und nutzen sie, um dir zu antworten.',
          'Anrufe und Besuche: Wenn du anrufst oder in den Salon kommst, nutzen wir deine Angaben, um dich zu bedienen.',
          'Konten des Personals: E-Mail-Adresse und Anmeldesitzung der Mitarbeiter des Salons (Kunden haben keine Konten).',
          'Cookie-Auswahl: deine Einstellungen, der Zeitpunkt der Auswahl und die Version des Hinweises.',
        ],
      },
      {
        h: '4. Rechtsgrundlagen',
        list: [
          'Buchungen und Termine: von dir angefragte Schritte vor und zur Erbringung der Leistung.',
          'Sicherheitslimits und Server-Logs: unser berechtigtes Interesse an einer funktionierenden und sicheren Website.',
          'Bewertungen: deine Entscheidung, eine Bewertung abzugeben. Du kannst jederzeit verlangen, dass wir sie löschen.',
          'Optionale Cookies: ausschließlich deine Einwilligung, die du jederzeit widerrufen kannst.',
          'Antworten auf Nachrichten: deine Anfrage und unser berechtigtes Interesse, sie zu beantworten.',
        ],
      },
      {
        h: '5. Dienstleister und andere Beteiligte',
        list: [
          'Hosting: Netlify, Inc. (USA) betreibt die Website. Beim Aufruf verarbeitet Netlify technisch deine IP-Adresse, Browserangaben, die aufgerufene Seite und die Uhrzeit (Server-Logs), um die Website auszuliefern und zu schützen. Dabei kann eine Verarbeitung in den USA stattfinden.',
          'Bilder: Einige Fotos der Website werden von Unsplash (images.unsplash.com) geladen. Dein Browser verbindet sich mit den Servern von Unsplash, die deine IP-Adresse und Browserangaben erhalten.',
          'E-Mail: Resend (USA) kann für den Salon Buchungsbestätigungen versenden. Die Online-Buchung fragt keine E-Mail-Adresse mehr ab; dies betrifft nur ältere Buchungen, die eine enthalten.',
          'Externe Links: Apple Maps, Instagram und TikTok werden erst kontaktiert, wenn du einen Link dorthin öffnest. Dann gelten deren eigene Datenschutzerklärungen.',
          'Auf dieser Website gibt es keine Statistik-, Werbe- oder Marketingdienste. Wir verkaufen keine personenbezogenen Daten und nutzen keine automatisierten Entscheidungen oder Profiling.',
        ],
      },
      {
        h: '6. Speicherdauer',
        list: [
          'In deinem Browser gespeicherte Daten: bis du sie löschst (z. B. „Websitedaten löschen“ in den Browsereinstellungen) oder die Demo-Daten zurückgesetzt werden.',
          'Suchzeitpunkte für „Meine Termine“: 10 Minuten.',
          'Anmeldung des Personals: bis zur Abmeldung oder zum Ende der Browsersitzung; 30 Tage mit „Angemeldet bleiben“.',
          'Cookie-Auswahl: 12 Monate, danach wirst du erneut gefragt.',
          'Server-Logs: nach den Aufbewahrungsregeln von Netlify.',
          'E-Mails und Nachrichten: so lange, wie es für dein Anliegen nötig ist.',
        ],
      },
      {
        h: '7. Deine Rechte',
        p: [
          'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Widerspruch, Datenübertragbarkeit und auf jederzeitigen Widerruf einer Einwilligung („Cookie-Einstellungen“ unten auf jeder Seite). Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren — in Nordmazedonien bei der Agentur für den Schutz personenbezogener Daten.',
          'Kontaktiere uns telefonisch ({phone}), per E-Mail ({email}) oder im Salon. Daten aus der Demo-Buchung befinden sich nur in deinem Browser: Du kannst sie selbst löschen, indem du die Daten dieser Website in deinem Browser löschst.',
        ],
      },
      { h: '8. Sicherheit', p: ['Die Website wird über eine verschlüsselte Verbindung (HTTPS) ausgeliefert. Suchen und Bewertungen sind begrenzt, um Missbrauch zu verhindern. Es gibt keine Online-Zahlung: Du zahlst bar im Salon.'] },
      { h: '9. Änderungen', p: ['Wir aktualisieren diese Erklärung, wenn sich die Website oder die Dienste dahinter ändern. Das Datum oben zeigt die aktuelle Fassung.'] },
    ],
  },
  cookies: {
    title: 'Cookie-Richtlinie',
    intro: 'Cookies sind kleine Dateien, die eine Website in deinem Browser speichert. Ähnliche Technologien wie der lokale Speicher und der Sitzungsspeicher des Browsers funktionieren genauso. Diese Website setzt derzeit keine Cookies im engeren Sinn; sie nutzt den Browser-Speicher wie unten aufgeführt. Im Einwilligungshinweis nennen wir all das „Cookies“.',
    sections: [
      {
        h: 'Kategorien',
        list: [
          'Unbedingt erforderlich — nötig für die Website, die Buchung, „Meine Termine“, den Schutz vor Missbrauch und die Anmeldung des Personals sowie zum Speichern deiner Cookie-Auswahl. Immer aktiv.',
          'Funktional — merkt sich optionale Einstellungen über Besuche hinweg. Derzeit: deine Sprache. Ohne Einwilligung bleibt die Sprache nur, bis du den Browser-Tab schließt.',
          'Statistik — Messung von Besuchen und Nutzung. Derzeit ist kein solcher Dienst eingebunden.',
          'Marketing — Werbe- und Marketing-Tracking. Derzeit ist kein solcher Dienst eingebunden.',
        ],
      },
      {
        h: 'Wie die Einwilligung durchgesetzt wird',
        p: [
          'Optionale Dienste können nur über die Einwilligungsprüfung der Website gestartet werden. Nichts Optionales läuft, bevor du es erlaubst, und „Optionale Cookies ablehnen“ lässt alles Optionale ausgeschaltet. Wird künftig ein Statistik- oder Marketingdienst hinzugefügt, lädt er erst, nachdem du diese Kategorie erlaubt hast.',
          'Änderst du deine Auswahl, gilt sie sofort. Widerrufst du eine Kategorie, deren Dienst bereits gelaufen ist, wird die Seite neu geladen, damit er nicht mehr aktiv ist.',
        ],
      },
      { h: 'Andere Beteiligte', p: ['Diese Website setzt keine Cookies von Drittanbietern. Der Hosting-Anbieter Netlify und der Bilderdienst Unsplash erhalten technische Daten (z. B. deine IP-Adresse), wenn dein Browser die Seite und ihre Bilder lädt — siehe Datenschutzerklärung.'] },
      { h: 'Auswahl ändern oder widerrufen', p: ['Öffne „Cookie-Einstellungen“ unten auf jeder Seite. Du kannst auch alle Daten dieser Website in deinen Browsereinstellungen löschen; dann wirst du erneut gefragt. Deine Auswahl gilt 12 Monate und wird früher erneut abgefragt, wenn sich dieser Hinweis ändert (neue Version).'] },
    ],
  },
  terms: {
    title: 'Allgemeine Geschäftsbedingungen',
    intro: 'Diese Bedingungen gelten für die Nutzung der Website von Yusuf Barber und für Online-Buchungen bei Yusuf Barber, {address}.',
    sections: [
      {
        h: '1. Online-Buchung',
        p: [
          'Die Online-Buchung ist kostenlos und braucht kein Konto. Du gibst Vorname, Nachname und Telefonnummer an, wählst Leistungen, Barbier, Datum und Uhrzeit und bestätigst. Bitte gib korrekte Daten an, damit wir dich erreichen können.',
          'Aktueller Stand: Die Online-Buchung läuft im Demo-Modus. Deine Buchung wird nur in deinem Browser gespeichert, und der Salon wird nicht benachrichtigt. Für eine echte Buchung ruf {phone} an.',
        ],
      },
      { h: '2. Preise und Zahlung', p: ['Die Preise gelten in Mazedonischen Denar (MKD), wie sie bei der Buchung auf der Website angezeigt werden. Du zahlst nach dem Termin bar im Salon. Es gibt keine Online-Zahlung.'] },
      { h: '3. Stornieren und Ändern', p: ['Du kannst unter „Meine Termine“ mit Vorname, Nachname und Telefonnummer stornieren, solange die Stornoregel des Salons es erlaubt; die Website zeigt, ob eine Online-Stornierung noch möglich ist. Um einen Termin zu ändern, ruf bitte den Salon an. Ein Termin, der weder wahrgenommen noch storniert wird, kann als versäumt vermerkt werden.'] },
      { h: '4. Verspätung', p: ['Bitte ruf uns an, wenn du dich verspätest. Bis zehn Minuten schaffen wir meist noch die volle Leistung; danach müssen wir den Termin eventuell kürzen oder verschieben.'] },
      { h: '5. Bewertungen', p: ['Bewertungen müssen deine eigene Erfahrung beschreiben. Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Beleidigungen. Der Salon prüft Bewertungen vor der Veröffentlichung und kann Bewertungen, die gegen diese Regeln verstoßen, ablehnen oder entfernen. Der Name wird so angezeigt, wie du ihn eingibst.'] },
      { h: '6. Verfügbarkeit der Website', p: ['Wir bemühen uns, die Website verfügbar und korrekt zu halten, können aber keinen unterbrechungsfreien Betrieb garantieren. Termine können sich aus wichtigen Gründen (z. B. Krankheit) ändern; dann melden wir uns telefonisch bei dir.'] },
      { h: '7. Deine gesetzlichen Rechte', p: ['Diese Bedingungen schränken deine gesetzlichen Rechte als Verbraucher nicht ein.'] },
      { h: '8. Änderungen und Kontakt', p: ['Die aktuelle Fassung steht immer auf dieser Seite. Fragen: {phone} · {email}.'] },
    ],
  },
  table: {
    caption: 'Was die Website in deinem Browser speichert',
    cols: { name: 'Name', category: 'Kategorie', purpose: 'Zweck', duration: 'Dauer', type: 'Art' },
    categoryNames: { necessary: 'Unbedingt erforderlich', necessaryStaff: 'Unbedingt erforderlich (nur Personal)', functional: 'Funktional' },
    noneOptional: 'Statistik und Marketing: Es wird nichts gespeichert — solche Dienste sind nicht eingebunden.',
    rows: {
      'yb.consent': { purpose: 'Deine Cookie-Auswahl: die Schalter, der Zeitpunkt und die Version', duration: '12 Monate' },
      'yb.demo.db': { purpose: 'Buchungen, Bewertungen und Salondaten der Online-Demo, in diesem Browser', duration: 'bis du sie löschst' },
      'yb.lookups': { purpose: 'Zeitpunkte der Suchen in „Meine Termine“ (Limit gegen Missbrauch)', duration: '10 Minuten' },
      'yb.device': { purpose: 'Zufällige Kennung gegen Spam und doppelte Bewertungen', duration: 'bis du sie löschst' },
      'yb.locale': { purpose: 'Die gewählte Sprache', duration: 'mit Einwilligung: bis du sie löschst; ohne: bis der Tab geschlossen wird' },
      'yb.demo.session': { purpose: 'Anmeldesitzung des Personals', duration: 'Browsersitzung, oder 30 Tage mit „Angemeldet bleiben“' },
      'yb.demo.signout': { purpose: 'Beendet die Sitzung in anderen Tabs nach der Abmeldung', duration: 'bis zur nächsten Anmeldung' },
      'yb.admin.locale.*': { purpose: 'Sprache des Dashboards je Mitarbeiterkonto', duration: 'bis du sie löschst' },
    },
  },
}
export default de
