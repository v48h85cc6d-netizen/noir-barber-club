import type { LegalTexts } from './types'

const sq: LegalTexts = {
  privacy: {
    title: 'Politika e privatësisë',
    intro: 'Kjo politikë shpjegon cilat të dhëna personale përpunon faqja e internetit e Yusuf Barber, pse, për sa kohë, kush tjetër përfshihet dhe çfarë të drejtash ke. Ajo e përshkruan faqen ashtu siç funksionon sot.',
    sections: [
      { h: '1. Kush është përgjegjës', p: ['Yusuf Barber, {address}.', 'Telefoni: {phone} · Email: {email}. Mund të na pyesësh edhe personalisht në lokal.'] },
      {
        h: '2. Gjendja aktuale teknike',
        p: [
          'Rezervimi online, “Terminet e mia” dhe vlerësimet aktualisht funksionojnë në modalitet demo. Ajo që shkruan atje ruhet vetëm në hapësirën e shfletuesit tënd në pajisjen tënde. Nuk dërgohet te lokali ose te një server dhe lokali nuk e merr. Për rezervim të vërtetë, telefono {phone}.',
          'Para se rezervimi online të lidhet me një server, kjo politikë do të përditësohet.',
        ],
      },
      {
        h: '3. Çfarë të dhënash përpunojmë dhe pse',
        list: [
          'Rezervimi: emri, mbiemri, numri i telefonit, shërbimet e zgjedhura, berberi, data dhe ora, si dhe një shënim opsional për berberin — për të caktuar dhe menaxhuar terminin tënd. Nuk nevojitet as email, as llogari.',
          '“Terminet e mia”: emri, mbiemri dhe numri i telefonit që shkruan krahasohen me rezervimet e ruajtura në shfletuesin tënd. Kohët e kërkimeve ruhen 10 minuta për të kufizuar numrin e kërkimeve (mbrojtje nga abuzimi).',
          'Vlerësimet: emri, yjet, komenti opsional, gjuha dhe data, si dhe një identifikues i rastësishëm i pajisjes që krijohet në shfletuesin tënd për të parandaluar spam-in dhe vlerësimet e dyfishta. Vlerësimi publikohet vetëm pasi lokali e kontrollon, me emrin, yjet, komentin dhe datën.',
          'Formulari i kontaktit: formulari vetë nuk dërgon asgjë. Ai hap aplikacionin tënd të emailit me një mesazh për {email}. Nëse e dërgon atë email, marrim adresën tënde të emailit dhe mesazhin dhe i përdorim për të të përgjigjur.',
          'Telefonatat dhe vizitat: nëse telefonon ose vjen në lokal, përdorim atë që na thua për të të shërbyer.',
          'Llogaritë e stafit: adresa e emailit dhe sesioni i hyrjes së stafit të lokalit (klientët nuk kanë llogari).',
          'Zgjedhja për cookies: cilësimet e tua, koha e zgjedhjes dhe versioni i njoftimit.',
        ],
      },
      {
        h: '4. Bazat ligjore',
        list: [
          'Rezervimet dhe terminet: hapat që kërkon ti para dhe për kryerjen e shërbimit.',
          'Kufijtë e sigurisë dhe regjistrat e serverit: interesi ynë i ligjshëm për një faqe që funksionon dhe është e sigurt.',
          'Vlerësimet: vendimi yt për të dërguar një vlerësim. Mund të kërkosh kurdo që ta fshijmë.',
          'Cookies opsionale: vetëm pëlqimi yt, të cilin mund ta tërheqësh kurdo.',
          'Përgjigjet ndaj mesazheve: kërkesa jote dhe interesi ynë i ligjshëm për t’u përgjigjur.',
        ],
      },
      {
        h: '5. Ofruesit e shërbimeve dhe palë të tjera',
        list: [
          'Hostimi: Netlify, Inc. (SHBA) e hoston faqen. Kur e hap, Netlify përpunon teknikisht adresën tënde IP, të dhënat e shfletuesit, faqen e kërkuar dhe kohën (regjistrat e serverit) për ta shërbyer dhe mbrojtur faqen. Kjo mund të përfshijë përpunim në Shtetet e Bashkuara.',
          'Fotot: disa foto të faqes ngarkohen nga Unsplash (images.unsplash.com). Shfletuesi yt lidhet me serverët e Unsplash, të cilët marrin adresën tënde IP dhe të dhënat e shfletuesit.',
          'Emaili: Resend (SHBA) mund të dërgojë email konfirmimi rezervimi për lokalin. Rezervimi online nuk kërkon më email, prandaj kjo përdoret vetëm për rezervime më të vjetra që kanë një të tillë.',
          'Lidhjet e jashtme: Apple Maps, Instagram dhe TikTok kontaktohen vetëm kur hap një lidhje drejt tyre. Atëherë vlejnë politikat e tyre të privatësisë.',
          'Në këtë faqe nuk ka shërbime analitike, reklamuese ose marketingu. Nuk shesim të dhëna personale dhe nuk përdorim vendime të automatizuara apo profilizim.',
        ],
      },
      {
        h: '6. Sa kohë ruhen të dhënat',
        list: [
          'Të dhënat e ruajtura në shfletuesin tënd: derisa t’i fshish (p.sh. “fshi të dhënat e faqes” në cilësimet e shfletuesit) ose derisa të rivendosen të dhënat demo.',
          'Kohët e kërkimeve në “Terminet e mia”: 10 minuta.',
          'Hyrja e stafit: deri në dalje ose në fund të sesionit të shfletuesit; 30 ditë me “Më mbaj mend”.',
          'Zgjedhja për cookies: 12 muaj, pastaj pyetesh përsëri.',
          'Regjistrat e serverit: sipas rregullave të ruajtjes së Netlify.',
          'Emailet dhe mesazhet: sa kohë nevojitet për kërkesën tënde.',
        ],
      },
      {
        h: '7. Të drejtat e tua',
        p: [
          'Ke të drejtë të kesh qasje në të dhënat e tua, t’i korrigjosh ose t’i fshish, të kufizosh ose kundërshtosh përpunimin, të drejtën e transferueshmërisë së të dhënave dhe të tërheqësh kurdo një pëlqim (“Cilësimet e cookies” në fund të çdo faqeje). Mund të ankohesh edhe te një autoritet mbikëqyrës për mbrojtjen e të dhënave — në Maqedoninë e Veriut, Agjencia për Mbrojtjen e të Dhënave Personale.',
          'Na kontakto në telefon ({phone}), me email ({email}) ose në lokal. Të dhënat e rezervimit demo janë vetëm në shfletuesin tënd: mund t’i fshish vetë duke fshirë të dhënat e kësaj faqeje në shfletues.',
        ],
      },
      { h: '8. Siguria', p: ['Faqja shërbehet përmes një lidhjeje të enkriptuar (HTTPS). Kërkimet dhe vlerësimet janë të kufizuara për të parandaluar abuzimin. Nuk ka pagesë online: paguan me para në dorë në lokal.'] },
      { h: '9. Ndryshimet', p: ['E përditësojmë këtë politikë kur ndryshojnë faqja ose shërbimet pas saj. Data lart tregon versionin aktual.'] },
    ],
  },
  cookies: {
    title: 'Politika e cookies',
    intro: 'Cookies janë skedarë të vegjël që një faqe ruan në shfletuesin tënd. Teknologji të ngjashme si hapësira lokale dhe hapësira e sesionit të shfletuesit funksionojnë në të njëjtën mënyrë. Kjo faqe aktualisht nuk vendos cookies në kuptimin e ngushtë; ajo përdor hapësirën e shfletuesit siç tregohet më poshtë. Në njoftimin e pëlqimit të gjitha këto i quajmë “cookies”.',
    sections: [
      {
        h: 'Kategoritë',
        list: [
          'Rreptësisht të domosdoshme — të nevojshme për faqen, rezervimin, “Terminet e mia”, mbrojtjen nga abuzimi dhe hyrjen e stafit, si dhe për ruajtjen e zgjedhjes sate për cookies. Gjithmonë aktive.',
          'Funksionale — mban mend preferencat opsionale nga një vizitë në tjetrën. Sot: gjuhën tënde. Pa pëlqim, gjuha ruhet vetëm derisa të mbyllësh skedën e shfletuesit.',
          'Analitike — matja e vizitave dhe përdorimit. Aktualisht nuk është instaluar asnjë shërbim i tillë.',
          'Marketing — gjurmim për reklama dhe marketing. Aktualisht nuk është instaluar asnjë shërbim i tillë.',
        ],
      },
      {
        h: 'Si zbatohet pëlqimi',
        p: [
          'Shërbimet opsionale mund të nisen vetëm përmes kontrollit të pëlqimit të faqes. Asgjë opsionale nuk funksionon para se ta lejosh, dhe “Refuzo cookies opsionale” i mban të gjitha opsionalet të fikura. Nëse në të ardhmen shtohet një shërbim analitik ose marketingu, ai ngarkohet vetëm pasi ta lejosh atë kategori.',
          'Kur ndryshon zgjedhjen, ajo vlen menjëherë. Nëse tërheq një kategori, shërbimi i së cilës ka funksionuar tashmë, faqja ringarkohet që ai të mos jetë më aktiv.',
        ],
      },
      { h: 'Palë të tjera', p: ['Kjo faqe nuk vendos cookies të palëve të treta. Ofruesi i hostimit Netlify dhe shërbimi i fotove Unsplash marrin të dhëna teknike (si adresa jote IP) kur shfletuesi yt ngarkon faqen dhe fotot e saj — shih Politikën e privatësisë.'] },
      { h: 'Ndryshimi ose tërheqja e zgjedhjes', p: ['Hap “Cilësimet e cookies” në fund të çdo faqeje. Mund të fshish edhe të gjitha të dhënat e kësaj faqeje në cilësimet e shfletuesit; atëherë do të pyetesh përsëri. Zgjedhja jote vlen 12 muaj dhe kërkohet përsëri më herët nëse ky njoftim ndryshon (version i ri).'] },
    ],
  },
  terms: {
    title: 'Kushtet e përdorimit',
    intro: 'Këto kushte vlejnë për përdorimin e faqes së Yusuf Barber dhe për rezervimet online te Yusuf Barber, {address}.',
    sections: [
      {
        h: '1. Rezervimi online',
        p: [
          'Rezervimi online është falas dhe nuk kërkon llogari. Jep emrin, mbiemrin dhe numrin e telefonit, zgjedh shërbimet, berberin, datën dhe orën, dhe konfirmon. Të lutem jep të dhëna të sakta që të mund të të kontaktojmë.',
          'Gjendja aktuale: rezervimi online funksionon në modalitet demo. Rezervimi yt ruhet vetëm në shfletuesin tënd dhe lokali nuk njoftohet. Për rezervim të vërtetë, telefono {phone}.',
        ],
      },
      { h: '2. Çmimet dhe pagesa', p: ['Çmimet janë në denarë maqedonas (MKD), siç shfaqen në faqe kur rezervon. Paguan me para në dorë në lokal pas terminit. Nuk ka pagesë online.'] },
      { h: '3. Anulimi dhe ndryshimi', p: ['Mund të anulosh te “Terminet e mia” me emrin, mbiemrin dhe numrin e telefonit, për sa kohë e lejon rregulli i anulimit të lokalit; faqja tregon nëse anulimi online është ende i mundur. Për të ndryshuar terminin, telefono lokalin. Një termin që as nuk ndiqet, as nuk anulohet, mund të shënohet si i humbur.'] },
      { h: '4. Vonesa', p: ['Të lutem na telefono nëse vonohesh. Deri në dhjetë minuta zakonisht e kryejmë ende shërbimin e plotë; pas kësaj mund të na duhet ta shkurtojmë ose ta zhvendosim terminin.'] },
      { h: '5. Vlerësimet', p: ['Vlerësimet duhet të përshkruajnë përvojën tënde. Të lutem mos shto numra telefoni, adresa emaili, lidhje ose fyerje. Lokali i kontrollon vlerësimet para publikimit dhe mund të refuzojë ose heqë vlerësime që shkelin këto rregulla. Emri shfaqet ashtu siç e shkruan.'] },
      { h: '6. Disponueshmëria e faqes', p: ['Përpiqemi ta mbajmë faqen të disponueshme dhe të saktë, por nuk mund të garantojmë që funksionon pa ndërprerje. Oraret mund të ndryshojnë për arsye të rëndësishme (p.sh. sëmundje); në atë rast do të të kontaktojmë në telefon.'] },
      { h: '7. Të drejtat e tua ligjore', p: ['Asgjë në këto kushte nuk i kufizon të drejtat e tua ligjore si konsumator.'] },
      { h: '8. Ndryshimet dhe kontakti', p: ['Versioni aktual është gjithmonë në këtë faqe. Pyetje: {phone} · {email}.'] },
    ],
  },
  table: {
    caption: 'Çfarë ruan faqja në shfletuesin tënd',
    cols: { name: 'Emri', category: 'Kategoria', purpose: 'Qëllimi', duration: 'Kohëzgjatja', type: 'Lloji' },
    categoryNames: { necessary: 'Rreptësisht e domosdoshme', necessaryStaff: 'Rreptësisht e domosdoshme (vetëm stafi)', functional: 'Funksionale' },
    noneOptional: 'Analitike dhe marketing: nuk ruhet asgjë — nuk ka shërbime të tilla.',
    rows: {
      'yb.consent': { purpose: 'Zgjedhja jote për cookies: çelësat, koha dhe versioni', duration: '12 muaj' },
      'yb.demo.db': { purpose: 'Rezervimet, vlerësimet dhe të dhënat e lokalit në demon online, në këtë shfletues', duration: 'derisa ta fshish' },
      'yb.lookups': { purpose: 'Kohët e kërkimeve në “Terminet e mia” (kufi kundër abuzimit)', duration: '10 minuta' },
      'yb.device': { purpose: 'Identifikues i rastësishëm kundër spam-it dhe vlerësimeve të dyfishta', duration: 'derisa ta fshish' },
      'yb.locale': { purpose: 'Gjuha që ke zgjedhur', duration: 'me pëlqim: derisa ta fshish; pa pëlqim: derisa të mbyllet skeda' },
      'yb.demo.session': { purpose: 'Sesioni i hyrjes së stafit', duration: 'sesioni i shfletuesit, ose 30 ditë me “Më mbaj mend”' },
      'yb.demo.signout': { purpose: 'Mbyll sesionin në skedat e tjera pas daljes', duration: 'deri në hyrjen e radhës' },
      'yb.admin.locale.*': { purpose: 'Gjuha e panelit për çdo llogari stafi', duration: 'derisa ta fshish' },
    },
  },
}
export default sq
