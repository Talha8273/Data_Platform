export const DILIM = 900;
export const SAAT = 3600;
export const GUN = 86400;
export const FARK = 3 * SAAT;
export const EN_AZ_OLCUM = 30;
export const EN_AZ_GUN = 3;
export const GENIS = 45 * GUN;
export const SURELER = [1, 7, 30, 90];
export const SVG = "http://www.w3.org/2000/svg";

export const tr = document.documentElement.lang === "tr";
export const yerel = tr ? "tr-TR" : "en-GB";
export const METIN = tr ? {
  aralik: (a, b, mum, islem) => `Kayıt ${a} ile ${b} arasını kapsar (Türkiye saati). ${mum} adet 1 dakikalık mum, ${islem} işlemden üretildi. Canlı veri değildir.`,
  hiz: "işlem/dk",
  uykuda: "Veri yok: sunucu kapalı ya da bağlantı kesik.",
  islemYok: "işlem yok",
  dk: "dakika", sa: "saat", gun: "gün",
  o: "Açılış", h: "En yüksek", l: "En düşük", c: "Kapanış",
  oynaklik: "Dakikalık tipik değişim",
  ortanca: "ortanca", gunluk: (n) => `${n} günlük veri`,
  sonuc: (s, m, n) => `En yoğun saat ${s}. Bu saatte dakikada yaklaşık ${m} işlem yapılıyor. Kayıttaki ${n} güne dayanır.`,
  azVeri: "Saatleri karşılaştırmak için en az 3 günlük kayıt gerekir.",
  her: { mum: (d) => `Her mum ${d}`, cizgi: (d) => `Her nokta ${d}`, alan: (d) => `Her nokta ${d}`, degisim: (d) => `Her sütun ${d}`, islem: (d) => `Her sütun ${d}` },
  notlar: {
    mum: "Kutu açılış ve kapanış, ince çizgi en düşük ve en yüksek fiyattır. İçi boş yeşil kutu yükseliş, dolu kırmızı kutu düşüştür.",
    cizgi: "Çizgi, her dilimin kapanış fiyatını birleştirir. Noktalı yatay çizgi dönemin başındaki fiyattır. Soluk noktalı parçalarda kayıt yoktur.",
    alan: "Çizgi grafiğin dolgulu hâli. Yönü görmek için uygundur; eksen sıfırdan başlamadığı için dolgunun büyüklüğü bir şey anlatmaz.",
    degisim: "Kapanışın bir önceki dilimin kapanışına göre yüzde değişimi. Yukarı sütun artış, aşağı sütun düşüştür. Önceki dilim eksikse çizilmez.",
    islem: "Seçili çiftin dakikadaki işlem sayısı. Yalnızca kaydın açık olduğu dakikalar sayılır.",
  },
  genis: " Uzun sürede bir günden kısa boşluklar taranmaz.",
  donem: { 1: "Son 1 gün", 7: "Son 1 hafta", 30: "Son 1 ay", 90: "Son 3 ay", tumu: "Bütün kayıt" },
  kilit: (n, g) => `${n}/${g} gün`,
  kilitNot: "Kayıt uzadıkça bu dönem kendiliğinden açılır.",
  gore: (t, f) => `${t} fiyatına göre (${f})`,
  arasi: (a, b, f1, f2) => `${a} → ${b} (${f1} → ${f2})`,
  ipucu: "Bir noktaya dokun: o anın fiyatı. Basılı tutup sürükle: iki an arasındaki değişim.",
  basla: "Başlangıç gününü seç.", bitir: "Bitiş gününü seç. Tek gün için aynı güne yeniden bas.",
  tarihSec: "Tarih seç", kayitYok: "kayıt yok", oncekiAy: "Önceki ay", sonrakiAy: "Sonraki ay",
  dusus: (y, t, ft, d, fd) => `En büyük düşüş ${y}: ${t} tepesinden (${ft}) ${d} dibine (${fd}).`,
  ipucuDusus: "0 çizgisi: fiyat o ana kadarki tepesinde.",
  dususYok: "Bu dönemde fiyat tepe noktasının altına inmedi.",
  secYok: "Çizmek için en az bir çift seç.",
  ikiSec: "Korelasyon için en az iki çift seç.",
  iliskiYok: "Bu dönemde seçili çiftler arasında belirgin bir birlikte hareket yok.",
  azOlcum: "az veri",
  enCok: (a, b, r) => `Birlikte en benzer hareket eden: ${a} ile ${b} (${r}).`,
  olcum: (n) => `${n} ölçüm`,
  donemi: (d) => `Dönem: ${d}.`,
  veriYok: "veri yok", azGun: "ortanca için az gün",
  saatler: "Türkiye saatiyle günün saatleri",
  bos: "Bu aralıkta çizilecek kadar ölçüm yok. Daha geniş bir tarih aralığı veya başka bir çift seç.",
  hata: "Veri dosyası okunamadı. Sayfayı yenile.",
  sure: (s, d) => `${s} sa ${d} dk`,
} : {
  aralik: (a, b, mum, islem) => `The recording runs from ${a} to ${b} (Türkiye time, UTC+3). It holds ${mum} one-minute candles built from ${islem} trades. This is not live data.`,
  hiz: "trades/min",
  uykuda: "No data: the server is off or the connection is down.",
  islemYok: "no trades",
  dk: "minutes", sa: "hours", gun: "day",
  o: "Open", h: "High", l: "Low", c: "Close",
  oynaklik: "Typical one-minute change",
  ortanca: "median", gunluk: (n) => `${n} ${n === 1 ? "day" : "days"} of data`,
  sonuc: (s, m, n) => `The busiest hour is ${s}, with about ${m} trades per minute. Based on ${n} days of recording.`,
  azVeri: "Comparing hours needs at least 3 days of recording.",
  her: { mum: (d) => `Each candle covers ${d}`, cizgi: (d) => `Each point covers ${d}`, alan: (d) => `Each point covers ${d}`, degisim: (d) => `Each bar covers ${d}`, islem: (d) => `Each bar covers ${d}` },
  notlar: {
    mum: "The box spans open and close, the thin line spans low and high. A hollow green box means the price rose, a filled red one means it fell.",
    cizgi: "The line joins the closing price of each interval. The dotted horizontal line is the price at the start of the period. Faint dotted stretches have no recording.",
    alan: "The line chart with a fill. Good for seeing direction; the axis does not start at zero, so the size of the fill means nothing.",
    degisim: "Percent change of the close against the previous interval’s close. Bars up are gains, bars down are losses. Left out when the previous interval is missing.",
    islem: "Trades per minute for the selected pair. Only minutes with recording are counted.",
  },
  genis: " Over long periods, gaps shorter than a day are not hatched.",
  donem: { 1: "Last day", 7: "Last week", 30: "Last month", 90: "Last 3 months", tumu: "Whole recording" },
  kilit: (n, g) => `${n}/${g} days`,
  kilitNot: "This period unlocks by itself as the recording grows.",
  gore: (t, f) => `compared with ${t} (${f})`,
  arasi: (a, b, f1, f2) => `${a} → ${b} (${f1} → ${f2})`,
  ipucu: "Tap a point to see its price. Press and drag to see the change between two moments.",
  basla: "Choose the first day.", bitir: "Choose the last day. Press the same day again for a single day.",
  tarihSec: "Pick dates", kayitYok: "no recording", oncekiAy: "Previous month", sonrakiAy: "Next month",
  dusus: (y, t, ft, d, fd) => `Largest drop ${y}: from the peak on ${t} (${ft}) to the low on ${d} (${fd}).`,
  ipucuDusus: "The 0 line means the price is at its peak so far.",
  dususYok: "The price never fell below its peak in this period.",
  secYok: "Choose at least one pair to draw.",
  ikiSec: "Choose at least two pairs for a correlation.",
  iliskiYok: "The selected pairs show no clear shared movement in this period.",
  azOlcum: "too little data",
  enCok: (a, b, r) => `Moving most alike: ${a} and ${b} (${r}).`,
  olcum: (n) => `${n} points`,
  donemi: (d) => `Period: ${d}.`,
  veriYok: "no data", azGun: "too few days for a median",
  saatler: "Hour of the day, Türkiye time (UTC+3)",
  bos: "There are not enough measurements to draw here. Choose a wider date range or another pair.",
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
  for (let i = Math.ceil(alt / adim); i * adim <= ust; i++) liste.push(i * adim);
  const hane = Math.max(0, -Math.floor(Math.log10(adim) + 1e-9)) + (adim / us === 2.5 ? 1 : 0);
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

export function zamanEkseni(c, x, bas, son) {
  const gunluk = son - bas > 2 * GUN;
  const aday = gunluk ? [GUN, 2 * GUN, 3 * GUN, 5 * GUN, 7 * GUN, 14 * GUN] : [SAAT, 2 * SAAT, 3 * SAAT, 6 * SAAT, 12 * SAAT];
  const adim = aday.find((a) => ((c.sag - c.sol) * a) / (son - bas) >= 62) ?? aday.at(-1);
  if (gunluk) {
    for (let t = gunBasi(bas) + GUN; t < son; t += GUN) {
      ekle(c.svg, "line", { class: "izgara", x1: x(t), x2: x(t), y1: c.ust, y2: c.alt });
    }
  }
  let sira = gunluk ? gunBasi(bas) : hizala(bas, adim);
  for (; sira < son; sira += adim) {
    const yer = x(sira);
    if (!gunluk && sira >= bas) ekle(c.svg, "line", { class: "izgara", x1: yer, x2: yer, y1: c.ust, y2: c.alt });
    const etiket = Math.max(yer + 4, c.sol + 2);
    if (sira + (gunluk ? GUN / 2 : 0) >= bas && etiket < c.sag - 40) {
      ekle(c.svg, "text", { x: etiket, y: c.alt + 19 }, gunluk ? gunKisa(sira) : saatYaz(sira));
    }
  }
}

export function bosluklariCiz(c, x, bas, son) {
  const dolgu = taramaTanimi(c);
  for (const [a, b] of veri.bosluklar) {
    if (b <= bas || a >= son || (son - bas > GENIS && b - a < GUN)) continue;
    const x1 = x(Math.max(a, bas));
    ekle(c.svg, "rect", { x: x1, y: c.ust, width: Math.max(1, x(Math.min(b, son)) - x1), height: c.alt - c.ust, fill: dolgu });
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
  const yer = (n) => `${x(n.t + adim / 2).toFixed(1)} ${y(n.v).toFixed(1)}`;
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
  for (const [t, o, h, l, k, islem] of satirlar) {
    const a = hizala(t, adim);
    const m = dilimler.get(a);
    const dk = acik.get(t) ?? 0;
    if (!m) dilimler.set(a, { t: a, o, h, l, c: k, islem, dk });
    else {
      m.h = Math.max(m.h, h);
      m.l = Math.min(m.l, l);
      m.c = k;
      m.islem += islem;
      m.dk += dk;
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
  const basi = once && bas - once[0] - DILIM <= GUN / 2 ? { t: once[0] + DILIM, v: once[4] } : { t: ilk[0], v: ilk[1] };
  return { satirlar, basi, degisim: satirlar.at(-1)[4] / basi.v - 1 };
}

export function cizgiAdimi(c, bas, son, enAz = 2.5) {
  if (son - bas > GENIS) return GUN;
  const piksel = (c.sag - c.sol) / (son - bas);
  return [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400].find((a) => a * piksel >= enAz) ?? GUN;
}
