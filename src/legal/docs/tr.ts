import type { LegalTexts } from './types'

const tr: LegalTexts = {
  privacy: {
    title: 'Gizlilik Politikası',
    intro: 'Bu politika, Yusuf Barber web sitesinin hangi kişisel verileri, neden ve ne kadar süreyle işlediğini, başka kimlerin dahil olduğunu ve hangi haklara sahip olduğunu açıklar. Web sitesini bugün çalıştığı şekliyle anlatır.',
    sections: [
      { h: '1. Sorumlu', p: ['Yusuf Barber, {address}.', 'Telefon: {phone} · E-posta: {email}. Bize dükkanda yüz yüze de sorabilirsin.'] },
      {
        h: '2. Mevcut teknik durum',
        p: [
          'Online randevu, “Randevularım” ve yorumlar şu anda demo modunda çalışır. Oraya girdiğin bilgiler yalnızca kendi cihazındaki tarayıcının depolama alanında saklanır. Dükkâna veya bir sunucuya gönderilmez ve dükkân bunları almaz. Gerçek randevu için lütfen {phone} numarasını ara.',
          'Online randevu bir sunucuya bağlanmadan önce bu politika güncellenecektir.',
        ],
      },
      {
        h: '3. Hangi verileri neden işliyoruz',
        list: [
          'Randevu: ad, soyad, telefon numarası, seçilen hizmetler, berber, tarih ve saat ile berbere isteğe bağlı bir not — randevunu oluşturmak ve yönetmek için. E-posta adresi veya hesap gerekmez.',
          '“Randevularım”: girdiğin ad, soyad ve telefon numarası tarayıcında saklanan randevularla karşılaştırılır. Aramaların zamanları, arama sayısını sınırlamak için 10 dakika saklanır (kötüye kullanıma karşı koruma).',
          'Yorumlar: ad, yıldız puanı, isteğe bağlı yorum, dil ve tarih ile spam ve tekrar eden yorumları önlemek için tarayıcında oluşturulan rastgele bir cihaz kimliği. Yorum yalnızca dükkân kontrol ettikten sonra ad, puan, yorum ve tarih ile yayımlanır.',
          'İletişim formu: formun kendisi hiçbir şey göndermez. Kendi e-posta uygulamanı {email} adresine bir mesajla açar. O e-postayı gönderirsen, e-posta adresini ve mesajını alır ve sana yanıt vermek için kullanırız.',
          'Aramalar ve ziyaretler: bizi ararsan veya dükkâna gelirsen, bize söylediklerini sana hizmet vermek için kullanırız.',
          'Personel hesapları: dükkân personelinin e-posta adresi ve oturum bilgisi (müşterilerin hesabı yoktur).',
          'Çerez tercihi: ayarların, tercihin zamanı ve bildirimin sürümü.',
        ],
      },
      {
        h: '4. Hukuki dayanaklar',
        list: [
          'Randevular: hizmetten önce ve hizmetin yerine getirilmesi için senin talep ettiğin adımlar.',
          'Güvenlik sınırları ve sunucu kayıtları: çalışan ve güvenli bir web sitesine yönelik meşru menfaatimiz.',
          'Yorumlar: yorum gönderme kararın. İstediğin zaman silmemizi isteyebilirsin.',
          'İsteğe bağlı çerezler: yalnızca rızan; bunu istediğin zaman geri alabilirsin.',
          'Mesajlara yanıtlar: talebin ve yanıt vermeye yönelik meşru menfaatimiz.',
        ],
      },
      {
        h: '5. Hizmet sağlayıcılar ve diğer taraflar',
        list: [
          'Barındırma: Web sitesini Netlify, Inc. (ABD) barındırır. Siteyi açtığında Netlify, siteyi sunmak ve korumak için IP adresini, tarayıcı bilgilerini, istenen sayfayı ve zamanı (sunucu kayıtları) teknik olarak işler. Bu, Amerika Birleşik Devletleri’nde işlemeyi içerebilir.',
          'Görseller: Sitedeki bazı fotoğraflar Unsplash’tan (images.unsplash.com) yüklenir. Tarayıcın Unsplash sunucularına bağlanır; bu sunucular IP adresini ve tarayıcı bilgilerini alır.',
          'E-posta: Resend (ABD) dükkân adına randevu onay e-postaları gönderebilir. Online randevu artık e-posta adresi istemediğinden bu yalnızca e-posta içeren eski randevular için kullanılır.',
          'Harici bağlantılar: Apple Maps, Instagram ve TikTok yalnızca onlara giden bir bağlantıyı açtığında devreye girer. O zaman kendi gizlilik politikaları geçerlidir.',
          'Bu web sitesinde analitik, reklam veya pazarlama hizmeti yoktur. Kişisel verileri satmayız; otomatik karar alma veya profilleme kullanmayız.',
        ],
      },
      {
        h: '6. Saklama süreleri',
        list: [
          'Tarayıcında saklanan veriler: sen silene kadar (örn. tarayıcı ayarlarında “site verilerini temizle”) veya demo verileri sıfırlanana kadar.',
          '“Randevularım” arama zamanları: 10 dakika.',
          'Personel girişi: çıkışa veya tarayıcı oturumu bitene kadar; “Beni hatırla” ile 30 gün.',
          'Çerez tercihi: 12 ay, sonra yeniden sorulur.',
          'Sunucu kayıtları: Netlify’ın saklama kurallarına göre.',
          'E-postalar ve mesajlar: talebin için gerektiği sürece.',
        ],
      },
      {
        h: '7. Hakların',
        p: [
          'Verilerine erişme, düzeltilmesini veya silinmesini isteme, işlemenin kısıtlanmasını isteme veya itiraz etme, veri taşınabilirliği ve verdiğin bir rızayı istediğin zaman geri alma hakkın vardır (her sayfanın altındaki “Çerez ayarları”). Ayrıca bir veri koruma denetim makamına şikâyette bulunabilirsin — Kuzey Makedonya’da Kişisel Verilerin Korunması Ajansı’na.',
          'Bize telefonla ({phone}), e-postayla ({email}) veya dükkânda ulaş. Demo randevu verileri yalnızca tarayıcındadır: bu web sitesinin verilerini tarayıcında silerek kendin kaldırabilirsin.',
        ],
      },
      { h: '8. Güvenlik', p: ['Web sitesi şifreli bir bağlantı (HTTPS) üzerinden sunulur. Kötüye kullanımı önlemek için aramalar ve yorumlar sınırlandırılmıştır. Online ödeme yoktur: dükkânda nakit ödersin.'] },
      { h: '9. Değişiklikler', p: ['Web sitesi veya arkasındaki hizmetler değiştiğinde bu politikayı güncelleriz. Üstteki tarih güncel sürümü gösterir.'] },
    ],
  },
  cookies: {
    title: 'Çerez Politikası',
    intro: 'Çerezler, bir web sitesinin tarayıcında sakladığı küçük dosyalardır. Tarayıcının yerel depolaması ve oturum depolaması gibi benzer teknolojiler de aynı şekilde çalışır. Bu web sitesi şu anda dar anlamda çerez kullanmaz; aşağıda listelendiği gibi tarayıcı depolamasını kullanır. Onay bildiriminde bunların hepsine “çerez” diyoruz.',
    sections: [
      {
        h: 'Kategoriler',
        list: [
          'Kesinlikle gerekli — web sitesi, randevu, “Randevularım”, kötüye kullanıma karşı koruma ve personel girişi ile çerez tercihinin saklanması için gereklidir. Her zaman etkindir.',
          'İşlevsel — isteğe bağlı tercihleri ziyaretler arasında hatırlar. Bugün: dilin. Rıza olmadan dil yalnızca tarayıcı sekmesini kapatana kadar saklanır.',
          'Analitik — ziyaretlerin ve kullanımın ölçülmesi. Şu anda böyle bir hizmet kurulu değildir.',
          'Pazarlama — reklam ve pazarlama takibi. Şu anda böyle bir hizmet kurulu değildir.',
        ],
      },
      {
        h: 'Rıza nasıl uygulanır',
        p: [
          'İsteğe bağlı hizmetler yalnızca web sitesinin rıza kontrolü üzerinden başlatılabilir. Sen izin vermeden hiçbir isteğe bağlı şey çalışmaz; “İsteğe bağlı çerezleri reddet” tüm isteğe bağlı öğeleri kapalı tutar. İleride bir analitik veya pazarlama hizmeti eklenirse, yalnızca o kategoriye izin verdikten sonra yüklenir.',
          'Tercihini değiştirdiğinde hemen geçerli olur. Hizmeti zaten çalışmış bir kategoriyi geri alırsan, artık etkin olmaması için sayfa yeniden yüklenir.',
        ],
      },
      { h: 'Diğer taraflar', p: ['Bu web sitesi üçüncü taraf çerezi yerleştirmez. Barındırma sağlayıcısı Netlify ve görsel hizmeti Unsplash, tarayıcın sayfayı ve görsellerini yüklediğinde teknik veriler (IP adresin gibi) alır — Gizlilik Politikası’na bak.'] },
      { h: 'Tercihini değiştirmek veya geri almak', p: ['Herhangi bir sayfanın altındaki “Çerez ayarları”nı aç. Bu web sitesinin tüm verilerini tarayıcı ayarlarından da silebilirsin; o zaman yeniden sorulur. Tercihin 12 ay geçerlidir ve bu bildirim değişirse (yeni sürüm) daha önce yeniden sorulur.'] },
    ],
  },
  terms: {
    title: 'Kullanım Koşulları',
    intro: 'Bu koşullar Yusuf Barber web sitesinin kullanımı ve Yusuf Barber, {address} adresindeki online randevular için geçerlidir.',
    sections: [
      {
        h: '1. Online randevu',
        p: [
          'Online randevu ücretsizdir ve hesap gerektirmez. Adını, soyadını ve telefon numaranı verir, hizmetleri, berberi, tarihi ve saati seçer ve onaylarsın. Sana ulaşabilmemiz için lütfen doğru bilgiler ver.',
          'Mevcut durum: online randevu demo modunda çalışır. Randevun yalnızca tarayıcında saklanır ve dükkâna bildirim gitmez. Gerçek randevu için {phone} numarasını ara.',
        ],
      },
      { h: '2. Fiyatlar ve ödeme', p: ['Fiyatlar, randevu alırken web sitesinde gösterildiği şekilde Makedon dinarı (MKD) cinsindendir. Randevudan sonra dükkânda nakit ödersin. Online ödeme yoktur.'] },
      { h: '3. İptal ve değişiklik', p: ['Dükkânın iptal kuralı izin verdiği sürece “Randevularım” bölümünden adın, soyadın ve telefon numaranla iptal edebilirsin; web sitesi online iptalin hâlâ mümkün olup olmadığını gösterir. Randevuyu değiştirmek için lütfen dükkânı ara. Gelinmeyen ve iptal edilmeyen bir randevu kaçırılmış olarak kaydedilebilir.'] },
      { h: '4. Geç kalma', p: ['Geç kalıyorsan lütfen bizi ara. On dakikaya kadar genellikle hizmetin tamamını yapabiliriz; sonrasında randevuyu kısaltmamız veya ertelememiz gerekebilir.'] },
      { h: '5. Yorumlar', p: ['Yorumlar kendi deneyimini anlatmalıdır. Lütfen telefon numarası, e-posta adresi, bağlantı veya hakaret ekleme. Dükkân yorumları yayımlamadan önce kontrol eder ve bu kurallara uymayan yorumları reddedebilir veya kaldırabilir. Ad, girdiğin şekilde gösterilir.'] },
      { h: '6. Web sitesinin erişilebilirliği', p: ['Web sitesini erişilebilir ve doğru tutmaya çalışıyoruz, ancak kesintisiz çalışacağını garanti edemeyiz. Saatler önemli nedenlerle (örn. hastalık) değişebilir; bu durumda seninle telefonla iletişime geçeriz.'] },
      { h: '7. Yasal hakların', p: ['Bu koşullardaki hiçbir şey tüketici olarak yasal haklarını sınırlamaz.'] },
      { h: '8. Değişiklikler ve iletişim', p: ['Güncel sürüm her zaman bu sayfadadır. Sorular: {phone} · {email}.'] },
    ],
  },
  table: {
    caption: 'Web sitesinin tarayıcında sakladıkları',
    cols: { name: 'Ad', category: 'Kategori', purpose: 'Amaç', duration: 'Süre', type: 'Tür' },
    categoryNames: { necessary: 'Kesinlikle gerekli', necessaryStaff: 'Kesinlikle gerekli (yalnızca personel)', functional: 'İşlevsel' },
    noneOptional: 'Analitik ve pazarlama: hiçbir şey saklanmaz — böyle hizmetler kurulu değildir.',
    rows: {
      'yb.consent': { purpose: 'Çerez tercihin: anahtarlar, zaman ve sürüm', duration: '12 ay' },
      'yb.demo.db': { purpose: 'Online demonun randevuları, yorumları ve dükkân verileri, bu tarayıcıda', duration: 'sen silene kadar' },
      'yb.lookups': { purpose: '“Randevularım” arama zamanları (kötüye kullanıma karşı sınır)', duration: '10 dakika' },
      'yb.device': { purpose: 'Spam ve tekrar eden yorumlara karşı rastgele kimlik', duration: 'sen silene kadar' },
      'yb.locale': { purpose: 'Seçtiğin dil', duration: 'rıza ile: sen silene kadar; rıza olmadan: sekme kapanana kadar' },
      'yb.demo.session': { purpose: 'Personel oturumu', duration: 'tarayıcı oturumu veya “Beni hatırla” ile 30 gün' },
      'yb.demo.signout': { purpose: 'Çıkıştan sonra diğer sekmelerdeki oturumu sonlandırır', duration: 'bir sonraki girişe kadar' },
      'yb.admin.locale.*': { purpose: 'Her personel hesabı için panel dili', duration: 'sen silene kadar' },
    },
  },
}
export default tr
