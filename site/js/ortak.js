export const DILIM = 900;
export const SAAT = 3600;
export const GUN = 86400;
export const FARK = 3 * SAAT;
export const EN_AZ_OLCUM = 30;
export const EN_AZ_GUN = 3;
const SURE_YERI = 34;
export const GENIS = 45 * GUN;
export const SURELER = [1, 7, 30, 90];
export const SVG = "http://www.w3.org/2000/svg";

export const tr = document.documentElement.lang === "tr";
export const yerel = tr ? "tr-TR" : "en-GB";
export const METIN = tr ? {
  aralik: (a, b, mum, islem) => `Kayıt ${a} ile ${b} arasını kapsar (Türkiye saati). ${mum} adet 1 dakikalık mum, ${islem} işlemden üretildi. Canlı veri değildir.`,
  hiz: "işlem/dk",
  uykuda: "Veri yok: sunucu kapalı ya da bağlantı kesik.",
  beri: (g) => `${g} gününden beri`,
  saniye: (s) => `${s} saniye`,
  sureAraligi: (a, b) => (a === null ? `${b} saniyeden kısa` : b === null ? `${a} saniyeden uzun` : `${a} – ${b} saniye`),
  hizAralik: (a, b, n) => `${a} ile ${b} arasındaki ${n} işlemden hesaplandı. Canlı değildir.`,
  hizBir: (n) => `100 işlemden ${n} tanesi en geç 1 saniyede yazılmaya başladı.`,
  hizP95: (s) => `100 işlemden 95 tanesi en geç ${s} içinde yazılmaya başladı. Kalan 5 işlem daha uzun sürdü.`,
  hizUzun: "100 işlemden en az 5 tanesi 10 dakika ya da daha uzun sürdü.",
  hizBekleme: "Sürenin çoğu içeride geçiyor. Consumer işlemleri bilerek tek tek yazmaz. 1 saniye dolunca ya da 1.000 işlem birikince hepsini birden yazar. Böylece veritabanı daha az yorulur.",
  hizYol: "Sürenin çoğu, işlemin Binance’ten sunucuya gelmesine gidiyor. İki bilgisayarın saat farkı da bu süreye karışır.",
  sadeAd: { BTCUSDT: "Bitcoin", ETHUSDT: "Ethereum", USDTTRY: "Dijital dolar", PAXGTRY: "Dijital altın" },
  zemin: {
    BTCUSDT: "Bitcoin’in değeri başka bir şeye sabitlenmez. Fiyatı alıcılar ve satıcılar belirler.",
    ETHUSDT: "Ether’in değeri başka bir şeye sabitlenmez. Fiyatı alıcılar ve satıcılar belirler.",
    USDTTRY: "USDT 1 dolara yakın tutulur. Bu yüzden bu grafik, yaklaşık olarak doların lira karşısında ne kadar oynadığını gösterir.",
    PAXGTRY: "Bu fiyat iki şeyden etkilenir: altının dolar fiyatı ve doların lira karşısındaki değeri.",
  },
  oynadi: (ad, v, tutar) => `${ad}, bu dönemde bir dakikadan diğerine tipik olarak ${v} oynadı. Son fiyata göre bu yaklaşık ${tutar} eder.`,
  oynakSira: (liste, ilk, kat, son) => `Çoktan aza oynaklık: ${liste}. ${kat ? `En oynak olan ${ilk}, en sakin olanın (${son}) ${kat} katı kadar oynadı.` : "Hepsi birbirine yakın oynadı."}`,
  oynakUc: (gunluk, a, av, b, bv) => `En hareketli ${gunluk ? "gün" : "saat"} ${a} (${av}), en sakin ${gunluk ? "gün" : "saat"} ${b} (${bv}).`,
  bag: { guclu: "güçlü biçimde birlikte hareket etti", orta: "kısmen birlikte hareket etti", yok: "arasında belirgin bir bağ görünmedi", ters: "çoğunlukla ters yönde hareket etti" },
  bagCumle: (a, b, r, bag, oran) => `${a} ile ${b} ${bag} (${r}). 15 dakikalık değişimlerin ${oran} kadarı aynı yöndeydi.`,
  yariNot: "Aynı yönde gitme oranı yarıya yakınsa bu, yazı tura atmaya benzer: birine bakarak diğerinin yönü anlaşılmaz.",
  dk: "dakika", sa: "saat", gun: "gün",
  o: "Açılış", h: "En yüksek", l: "En düşük", c: "Kapanış",
  oynaklik: "Dakikalık tipik değişim",
  ortanca: "ortanca", gunluk: (n) => `${n} günlük veri`,
  sonuc: (s, m, n) => `En yoğun saat ${s}. Bu saatte dakikada yaklaşık ${m} işlem yapılıyor. Kayıttaki ${n} güne dayanır.`,
  azVeri: "Saatleri karşılaştırmak için en az 3 günlük kayıt gerekir.",
  her: { mum: (d) => `Her mum ${d}`, cizgi: (d) => `Her nokta ${d}`, degisim: (d) => `Her sütun ${d}`, islem: (d) => `Her sütun ${d}` },
  notlar: {
    mum: "Kutu açılış ve kapanış, ince çizgi en düşük ve en yüksek fiyattır. İçi boş yeşil kutu yükseliş, dolu kırmızı kutu düşüştür.",
    cizgi: "Çizgi, her dilimin kapanış fiyatını birleştirir. Noktalı yatay çizgi dönemin başındaki fiyattır.",
    degisim: "Kapanışın bir önceki dilimin kapanışına göre yüzde değişimi. Yukarı sütun artış, aşağı sütun düşüştür. Önceki dilim eksikse çizilmez.",
    islem: "Seçili çiftin dakikadaki işlem sayısı. Yalnızca kaydın açık olduğu dakikalar sayılır.",
  },
  hacimNot: " Alttaki sütunlar işlem hacmidir.",
  hacimAd: "Hacim",
  enCokHacim: (d) => `en yüksek ${d}`,
  bosSure: (n) => `${n} sa`,
  dar: " Taralı bantlarda kayıt yok; yer kazanmak için dar çizilir.",
  darSure: " Üstteki sayı boşluğun süresidir.",
  azSaat: (s, m, n, g) => `Yeterli kaydı olan ${n} saat içinde en yoğunu ${s}: dakikada yaklaşık ${m} işlem. Kayıttaki ${g} güne dayanır, günün geri kalanı henüz karşılaştırılamaz.`,
  kopuk: " Soluk noktalı parçalarda kayıt yoktur.",
  genis: " Uzun sürede bir günden kısa boşluklar taranmaz.",
  donem: { 1: "Son 1 gün", 7: "Son 1 hafta", 30: "Son 1 ay", 90: "Son 3 ay", tumu: "Bütün kayıt" },
  kilit: (n, g) => `${n}/${g} gün`,
  kilitNot: "Kayıt uzadıkça bu dönem kendiliğinden açılır.",
  gore: (t, f) => `${t} fiyatına göre (${f})`,
  arasi: (a, b, f1, f2) => `${a} → ${b} (${f1} → ${f2})`,
  ipucu: "Bir noktaya dokun: o anın fiyatı. Basılı tutup sürükle: iki an arasındaki değişim.",
  basla: "Başlangıç gününü seç.", bitir: "Bitiş gününü seç. Tek gün için aynı güne yeniden bas.",
  tarihSec: "Tarih seç", kayitYok: "kayıt yok", oncekiAy: "Önceki ay", sonrakiAy: "Sonraki ay",
  secYok: "Çizmek için en az bir çift seç.",
  ikiSec: "Korelasyon için en az iki çift seç.",
  iliskiYok: "Bu dönemde seçili çiftler arasında belirgin bir birlikte hareket yok.",
  azOlcum: "az veri",
  enCok: (a, b, r) => `Birlikte en benzer hareket eden: ${a} ile ${b} (${r}).`,
  olcum: (n) => `${n} ölçüm`,
  donemi: (d) => `Dönem: ${d}.`,
  tanim: {
    BTCUSDT: "1 Bitcoin’in fiyatı. USDT, değeri 1 ABD dolarına yakın tutulan dijital paradır.",
    ETHUSDT: "1 Ether’in fiyatı. USDT, değeri 1 ABD dolarına yakın tutulan dijital paradır.",
    USDTTRY: "1 USDT’nin Türk lirası fiyatı. USDT, değeri 1 ABD dolarına yakın tutulan dijital paradır.",
    PAXGTRY: "1 PAXG’nin Türk lirası fiyatı. PAXG, bir ons altını temsil eden dijital paradır.",
  },
  yer: (p) => (p < 0.2 ? "Son fiyat, dönemin en düşüğüne yakın." : p > 0.8 ? "Son fiyat, dönemin en yükseğine yakın." : "Son fiyat, dönemin en düşüğü ile en yükseği arasında."),
  veriYok: "veri yok", azGun: "ortanca için az gün",
  saatler: "Türkiye saatiyle günün saatleri",
  bos: "Bu aralıkta çizilecek kadar ölçüm yok. Daha geniş bir tarih aralığı veya başka bir çift seç.",
  yukleniyor: "Kayıt yükleniyor…",
  kayitsiz: "Veri dosyasında henüz kayıt yok.",
  hata: "Veri dosyası okunamadı. Sayfayı yenile.",
  sure: (s, d) => `${s} sa ${d} dk`,
} : {
  aralik: (a, b, mum, islem) => `The recording runs from ${a} to ${b} (Türkiye time, UTC+3). It holds ${mum} one-minute candles built from ${islem} trades. This is not live data.`,
  hiz: "trades/min",
  uykuda: "No data: the server is off or the connection is down.",
  beri: (g) => `since ${g}`,
  saniye: (s) => `${s} seconds`,
  sureAraligi: (a, b) => (a === null ? `Under ${b} seconds` : b === null ? `Over ${a} seconds` : `${a} – ${b} seconds`),
  hizAralik: (a, b, n) => `Calculated from ${n} trades between ${a} and ${b}. Not live.`,
  hizBir: (n) => `${n} out of 100 trades started being written within 1 second.`,
  hizP95: (s) => `95 out of 100 trades started being written within ${s}. The other 5 took longer.`,
  hizUzun: "At least 5 out of 100 trades took 10 minutes or longer.",
  hizBekleme: "Most of the time is spent inside. By design, the consumer does not write trades one by one. It writes them all at once after 1 second or 1,000 trades. This puts less load on the database.",
  hizYol: "Most of the time goes to the trip from Binance to the server. The clock difference between the two machines is also part of it.",
  sadeAd: { BTCUSDT: "Bitcoin", ETHUSDT: "Ethereum", USDTTRY: "Digital dollar", PAXGTRY: "Digital gold" },
  zemin: {
    BTCUSDT: "Bitcoin is not pegged to anything. Buyers and sellers set its price.",
    ETHUSDT: "Ether is not pegged to anything. Buyers and sellers set its price.",
    USDTTRY: "USDT is kept close to 1 dollar, so this chart roughly shows how much the dollar moved against the lira.",
    PAXGTRY: "Two things affect this price: the dollar price of gold and the value of the dollar against the lira.",
  },
  oynadi: (ad, v, tutar) => `${ad} typically moved ${v} from one minute to the next in this period. At the last price, that is about ${tutar}.`,
  oynakSira: (liste, ilk, kat, son) => `Volatility from high to low: ${liste}. ${kat ? `${ilk} moved ${kat} times as much as the calmest one, ${son}.` : "They all moved by a similar amount."}`,
  oynakUc: (gunluk, a, av, b, bv) => `The most active ${gunluk ? "day" : "hour"} was ${a} (${av}); the calmest was ${b} (${bv}).`,
  bag: { guclu: "moved together strongly", orta: "moved together partly", yok: "showed no clear link", ters: "mostly moved in opposite directions" },
  bagCumle: (a, b, r, bag, oran) => `${a} and ${b} ${bag} (${r}). About ${oran} of the 15-minute changes went the same way.`,
  yariNot: "When that share is close to half, it is like tossing a coin: one price tells you nothing about the direction of the other.",
  dk: "minutes", sa: "hours", gun: "day",
  o: "Open", h: "High", l: "Low", c: "Close",
  oynaklik: "Typical one-minute change",
  ortanca: "median", gunluk: (n) => `${n} ${n === 1 ? "day" : "days"} of data`,
  sonuc: (s, m, n) => `The busiest hour is ${s}, with about ${m} trades per minute. Based on ${n} days of recording.`,
  azVeri: "Comparing hours needs at least 3 days of recording.",
  her: { mum: (d) => `Each candle covers ${d}`, cizgi: (d) => `Each point covers ${d}`, degisim: (d) => `Each bar covers ${d}`, islem: (d) => `Each bar covers ${d}` },
  notlar: {
    mum: "The box spans open and close, the thin line spans low and high. A hollow green box means the price rose, a filled red one means it fell.",
    cizgi: "The line joins the closing price of each interval. The dotted horizontal line is the price at the start of the period.",
    degisim: "Percent change of the close against the previous interval’s close. Bars up are gains, bars down are losses. Left out when the previous interval is missing.",
    islem: "Trades per minute for the selected pair. Only minutes with recording are counted.",
  },
  hacimNot: " The bars below show trading volume.",
  hacimAd: "Volume",
  enCokHacim: (d) => `highest ${d}`,
  bosSure: (n) => `${n} h`,
  dar: " Hatched bands have no recording; they are drawn narrow to save space.",
  darSure: " The number above a band is its length.",
  azSaat: (s, m, n, g) => `Among the ${n} hours with enough data, the busiest is ${s}, with about ${m} trades per minute. Based on ${g} days of recording; the rest of the day cannot be compared yet.`,
  kopuk: " Faint dotted stretches have no recording.",
  genis: " Over long periods, gaps shorter than a day are not hatched.",
  donem: { 1: "Last day", 7: "Last week", 30: "Last month", 90: "Last 3 months", tumu: "Whole recording" },
  kilit: (n, g) => `${n}/${g} days`,
  kilitNot: "This period unlocks by itself as the recording grows.",
  gore: (t, f) => `compared with ${t} (${f})`,
  arasi: (a, b, f1, f2) => `${a} → ${b} (${f1} → ${f2})`,
  ipucu: "Tap a point to see its price. Press and drag to see the change between two moments.",
  basla: "Choose the first day.", bitir: "Choose the last day. Press the same day again for a single day.",
  tarihSec: "Pick dates", kayitYok: "no recording", oncekiAy: "Previous month", sonrakiAy: "Next month",
  secYok: "Choose at least one pair to draw.",
  ikiSec: "Choose at least two pairs for a correlation.",
  iliskiYok: "The selected pairs show no clear shared movement in this period.",
  azOlcum: "too little data",
  enCok: (a, b, r) => `Moving most alike: ${a} and ${b} (${r}).`,
  olcum: (n) => `${n} points`,
  donemi: (d) => `Period: ${d}.`,
  tanim: {
    BTCUSDT: "The price of 1 Bitcoin. USDT is a digital currency kept close to 1 US dollar.",
    ETHUSDT: "The price of 1 Ether. USDT is a digital currency kept close to 1 US dollar.",
    USDTTRY: "The price of 1 USDT in Turkish lira. USDT is a digital currency kept close to 1 US dollar.",
    PAXGTRY: "The price of 1 PAXG in Turkish lira. PAXG is a digital currency that stands for one ounce of gold.",
  },
  yer: (p) => (p < 0.2 ? "The last price is close to the lowest of the period." : p > 0.8 ? "The last price is close to the highest of the period." : "The last price is between the lowest and the highest of the period."),
  veriYok: "no data", azGun: "too few days for a median",
  saatler: "Hour of the day, Türkiye time (UTC+3)",
  bos: "There are not enough measurements to draw here. Choose a wider date range or another pair.",
  yukleniyor: "Loading the recording…",
  kayitsiz: "The data file has no records yet.",
  hata: "The data file could not be read. Reload the page.",
  sure: (s, d) => `${s} h ${d} min`,
};

export const bicim = (secenek) => {
  const f = new Intl.DateTimeFormat(yerel, { timeZone: "Europe/Istanbul", ...secenek });
  return (t) => f.format(t * 1000);
};
export const gunKisa = bicim({ day: "numeric", month: "short" });
export const gunUzun = bicim({ day: "numeric", month: "long", year: "numeric" });
export const anYaz = bicim({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const anUzun = bicim({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const saatYaz = bicim({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const sayi = (v, hane = 0) => new Intl.NumberFormat(yerel, { minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
export const yuzde = (v, hane = 3) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
export const gunBasi = (t) => Math.floor((t + FARK) / GUN) * GUN - FARK;
export const hizala = (t, adim) => Math.floor((t + FARK) / adim) * adim - FARK;
export const hareketAz = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ekle(ust, ad, ozellik = {}, metin) {
  const e = document.createElementNS(SVG, ad);
  for (const [k, v] of Object.entries(ozellik)) e.setAttribute(k, v);
  if (metin !== undefined) e.textContent = metin;
  ust.append(e);
  return e;
}

export function esikler(alt, ust, adet) {
  const ham = (ust - alt) / adet;
  const us = 10 ** Math.floor(Math.log10(ham));
  const adim = [1, 2, 2.5, 5, 10].map((k) => k * us).find((k) => k >= ham);
  const liste = [];
  for (let i = Math.ceil(alt / adim); i * adim <= ust; i++) liste.push(i * adim + 0);
  const hane = Math.max(0, (adim / us === 2.5 ? 1 : 0) - Math.floor(Math.log10(adim) + 1e-9));
  return { liste, hane };
}

export function tuval(kutu, sol, sag, ust, alt) {
  kutu.replaceChildren();
  const en = kutu.clientWidth;
  const boy = kutu.clientHeight;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", en);
  svg.setAttribute("height", boy);
  svg.setAttribute("aria-hidden", "true");
  kutu.append(svg);
  return { kutu, svg, en, boy, sol, sag: en - sag, ust, alt: boy - alt };
}

export function taramaTanimi(c) {
  const id = `tara-${c.kutu.id}`;
  const desen = ekle(ekle(c.svg, "defs"), "pattern", { id, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  ekle(desen, "line", { class: "tara", x1: 0, y1: 0, x2: 0, y2: 7 });
  return `url(#${id})`;
}

export function dikeyEksen(c, y, alt, ust, adet, yaz) {
  const { liste, hane } = esikler(alt, ust, adet);
  for (const v of liste) {
    ekle(c.svg, "line", { class: "izgara", x1: c.sol, x2: c.sag, y1: y(v), y2: y(v) });
    ekle(c.svg, "text", { x: c.sol - 8, y: y(v) + 4, "text-anchor": "end" }, yaz(v, hane));
  }
}

function kayitsizlar(bas, son) {
  const { bosluklar, baslangic, bitis } = veri;
  return [[bas, baslangic], ...bosluklar, [bitis, son]]
    .map(([a, b]) => [Math.max(a, bas), Math.min(b, son)])
    .filter(([a, b]) => b > a);
}

export function zamanOlcegi(c, bas, son) {
  const en = c.sag - c.sol;
  const uzun = son - bas > GENIS ? [] : kayitsizlar(bas, son).filter(([a, b]) => b - a >= SAAT);
  const bant = uzun.length ? Math.min(46, (en * 0.3) / uzun.length) : 0;
  let daralan = [];
  let kalan = son - bas;
  let piksel = en / kalan;
  for (;;) {
    const yeni = uzun.filter(([a, b]) => (b - a) * piksel > bant);
    if (yeni.length <= daralan.length) break;
    daralan = yeni;
    kalan = son - bas - daralan.reduce((n, [a, b]) => n + b - a, 0);
    piksel = (en - daralan.length * bant) / (kalan || 1);
  }
  const durak = [[bas, c.sol]];
  for (const [a, b] of daralan) {
    const [t, px] = durak.at(-1);
    const sol = px + (a - t) * piksel;
    durak.push([a, sol], [b, sol + bant]);
  }
  durak.push([son, c.sag]);
  const x = (t) => {
    if (t <= bas) return c.sol;
    if (t >= son) return c.sag;
    const i = durak.findIndex((d) => d[0] >= t);
    const [t0, p0] = durak[i - 1];
    const [t1, p1] = durak[i];
    return p0 + ((t - t0) / (t1 - t0)) * (p1 - p0);
  };
  x.orta = (t, adim) => (x(t) + x(t + adim)) / 2;
  x.piksel = piksel;
  x.kalan = kalan;
  x.daralan = daralan;
  x.yazili = bant >= SURE_YERI;
  return x;
}

export function zamanEkseni(c, x, bas, son) {
  const gunluk = son - bas > 2 * GUN;
  const adim = gunluk ? GUN : [SAAT, 2 * SAAT, 3 * SAAT, 6 * SAAT, 12 * SAAT].find((a) => a * x.piksel >= 62) ?? 12 * SAAT;
  let bosYer = c.sol;
  for (let t = gunluk ? gunBasi(bas) : hizala(bas, adim); t < son; t += adim) {
    const kapali = x.daralan.find(([a, b]) => t >= a && t < b);
    const yer = x(gunluk && kapali ? kapali[1] : t);
    if (t >= bas && !kapali) ekle(c.svg, "line", { class: "izgara", x1: yer, x2: yer, y1: c.ust, y2: c.alt });
    if (kapali && (!gunluk || kapali[1] >= Math.min(t + GUN, son))) continue;
    if (t < bas && !gunluk) continue;
    if (yer < bosYer || yer > c.sag - 40) continue;
    ekle(c.svg, "text", { x: yer + 3, y: c.alt + 19 }, gunluk ? gunKisa(t) : saatYaz(t));
    bosYer = yer + 62;
  }
}

export function bosluklariCiz(c, x, bas, son, yazili = false) {
  const dolgu = taramaTanimi(c);
  for (const [a, b] of kayitsizlar(bas, son)) {
    if (son - bas > GENIS && b - a < GUN) continue;
    const sol = x(a);
    const en = Math.max(1, x(b) - sol);
    ekle(c.svg, "rect", { x: sol, y: c.ust, width: en, height: c.alt - c.ust, fill: dolgu });
    if (yazili && en >= SURE_YERI && b - a >= SAAT) ekle(c.svg, "text", { class: "sure-yazi", x: sol + en / 2, y: c.ust - 7, "text-anchor": "middle" }, METIN.bosSure(Math.round((b - a) / SAAT)));
  }
}

export const arada = (a, b) => veri.bosluklar.some(([s, e]) => s < b && e > a);

export function parcala(noktalar, adim) {
  const parcalar = [];
  noktalar.forEach((n, i) => {
    const o = noktalar[i - 1];
    if (!o || n.t - o.t > adim || (adim < GUN && arada(o.t + adim / 2, n.t + adim / 2))) parcalar.push([]);
    parcalar.at(-1).push(n);
  });
  return parcalar;
}

export function izCiz(c, noktalar, x, y, adim, { sinif = "iz", bag = false, renk } = {}) {
  const yer = (n) => `${x.orta(n.t, adim).toFixed(1)} ${y(n.v).toFixed(1)}`;
  const parcalar = parcala(noktalar, adim);
  if (bag) {
    const d = parcalar.slice(1).map((p, i) => `M${yer(parcalar[i].at(-1))}L${yer(p[0])}`).join("");
    if (d) ekle(c.svg, "path", { class: `${sinif} bag`, d }).style.stroke = renk ?? "";
  }
  const cizgi = ekle(c.svg, "path", { class: sinif, d: parcalar.map((p) => `M${p.map(yer).join("L")}`).join("") });
  if (renk) cizgi.style.stroke = renk;
  return cizgi;
}

export const imlecler = new WeakMap();

export function imlecKur(c, noktalar, okuma, bosMetin) {
  const { kutu } = c;
  imlecler.get(kutu)?.abort();
  const denetim = new AbortController();
  imlecler.set(kutu, denetim);
  const secenek = { signal: denetim.signal };
  const cizgi = ekle(c.svg, "line", { class: "imlec", y1: c.ust, y2: c.alt, visibility: "hidden" });
  let sira = -1;

  kutu.tabIndex = 0;
  kutu.setAttribute("role", "slider");
  kutu.setAttribute("aria-label", kutu.dataset.ad);
  kutu.setAttribute("aria-valuemin", 1);
  kutu.setAttribute("aria-valuemax", noktalar.length);

  const goster = (i) => {
    sira = Math.max(0, Math.min(noktalar.length - 1, i));
    const n = noktalar[sira];
    cizgi.setAttribute("x1", n.x);
    cizgi.setAttribute("x2", n.x);
    cizgi.setAttribute("visibility", "visible");
    okuma.textContent = n.metin;
    kutu.setAttribute("aria-valuenow", sira + 1);
    kutu.setAttribute("aria-valuetext", n.metin);
  };
  const gizle = () => {
    cizgi.setAttribute("visibility", "hidden");
    okuma.textContent = bosMetin;
  };
  kutu.setAttribute("aria-valuenow", 1);
  kutu.setAttribute("aria-valuetext", bosMetin);
  okuma.textContent = bosMetin;

  const izle = (e) => {
    const px = e.clientX - kutu.getBoundingClientRect().left;
    let en = 0;
    for (let i = 1; i < noktalar.length; i++) {
      if (Math.abs(noktalar[i].x - px) < Math.abs(noktalar[en].x - px)) en = i;
    }
    goster(en);
  };
  kutu.addEventListener("pointermove", izle, secenek);
  kutu.addEventListener("pointerdown", izle, secenek);
  kutu.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") gizle(); }, secenek);
  kutu.addEventListener("blur", gizle, secenek);
  kutu.addEventListener("keydown", (e) => {
    const git = { ArrowRight: sira + 1, ArrowUp: sira + 1, ArrowLeft: sira - 1, ArrowDown: sira - 1, PageUp: sira + 12, PageDown: sira - 12, Home: 0, End: noktalar.length - 1 }[e.key];
    if (git === undefined) return;
    e.preventDefault();
    goster(git);
  }, secenek);
}

export function bosGoster(kutu, okuma) {
  imlecler.get(kutu)?.abort();
  for (const ad of ["role", "tabindex", "aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) kutu.removeAttribute(ad);
  const p = document.createElement("p");
  p.className = "bos";
  p.textContent = METIN.bos;
  kutu.replaceChildren(p);
  okuma.textContent = "";
}

export const bul = (id) => document.getElementById(id);
export let veri;
export const veriKoy = (v) => { veri = v; };
export const gunKodu = (t) => new Date((t + FARK) * 1000).toISOString().slice(0, 10);
export const kodGun = (kod) => Date.parse(`${kod}T00:00:00+03:00`) / 1000;
export const isaretli = (v) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(v);
export const fiyatYaz = (v) => sayi(v, v < 100 ? 3 : 0);
export const buyukSayi = (v) => new Intl.NumberFormat(yerel, { notation: "compact", compactDisplay: "long", maximumFractionDigits: v < 1e6 ? 0 : 1 }).format(v);
export const birimi = (s) => (s.endsWith("TRY") ? "TRY" : "USDT");
export const sadeAd = (s) => METIN.sadeAd[s] ?? ciftAdi(s);
export const ikiHane = (v) => new Intl.NumberFormat(yerel, { maximumSignificantDigits: 2 }).format(v);
export function yorumKoy(id, cumleler) {
  const kutu = bul(id);
  kutu.hidden = !cumleler.length;
  kutu.querySelector("ul").replaceChildren(...cumleler.map((c) => Object.assign(document.createElement("li"), { textContent: c })));
}
export const ciftAdi = (s) => s.replace(/(USDT|TRY)$/, "/$1");
export const kisaAd = (s) => s.replace(/(USDT|TRY)$/, "");

export function dilimYaz(adim) {
  if (adim < SAAT) return `${adim / 60} ${METIN.dk}`;
  if (adim === GUN) return `1 ${METIN.gun}`;
  if (adim === SAAT && !tr) return "1 hour";
  return `${adim / SAAT} ${METIN.sa}`;
}

export function dilimle(satirlar, adim) {
  const acik = new Map(veri.acik);
  const dilimler = new Map();
  for (const [t, o, h, l, k, islem, , , , hacim] of satirlar) {
    const a = hizala(t, adim);
    const m = dilimler.get(a);
    const dk = acik.get(t) ?? 0;
    if (!m) dilimler.set(a, { t: a, o, h, l, c: k, islem, dk, hacim });
    else {
      m.h = Math.max(m.h, h);
      m.l = Math.min(m.l, l);
      m.c = k;
      m.islem += islem;
      m.dk += dk;
      m.hacim += hacim;
    }
  }
  return [...dilimler.values()];
}

export function kesit(sembol, bas, son) {
  const hepsi = veri.semboller[sembol] ?? [];
  const satirlar = hepsi.filter((s) => s[0] + DILIM > bas && s[0] < son);
  if (!satirlar.length) return { satirlar, basi: null, degisim: null };
  const once = hepsi.findLast((s) => s[0] + DILIM <= bas);
  const ilk = satirlar[0];
  const basi = once && bas - once[0] - DILIM <= GUN / 2 ? { t: once[0] + DILIM, v: once[4] } : { t: Math.max(ilk[0], veri.baslangic), v: ilk[1] };
  return { satirlar, basi, degisim: satirlar.at(-1)[4] / basi.v - 1 };
}

export function cizgiAdimi(x, bas, son, enAz = 2.5) {
  if (son - bas > GENIS) return GUN;
  return [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400].find((a) => a * x.piksel >= enAz) ?? GUN;
}

export function ortanca(liste) {
  const s = [...liste].sort((a, b) => a - b);
  const o = s.length >> 1;
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}
