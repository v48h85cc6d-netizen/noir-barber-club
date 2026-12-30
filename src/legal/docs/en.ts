import type { LegalTexts } from './types'

const en: LegalTexts = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'This policy explains which personal data the Yusuf Barber website processes, why, for how long, who else is involved and what rights you have. It describes the website as it works today.',
    sections: [
      { h: '1. Who is responsible', p: ['Yusuf Barber, {address}.', 'Phone: {phone} · Email: {email}. You can also ask us in person at the shop.'] },
      {
        h: '2. Current technical status',
        p: [
          'Online booking, “My appointments” and reviews currently run in demonstration mode. What you enter there is stored only in the storage of your own browser on your device. It is not sent to the shop or to a server, and the shop does not receive it. To book for real, please call {phone}.',
          'Before online booking is connected to a server, this policy will be updated.',
        ],
      },
      {
        h: '3. What data we process and why',
        list: [
          'Booking: first name, last name, phone number, the chosen services, barber, date and time, and an optional note for the barber — to make and manage your appointment. No email address and no account are needed.',
          '“My appointments”: the first name, last name and phone number you enter are compared with the bookings stored in your browser. The times of your searches are kept for 10 minutes to limit the number of searches (protection against misuse).',
          'Reviews: name, star rating, optional comment, language and date, plus a random device identifier created in your browser to prevent spam and duplicate reviews. A review is published only after the shop has checked it, showing the name, rating, comment and date.',
          'Contact form: the form itself sends nothing. It opens your own email app with a message to {email}. If you send that email, we receive your email address and message and use them to answer you.',
          'Phone calls and visits: if you call or come to the shop, we use what you tell us to serve you.',
          'Staff accounts: the email address and sign-in session of the shop’s staff (customers have no accounts).',
          'Cookie choice: your consent settings, the time of the choice and the version of the notice.',
        ],
      },
      {
        h: '4. Legal grounds',
        list: [
          'Bookings and appointments: steps you request before and for carrying out the service.',
          'Security limits and the hosting logs: our legitimate interest in a working and secure website.',
          'Reviews: your decision to submit a review. You can ask us at any time to delete it.',
          'Optional cookies: only your consent, which you can withdraw at any time.',
          'Answers to your messages: your request and our legitimate interest in replying.',
        ],
      },
      {
        h: '5. Service providers and other parties',
        list: [
          'Hosting: Netlify, Inc. (USA) hosts the website. When you open it, Netlify technically processes your IP address, browser information, the requested page and the time (server logs) in order to deliver and protect the website. This can involve processing in the United States.',
          'Images: some photos on the website are loaded from Unsplash (images.unsplash.com). Your browser connects to Unsplash’s servers, which receive your IP address and browser information.',
          'Email: Resend (USA) can send booking confirmation emails for the shop. Online booking no longer asks for an email address, so this is used only for older bookings that contain one.',
          'External links: Apple Maps, Instagram and TikTok are contacted only when you open a link to them. Their own privacy policies then apply.',
          'There are no analytics, advertising or marketing services on this website. We do not sell personal data and do not use automated decisions or profiling.',
        ],
      },
      {
        h: '6. How long data is kept',
        list: [
          'Data stored in your browser: until you delete it (for example “clear site data” in your browser settings) or the demo data is reset.',
          'Search times for “My appointments”: 10 minutes.',
          'Staff sign-in: until sign-out or the end of the browser session; 30 days with “Remember me”.',
          'Cookie choice: 12 months, then you are asked again.',
          'Server logs: according to Netlify’s retention rules.',
          'Emails and messages: as long as needed to deal with your request.',
        ],
      },
      {
        h: '7. Your rights',
        p: [
          'You have the right to access your data, to have it corrected or deleted, to restrict or object to its processing, to data portability, and to withdraw a consent at any time (“Cookie settings” at the bottom of every page). You can also complain to a data protection supervisory authority — in North Macedonia, the Agency for Personal Data Protection.',
          'Contact us by phone ({phone}), by email ({email}) or in the shop. Data from the demo booking is only in your browser: you can delete it yourself by clearing this website’s data in your browser.',
        ],
      },
      { h: '8. Security', p: ['The website is served over an encrypted connection (HTTPS). Searches and reviews are limited to prevent misuse. There is no online payment: you pay in cash at the shop.'] },
      { h: '9. Changes', p: ['We update this policy when the website or the services behind it change. The date at the top shows the current version.'] },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    intro: 'Cookies are small files that a website stores in your browser. Similar technologies such as the browser’s local storage and session storage work in the same way. This website currently sets no cookies in the narrow sense; it uses browser storage as listed below. In the consent notice we call all of these “cookies”.',
    sections: [
      {
        h: 'Categories',
        list: [
          'Strictly necessary — required for the website, booking, “My appointments”, protection against misuse and staff sign-in, and for storing your cookie choice. Always active.',
          'Functional — remembers optional preferences across visits. Today: your language. Without consent the language is kept only until you close the browser tab.',
          'Analytics — measuring visits and use. No such service is installed at the moment.',
          'Marketing — advertising and marketing tracking. No such service is installed at the moment.',
        ],
      },
      {
        h: 'How consent is enforced',
        p: [
          'Optional services can only be started through the website’s consent check. Nothing optional runs before you allow it, and “Reject optional cookies” keeps everything optional switched off. If an analytics or marketing service is added in the future, it will only load after you allow that category.',
          'When you change your choice, it applies at once. If you withdraw a category whose service has already run, the page reloads so that it is no longer active.',
        ],
      },
      {
        h: 'Other parties',
        p: [
          'This website does not place third-party cookies. The hosting provider Netlify and the image service Unsplash receive technical data (such as your IP address) when your browser loads the page and its images — see the Privacy Policy.',
        ],
      },
      {
        h: 'Changing or withdrawing your choice',
        p: [
          'Open “Cookie settings” at the bottom of any page. You can also delete all data of this website in your browser settings; you will then be asked again. Your choice is valid for 12 months and is asked again earlier if this notice changes (new version).',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    intro: 'These terms apply to the use of the Yusuf Barber website and to online bookings with Yusuf Barber, {address}.',
    sections: [
      {
        h: '1. Online booking',
        p: [
          'Booking online is free and needs no account. You give your first name, last name and phone number, choose services, barber, date and time, and confirm. Please give correct details so that we can reach you.',
          'Current status: online booking runs in demonstration mode. Your booking is saved only in your browser and the shop is not notified. To book for real, call {phone}.',
        ],
      },
      { h: '2. Prices and payment', p: ['Prices are in Macedonian denars (MKD) as shown on the website when you book. You pay in cash at the shop after your appointment. There is no online payment.'] },
      {
        h: '3. Cancelling and changing',
        p: [
          'You can cancel under “My appointments” with your first name, last name and phone number while the shop’s cancellation rule allows it; the website shows whether online cancellation is still possible. To change an appointment, please call the shop. An appointment that is neither attended nor cancelled may be recorded as missed.',
        ],
      },
      { h: '4. Arriving late', p: ['Please call us if you are running late. Up to ten minutes we can usually still do the full service; after that we may have to shorten or move the appointment.'] },
      {
        h: '5. Reviews',
        p: [
          'Reviews must describe your own experience. Please do not include phone numbers, email addresses, links or insults. The shop checks reviews before publishing and may decline or remove reviews that break these rules. The name is shown as you enter it.',
        ],
      },
      { h: '6. Availability of the website', p: ['We try to keep the website available and correct, but cannot guarantee that it works without interruption. Times may change for important reasons (for example illness); in that case we will contact you by phone.'] },
      { h: '7. Your statutory rights', p: ['Nothing in these terms limits your statutory rights as a consumer.'] },
      { h: '8. Changes and contact', p: ['The current version is always on this page. Questions: {phone} · {email}.'] },
    ],
  },
  table: {
    caption: 'What the website stores in your browser',
    cols: { name: 'Name', category: 'Category', purpose: 'Purpose', duration: 'Duration', type: 'Type' },
    categoryNames: { necessary: 'Strictly necessary', necessaryStaff: 'Strictly necessary (staff only)', functional: 'Functional' },
    noneOptional: 'Analytics and marketing: nothing is stored — no such services are installed.',
    rows: {
      'yb.consent': { purpose: 'Your cookie choice: the switches, the time and the version', duration: '12 months' },
      'yb.demo.db': { purpose: 'Bookings, reviews and shop data of the online demo, in this browser', duration: 'until you delete it' },
      'yb.lookups': { purpose: 'Times of “My appointments” searches (limit against misuse)', duration: '10 minutes' },
      'yb.device': { purpose: 'Random identifier against spam and duplicate reviews', duration: 'until you delete it' },
      'yb.locale': { purpose: 'The language you chose', duration: 'with consent: until you delete it; without: until the tab is closed' },
      'yb.demo.session': { purpose: 'Staff sign-in session', duration: 'browser session, or 30 days with “Remember me”' },
      'yb.demo.signout': { purpose: 'Ends the session in other tabs after signing out', duration: 'until the next sign-in' },
      'yb.admin.locale.*': { purpose: 'Dashboard language of each staff account', duration: 'until you delete it' },
    },
  },
}
export default en
