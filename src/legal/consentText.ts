import type { Locale } from '../i18n'

/** Cookie popup, settings and footer links — all five languages. */
export interface ConsentText {
  title: string
  body: string
  acceptAll: string
  reject: string
  customize: string
  settingsTitle: string
  settingsIntro: string
  save: string
  alwaysOn: string
  on: string
  off: string
  close: string
  cats: Record<'necessary' | 'functional' | 'analytics' | 'marketing', { name: string; desc: string }>
  /** shown under analytics / marketing: today no such service is installed */
  noneInstalled: string
  saved: string
  lastChoice: (date: string) => string
  links: { privacy: string; cookies: string; terms: string; settings: string }
  legalNav: string
  backHome: string
  updated: (date: string) => string
}

const en: ConsentText = {
  title: 'Cookies & privacy',
  body: 'We use cookies and similar technologies (browser storage). Necessary ones keep the website, booking and sign-in working. Optional ones are only used if you allow them.',
  acceptAll: 'Accept all',
  reject: 'Reject optional cookies',
  customize: 'Customize preferences',
  settingsTitle: 'Privacy preferences',
  settingsIntro: 'Choose which optional categories you allow. You can change this at any time via “Cookie settings” at the bottom of the page.',
  save: 'Save my preferences',
  alwaysOn: 'Always active',
  on: 'On',
  off: 'Off',
  close: 'Close',
  cats: {
    necessary: { name: 'Strictly necessary', desc: 'Required for the website to work: your cookie choice, booking and “My appointments”, protection against abuse (search and review limits) and staff sign-in. These cannot be switched off.' },
    functional: { name: 'Functional', desc: 'Remembers optional preferences across visits — today: the language you chose. Without it, the language is kept only until you close the browser tab.' },
    analytics: { name: 'Analytics', desc: 'Measuring visits and how the website is used, to improve it.' },
    marketing: { name: 'Marketing', desc: 'Advertising and marketing tracking, e.g. to measure ad campaigns.' },
  },
  noneInstalled: 'No such service is installed on this website at the moment. If one is added, it will only run with your consent.',
  saved: 'Your preferences have been saved.',
  lastChoice: (d) => `Your current choice is from ${d}.`,
  links: { privacy: 'Privacy Policy', cookies: 'Cookie Policy', terms: 'Terms and Conditions', settings: 'Cookie settings' },
  legalNav: 'Legal',
  backHome: 'Back to the website',
  updated: (d) => `Last updated: ${d}`,
}

const de: ConsentText = {
  title: 'Cookies & Datenschutz',
  body: 'Wir verwenden Cookies und ähnliche Technologien (Browser-Speicher). Notwendige sorgen dafür, dass Website, Buchung und Anmeldung funktionieren. Optionale werden nur genutzt, wenn du zustimmst.',
  acceptAll: 'Alle akzeptieren',
  reject: 'Optionale Cookies ablehnen',
  customize: 'Einstellungen anpassen',
  settingsTitle: 'Datenschutz-Einstellungen',
  settingsIntro: 'Wähle, welche optionalen Kategorien du erlaubst. Du kannst das jederzeit über „Cookie-Einstellungen“ unten auf der Seite ändern.',
  save: 'Meine Einstellungen speichern',
  alwaysOn: 'Immer aktiv',
  on: 'An',
  off: 'Aus',
  close: 'Schließen',
  cats: {
    necessary: { name: 'Unbedingt erforderlich', desc: 'Nötig, damit die Website funktioniert: deine Cookie-Auswahl, Buchung und „Meine Termine“, Schutz vor Missbrauch (Such- und Bewertungslimits) und die Anmeldung des Personals. Diese können nicht deaktiviert werden.' },
    functional: { name: 'Funktional', desc: 'Merkt sich optionale Einstellungen über Besuche hinweg — derzeit: die gewählte Sprache. Ohne Zustimmung bleibt die Sprache nur, bis du den Browser-Tab schließt.' },
    analytics: { name: 'Statistik', desc: 'Messung von Besuchen und der Nutzung der Website, um sie zu verbessern.' },
    marketing: { name: 'Marketing', desc: 'Werbe- und Marketing-Tracking, z. B. zur Messung von Werbekampagnen.' },
  },
  noneInstalled: 'Derzeit ist auf dieser Website kein solcher Dienst eingebunden. Falls einer hinzukommt, läuft er nur mit deiner Zustimmung.',
  saved: 'Deine Einstellungen wurden gespeichert.',
  lastChoice: (d) => `Deine aktuelle Auswahl stammt vom ${d}.`,
  links: { privacy: 'Datenschutzerklärung', cookies: 'Cookie-Richtlinie', terms: 'AGB', settings: 'Cookie-Einstellungen' },
  legalNav: 'Rechtliches',
  backHome: 'Zurück zur Website',
  updated: (d) => `Zuletzt aktualisiert: ${d}`,
}

const sq: ConsentText = {
  title: 'Cookies dhe privatësia',
  body: 'Përdorim cookies dhe teknologji të ngjashme (ruajtje në shfletues). Të domosdoshmet mbajnë faqen, rezervimin dhe hyrjen në punë. Ato opsionale përdoren vetëm nëse i lejon.',
  acceptAll: 'Prano të gjitha',
  reject: 'Refuzo cookies opsionale',
  customize: 'Personalizo preferencat',
  settingsTitle: 'Preferencat e privatësisë',
  settingsIntro: 'Zgjidh cilat kategori opsionale i lejon. Mund ta ndryshosh kurdo te “Cilësimet e cookies” në fund të faqes.',
  save: 'Ruaj preferencat e mia',
  alwaysOn: 'Gjithmonë aktive',
  on: 'Po',
  off: 'Jo',
  close: 'Mbyll',
  cats: {
    necessary: { name: 'Rreptësisht të domosdoshme', desc: 'Të nevojshme që faqja të funksionojë: zgjedhja jote për cookies, rezervimi dhe “Terminet e mia”, mbrojtja nga abuzimi (kufijtë e kërkimit dhe vlerësimeve) dhe hyrja e stafit. Nuk mund të çaktivizohen.' },
    functional: { name: 'Funksionale', desc: 'Mban mend preferencat opsionale nga një vizitë në tjetrën — sot: gjuhën që ke zgjedhur. Pa to, gjuha ruhet vetëm derisa të mbyllësh skedën e shfletuesit.' },
    analytics: { name: 'Analitike', desc: 'Matja e vizitave dhe e mënyrës si përdoret faqja, për ta përmirësuar.' },
    marketing: { name: 'Marketing', desc: 'Gjurmim për reklama dhe marketing, p.sh. për të matur fushatat reklamuese.' },
  },
  noneInstalled: 'Aktualisht në këtë faqe nuk është instaluar asnjë shërbim i tillë. Nëse shtohet, do të funksionojë vetëm me pëlqimin tënd.',
  saved: 'Preferencat e tua u ruajtën.',
  lastChoice: (d) => `Zgjedhja jote aktuale është nga ${d}.`,
  links: { privacy: 'Politika e privatësisë', cookies: 'Politika e cookies', terms: 'Kushtet e përdorimit', settings: 'Cilësimet e cookies' },
  legalNav: 'Ligjore',
  backHome: 'Kthehu te faqja',
  updated: (d) => `Përditësuar së fundi: ${d}`,
}

const mk: ConsentText = {
  title: 'Колачиња и приватност',
  body: 'Користиме колачиња и слични технологии (складирање во прелистувачот). Неопходните овозможуваат страницата, закажувањето и најавата да работат. Опционалните се користат само ако ги дозволиш.',
  acceptAll: 'Прифати ги сите',
  reject: 'Одбиј ги опционалните колачиња',
  customize: 'Прилагоди ги поставките',
  settingsTitle: 'Поставки за приватност',
  settingsIntro: 'Избери кои опционални категории ги дозволуваш. Можеш да го промениш тоа во секое време преку „Поставки за колачиња“ на дното на страницата.',
  save: 'Зачувај ги моите поставки',
  alwaysOn: 'Секогаш активни',
  on: 'Вклучено',
  off: 'Исклучено',
  close: 'Затвори',
  cats: {
    necessary: { name: 'Строго неопходни', desc: 'Потребни за работа на страницата: твојот избор за колачиња, закажувањето и „Мои термини“, заштита од злоупотреба (ограничувања за пребарување и рецензии) и најавата на персоналот. Не можат да се исклучат.' },
    functional: { name: 'Функционални', desc: 'Ги паметат опционалните поставки меѓу посетите — моментално: избраниот јазик. Без нив, јазикот се чува само додека не го затвориш табот.' },
    analytics: { name: 'Аналитички', desc: 'Мерење на посетите и начинот на користење на страницата, за да ја подобриме.' },
    marketing: { name: 'Маркетинг', desc: 'Следење за реклами и маркетинг, на пр. за мерење на рекламни кампањи.' },
  },
  noneInstalled: 'Моментално на оваа страница нема инсталирано таква услуга. Ако се додаде, ќе работи само со твоја согласност.',
  saved: 'Твоите поставки се зачувани.',
  lastChoice: (d) => `Твојот тековен избор е од ${d}.`,
  links: { privacy: 'Политика за приватност', cookies: 'Политика за колачиња', terms: 'Услови за користење', settings: 'Поставки за колачиња' },
  legalNav: 'Правни информации',
  backHome: 'Назад кон страницата',
  updated: (d) => `Последно ажурирано: ${d}`,
}

const tr: ConsentText = {
  title: 'Çerezler ve gizlilik',
  body: 'Çerezler ve benzeri teknolojiler (tarayıcı depolaması) kullanıyoruz. Zorunlu olanlar web sitesinin, randevunun ve girişin çalışmasını sağlar. İsteğe bağlı olanlar yalnızca izin verirsen kullanılır.',
  acceptAll: 'Tümünü kabul et',
  reject: 'İsteğe bağlı çerezleri reddet',
  customize: 'Tercihleri özelleştir',
  settingsTitle: 'Gizlilik tercihleri',
  settingsIntro: 'Hangi isteğe bağlı kategorilere izin verdiğini seç. Bunu sayfanın altındaki “Çerez ayarları” bağlantısından istediğin zaman değiştirebilirsin.',
  save: 'Tercihlerimi kaydet',
  alwaysOn: 'Her zaman etkin',
  on: 'Açık',
  off: 'Kapalı',
  close: 'Kapat',
  cats: {
    necessary: { name: 'Kesinlikle gerekli', desc: 'Web sitesinin çalışması için gerekli: çerez tercihin, randevu ve “Randevularım”, kötüye kullanıma karşı koruma (arama ve yorum sınırları) ve personel girişi. Bunlar kapatılamaz.' },
    functional: { name: 'İşlevsel', desc: 'İsteğe bağlı tercihleri ziyaretler arasında hatırlar — şu an: seçtiğin dil. İzin olmadan dil yalnızca tarayıcı sekmesini kapatana kadar saklanır.' },
    analytics: { name: 'Analitik', desc: 'Siteyi geliştirmek için ziyaretlerin ve sitenin nasıl kullanıldığının ölçülmesi.' },
    marketing: { name: 'Pazarlama', desc: 'Reklam ve pazarlama takibi, örn. reklam kampanyalarını ölçmek için.' },
  },
  noneInstalled: 'Şu anda bu web sitesinde böyle bir hizmet kurulu değil. Eklenirse yalnızca senin iznin ile çalışır.',
  saved: 'Tercihlerin kaydedildi.',
  lastChoice: (d) => `Mevcut tercihin ${d} tarihli.`,
  links: { privacy: 'Gizlilik Politikası', cookies: 'Çerez Politikası', terms: 'Kullanım Koşulları', settings: 'Çerez ayarları' },
  legalNav: 'Yasal',
  backHome: 'Web sitesine dön',
  updated: (d) => `Son güncelleme: ${d}`,
}

export const consentText: Record<Locale, ConsentText> = { en, de, sq, mk, tr }
