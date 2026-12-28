const DILIM = 900;
const SAAT = 3600;
const GUN = 86400;
const FARK = 3 * SAAT;
const EN_AZ_OLCUM = 30;
const EN_AZ_GUN = 3;
const GENIS = 45 * GUN;
const SURELER = [1, 7, 30, 90];
const SVG = "http://www.w3.org/2000/svg";

const tr = document.documentElement.lang === "tr";
const yerel = tr ? "tr-TR" : "en-GB";
const METIN = tr ? {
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
  sureler: { 1: "1 günlük değişim", 7: "1 haftalık değişim", 30: "1 aylık değişim", 90: "3 aylık değişim" },
  gore: (f, t) => `${t} fiyatına göre (${f})`,
  dolacak: (n, g) => `Kayıt ${n} günlük. ${g} güne ulaşınca burası dolar.`,
  bosAn: "Karşılaştırılacak günde kayıt yok.",
  her: { mum: (d) => `Her mum ${d}`, cizgi: (d) => `Her nokta ${d}`, alan: (d) => `Her nokta ${d}`, degisim: (d) => `Her sütun ${d}`, islem: (d) => `Her sütun ${d}` },
  notlar: {
    mum: "Kutu açılış ve kapanış, ince çizgi en düşük ve en yüksek fiyattır. İçi boş kutu yükseliş, dolu kutu düşüştür.",
    cizgi: "Çizgi, her dilimin kapanış fiyatını birleştirir. Eksen sıfırdan başlamaz.",
    alan: "Çizgi grafiğin dolgulu hâli. Yönü görmek için uygundur; eksen sıfırdan başlamadığı için dolgunun büyüklüğü bir şey anlatmaz.",
    degisim: "Kapanışın bir önceki dilimin kapanışına göre yüzde değişimi. Yukarı sütun artış, aşağı sütun düşüştür. Önceki dilim eksikse çizilmez.",
    islem: "Seçili çiftin dakikadaki işlem sayısı. Yalnızca kaydın açık olduğu dakikalar sayılır.",
  },
  genis: " Uzun sürede bir günden kısa boşluklar taranmaz.",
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
  sureler: { 1: "1-day change", 7: "1-week change", 30: "1-month change", 90: "3-month change" },
  gore: (f, t) => `Compared with ${t} (${f})`,
  dolacak: (n, g) => `The recording is ${n} days long. This fills in at ${g} days.`,
  bosAn: "There is no recording for the day to compare with.",
  her: { mum: (d) => `Each candle covers ${d}`, cizgi: (d) => `Each point covers ${d}`, alan: (d) => `Each point covers ${d}`, degisim: (d) => `Each bar covers ${d}`, islem: (d) => `Each bar covers ${d}` },
  notlar: {
    mum: "The box spans open and close, the thin line spans low and high. A hollow box means the price rose, a filled one means it fell.",
    cizgi: "The line joins the closing price of each interval. The axis does not start at zero.",
    alan: "The line chart with a fill. Good for seeing direction; the axis does not start at zero, so the size of the fill means nothing.",
    degisim: "Percent change of the close against the previous interval’s close. Bars up are gains, bars down are losses. Left out when the previous interval is missing.",
    islem: "Trades per minute for the selected pair. Only minutes with recording are counted.",
  },
  genis: " Over long periods, gaps shorter than a day are not hatched.",
  veriYok: "no data", azGun: "too few days for a median",
  saatler: "Hour of the day, Türkiye time (UTC+3)",
  bos: "There are not enough measurements to draw here. Choose a wider date range or another pair.",
  hata: "The data file could not be read. Reload the page.",
  sure: (s, d) => `${s} h ${d} min`,
};

const bicim = (secenek) => {
  const f = new Intl.DateTimeFormat(yerel, { timeZone: "Europe/Istanbul", ...secenek });
  return (t) => f.format(t * 1000);
};
const gunKisa = bicim({ day: "numeric", month: "short" });
const gunUzun = bicim({ day: "numeric", month: "long", year: "numeric" });
const anYaz = bicim({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const anUzun = bicim({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const saatYaz = bicim({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const sayi = (v, hane = 0) => new Intl.NumberFormat(yerel, { minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
const yuzde = (v, hane = 3) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
const gunBasi = (t) => Math.floor((t + FARK) / GUN) * GUN - FARK;
const hizala = (t, adim) => Math.floor((t + FARK) / adim) * adim - FARK;
const hareketAz = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function ekle(ust, ad, ozellik = {}, metin) {
  const e = document.createElementNS(SVG, ad);
  for (const [k, v] of Object.entries(ozellik)) e.setAttribute(k, v);
  if (metin !== undefined) e.textContent = metin;
  ust.append(e);
  return e;
}

function esikler(alt, ust, adet) {
  const ham = (ust - alt) / adet;
  const us = 10 ** Math.floor(Math.log10(ham));
  const adim = [1, 2, 2.5, 5, 10].map((k) => k * us).find((k) => k >= ham);
  const liste = [];
  for (let i = Math.ceil(alt / adim); i * adim <= ust; i++) liste.push(i * adim);
  const hane = Math.max(0, -Math.floor(Math.log10(adim) + 1e-9)) + (adim / us === 2.5 ? 1 : 0);
  return { liste, hane };
}

function tuval(kutu, sol, sag, ust, alt) {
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

function taramaTanimi(c) {
  const id = `tara-${c.kutu.id}`;
  const desen = ekle(ekle(c.svg, "defs"), "pattern", { id, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  ekle(desen, "line", { class: "tara", x1: 0, y1: 0, x2: 0, y2: 7 });
  return `url(#${id})`;
}

function dikeyEksen(c, y, alt, ust, adet, yaz) {
  const { liste, hane } = esikler(alt, ust, adet);
  for (const v of liste) {
    ekle(c.svg, "line", { class: "izgara", x1: c.sol, x2: c.sag, y1: y(v), y2: y(v) });
    ekle(c.svg, "text", { x: c.sol - 8, y: y(v) + 4, "text-anchor": "end" }, yaz(v, hane));
  }
}

function zamanEkseni(c, x, bas, son) {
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

function bosluklariCiz(c, x, bas, son) {
  const dolgu = taramaTanimi(c);
  for (const [a, b] of veri.bosluklar) {
    if (b <= bas || a >= son || (son - bas > GENIS && b - a < GUN)) continue;
    const x1 = x(Math.max(a, bas));
    ekle(c.svg, "rect", { x: x1, y: c.ust, width: Math.max(1, x(Math.min(b, son)) - x1), height: c.alt - c.ust, fill: dolgu });
  }
}

const arada = (a, b) => veri.bosluklar.some(([s, e]) => s < b && e > a);

function izCiz(c, noktalar, x, y, adim) {
  let yol = "";
  noktalar.forEach((n, i) => {
    const o = noktalar[i - 1];
    const kopuk = !o || n.t - o.t > adim || (adim < GUN && arada(o.t + adim / 2, n.t + adim / 2));
    yol += `${kopuk ? "M" : "L"}${x(n.t + adim / 2).toFixed(1)} ${y(n.v).toFixed(1)}`;
  });
  return ekle(c.svg, "path", { class: "iz", d: yol });
}

const imlecler = new WeakMap();

function imlecKur(c, noktalar, okuma, bosMetin) {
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

function bosGoster(kutu, okuma) {
  imlecler.get(kutu)?.abort();
  for (const ad of ["role", "tabindex", "aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) kutu.removeAttribute(ad);
  const p = document.createElement("p");
  p.className = "bos";
  p.textContent = METIN.bos;
  kutu.replaceChildren(p);
  okuma.textContent = "";
}

const bul = (id) => document.getElementById(id);
const kutular = Object.fromEntries(["serit", "mum", "oynaklik", "saat"].map((id) => [id, bul(id)]));
const okumalar = Object.fromEntries(["mum", "oynaklik", "saat"].map((id) => [id, bul(`${id}-okuma`)]));
const secim = bul("secim");
const zaman = bul("zaman");
const oynat = bul("kayit-oynat");
const balonlar = [...document.querySelectorAll("#balonlar li")].map((li) => ({
  li,
  sembol: li.dataset.sembol,
  balon: li.querySelector(".balon"),
  fiyat: li.querySelector(".fiyat"),
  hiz: li.querySelector(".hiz"),
}));
let veri;
let anlar = [];
let serit;
let konum = 0;
let kare = 0;
let sonKare = 0;
let hiz = 9;

function anlariHazirla() {
  const satir = Object.fromEntries(Object.entries(veri.semboller).map(([s, l]) => [s, new Map(l.map((x) => [x[0], x]))]));
  const acik = new Map(veri.acik);
  for (let t = Math.floor(veri.baslangic / DILIM) * DILIM; t < veri.bitis; t += DILIM) {
    const dk = acik.get(t) ?? 0;
    const an = { t, dk, toplam: 0, semboller: {} };
    for (const { sembol } of balonlar) {
      const s = satir[sembol]?.get(t);
      if (!s) continue;
      an.semboller[sembol] = { fiyat: s[4], hiz: s[5] / dk };
      an.toplam += s[5] / dk;
    }
    anlar.push(an);
  }
  for (const b of balonlar) {
    b.enCok = Math.max(...anlar.map((a) => a.semboller[b.sembol]?.hiz ?? 0), 1e-9);
    b.hane = (veri.semboller[b.sembol]?.[0]?.[4] ?? 0) < 100 ? 3 : 0;
  }
  zaman.max = anlar.length - 1;
  hiz = Math.max(9, anlar.length / 150);
}

function seritCiz() {
  const dar = kutular.serit.clientWidth < 700;
  const c = tuval(kutular.serit, dar ? 46 : 58, 14, 32, 28);
  const { baslangic: bas, bitis: son } = veri;
  const adim = son - bas > GENIS ? GUN : DILIM;
  const dilimler = new Map();
  for (const a of anlar) {
    if (!a.dk) continue;
    const t = hizala(a.t, adim);
    const d = dilimler.get(t) ?? { t, n: 0, dk: 0 };
    d.n += a.toplam * a.dk;
    d.dk += a.dk;
    dilimler.set(t, d);
  }
  const noktalar = [...dilimler.values()].map((d) => ({ t: d.t, v: d.n / d.dk }));
  const ust = Math.max(...noktalar.map((n) => n.v)) * 1.05;
  const x = (t) => c.sol + ((t - bas) / (son - bas)) * (c.sag - c.sol);
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  dikeyEksen(c, y, 0, ust, 3, sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  izCiz(c, noktalar, x, y, adim);
  const ibre = ekle(c.svg, "g", { class: "ibre" });
  ekle(ibre, "line", { x1: 0, x2: 0, y1: c.ust, y2: c.alt });
  ekle(ibre, "circle", { cx: 0, cy: c.alt, r: 7 });
  serit = { c, x, ibre, bas, son };
  goster(konum);
}

function goster(yeni) {
  konum = Math.max(0, Math.min(anlar.length - 1, yeni));
  const an = anlar[Math.floor(konum)];
  const { c, x, ibre } = serit;
  const yer = Math.max(c.sol, Math.min(c.sag, x(an.t + (konum % 1) * DILIM)));
  ibre.setAttribute("transform", `translate(${yer} 0)`);
  zaman.value = Math.floor(konum);
  const ad = anUzun(an.t);
  bul("an").textContent = ad;
  bul("uyku").textContent = an.dk ? "" : METIN.uykuda;
  zaman.setAttribute("aria-valuetext", an.dk ? `${ad}, ${sayi(an.toplam)} ${METIN.hiz}` : `${ad}, ${METIN.veriYok}`);
  bul("balonlar").classList.toggle("uyuyor", !an.dk);
  for (const b of balonlar) {
    const d = an.semboller[b.sembol];
    b.balon.style.transform = `scale(${d ? 0.22 + 0.78 * Math.sqrt(d.hiz / b.enCok) : 0.16})`;
    b.fiyat.textContent = d ? sayi(d.fiyat, b.hane) : "–";
    b.hiz.textContent = d ? `${sayi(d.hiz, d.hiz < 10 ? 1 : 0)} ${METIN.hiz}` : an.dk ? METIN.islemYok : METIN.veriYok;
  }
}

function dur() {
  cancelAnimationFrame(kare);
  kare = 0;
  oynat.textContent = oynat.dataset.baslat;
}

function ilerle(simdi) {
  const gecen = Math.max(0, Math.min(simdi - sonKare, 100)) / 1000;
  sonKare = simdi;
  goster(konum + gecen * (anlar[Math.floor(konum)].dk ? hiz : hiz * 5));
  if (konum >= anlar.length - 1) return dur();
  kare = requestAnimationFrame(ilerle);
}

function oynaticiKur() {
  oynat.addEventListener("click", () => {
    if (kare) return dur();
    if (konum >= anlar.length - 1) konum = 0;
    oynat.textContent = oynat.dataset.durdur;
    sonKare = performance.now();
    kare = requestAnimationFrame(ilerle);
  });
  zaman.addEventListener("input", () => {
    dur();
    goster(Number(zaman.value));
  });
  const git = (e) => {
    dur();
    const { c, bas, son } = serit;
    const oran = (e.clientX - kutular.serit.getBoundingClientRect().left - c.sol) / (c.sag - c.sol);
    goster(Math.floor((bas + oran * (son - bas) - anlar[0].t) / DILIM));
  };
  kutular.serit.addEventListener("pointerdown", (e) => {
    kutular.serit.setPointerCapture(e.pointerId);
    git(e);
  });
  kutular.serit.addEventListener("pointermove", (e) => {
    if (kutular.serit.hasPointerCapture(e.pointerId)) git(e);
  });
  bul("gune-git").addEventListener("click", () => {
    dur();
    secim.elements.gun.value = gunKodu(gunBasi(anlar[Math.floor(konum)].t));
    gunSecildi();
    secimDegisti();
    bul("veri").scrollIntoView({ behavior: hareketAz() ? "auto" : "smooth" });
    secim.elements.gun.focus({ preventScroll: true });
  });
}

const gunKodu = (t) => new Date((t + FARK) * 1000).toISOString().slice(0, 10);

function secilenAralik() {
  const f = new FormData(secim);
  const satirlar = veri.semboller[f.get("sembol")] ?? [];
  const tek = f.get("gun") ? Date.parse(`${f.get("gun")}T00:00:00+03:00`) / 1000 : null;
  const sure = Number(f.get("sure"));
  const bas = tek ?? (sure ? Math.max(veri.baslangic, veri.bitis - sure * GUN) : veri.baslangic);
  const son = tek === null ? veri.bitis : tek + GUN;
  return { bas, son, satirlar: satirlar.filter((s) => s[0] + DILIM > bas && s[0] < son) };
}

function dilimYaz(adim) {
  if (adim < SAAT) return `${adim / 60} ${METIN.dk}`;
  if (adim === GUN) return `1 ${METIN.gun}`;
  if (adim === SAAT && !tr) return "1 hour";
  return `${adim / SAAT} ${METIN.sa}`;
}

function dilimle(satirlar, adim) {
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

function fiyatCiz() {
  const tur = new FormData(secim).get("grafik");
  const { bas, son, satirlar } = secilenAralik();
  const uzun = son - bas > GENIS;
  bul("mum-aciklama").textContent = METIN.notlar[tur] + (uzun ? METIN.genis : "");
  if (!satirlar.length) return bosGoster(kutular.mum, okumalar.mum);
  const cizgili = tur === "cizgi" || tur === "alan";
  const c = tuval(kutular.mum, 66, 10, 16, 30);
  const x = (t) => c.sol + ((t - bas) / (son - bas)) * (c.sag - c.sol);
  const piksel = (c.sag - c.sol) / (son - bas);
  const enAz = cizgili ? 2.5 : 7;
  let adim = [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400].find((a) => a * piksel >= enAz) ?? GUN;
  if (uzun) adim = GUN;
  if (tur === "degisim") adim = son - bas > 2 * GUN ? GUN : SAAT;
  let liste = dilimle(satirlar, adim);
  const hane = (v) => sayi(v, v < 100 ? 3 : 0);
  if (tur === "degisim") {
    const hepsi = dilimle(veri.semboller[new FormData(secim).get("sembol")], adim);
    const kapanis = new Map(hepsi.map((m) => [m.t, m.c]));
    liste = liste.filter((m) => kapanis.has(m.t - adim)).map((m) => ({ ...m, v: m.c / kapanis.get(m.t - adim) - 1 }));
  } else if (tur === "islem") liste = liste.filter((m) => m.dk).map((m) => ({ ...m, v: m.islem / m.dk }));
  else liste = liste.map((m) => ({ ...m, v: m.c }));
  if (!liste.length) return bosGoster(kutular.mum, okumalar.mum);

  let alt = Math.min(...liste.map((m) => (tur === "mum" ? m.l : m.v)));
  let ust = Math.max(...liste.map((m) => (tur === "mum" ? m.h : m.v)));
  if (tur === "islem" || tur === "degisim") {
    alt = Math.min(0, alt);
    ust = Math.max(0, ust);
  }
  const pay = (ust - alt || Math.abs(ust) * 0.001 || 1) * 0.06;
  if (alt !== 0) alt -= pay;
  if (ust !== 0) ust += pay;
  const y = (v) => c.alt - ((v - alt) / (ust - alt)) * (c.alt - c.ust);
  dikeyEksen(c, y, alt, ust, 5, tur === "degisim" ? (v, h) => yuzde(v, Math.max(0, h - 2)) : sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);

  const en = Math.max(3, Math.min(tur === "mum" ? 14 : 34, adim * piksel - 3));
  const orta = (m) => Math.min(c.sag - (cizgili ? 1 : en / 2 + 1), Math.max(c.sol + (cizgili ? 1 : en / 2 + 1), x(m.t + adim / 2)));
  if (cizgili) {
    if (tur === "alan") alanCiz(c, liste, x, y, adim);
    izCiz(c, liste, x, y, adim);
    if (liste.length < 40) for (const m of liste) ekle(c.svg, "circle", { class: "nokta", cx: orta(m), cy: y(m.v), r: 2.6 });
  }
  if (tur === "degisim") ekle(c.svg, "line", { class: "sifir", x1: c.sol, x2: c.sag, y1: y(0), y2: y(0) });
  const an = (t) => (adim >= GUN ? gunKisa(t) : anYaz(t));
  const noktalar = liste.map((m) => {
    const ox = orta(m);
    if (tur === "mum") {
      ekle(c.svg, "line", { class: "fitil", x1: ox, x2: ox, y1: y(m.h), y2: y(m.l) });
      ekle(c.svg, "rect", { class: m.c >= m.o ? "artis" : "dusus", x: ox - en / 2, y: y(Math.max(m.o, m.c)), width: en, height: Math.max(1, Math.abs(y(m.o) - y(m.c))) });
      return { x: ox, metin: `${an(m.t)}: ${METIN.o} ${hane(m.o)}, ${METIN.h} ${hane(m.h)}, ${METIN.l} ${hane(m.l)}, ${METIN.c} ${hane(m.c)}` };
    }
    if (cizgili) return { x: ox, metin: `${an(m.t)}: ${hane(m.v)}` };
    const tepe = Math.min(y(0), y(m.v));
    ekle(c.svg, "rect", { class: m.v < 0 ? "sutun eksi" : "sutun", x: ox - en / 2, y: tepe, width: en, height: Math.max(1, Math.abs(y(0) - y(m.v))), rx: 2 });
    return { x: ox, metin: tur === "degisim" ? `${an(m.t)}: ${isaretli(m.v)}` : `${an(m.t)}: ${sayi(m.v, m.v < 10 ? 1 : 0)} ${METIN.hiz}` };
  });
  imlecKur(c, noktalar, okumalar.mum, METIN.her[tur](dilimYaz(adim)));
}

function alanCiz(c, liste, x, y, adim) {
  let parca = [];
  const bitir = () => {
    if (parca.length > 1) {
      const nokta = parca.map((m) => `${x(m.t + adim / 2).toFixed(1)} ${y(m.v).toFixed(1)}`).join("L");
      ekle(c.svg, "path", { class: "alan", d: `M${x(parca[0].t + adim / 2)} ${c.alt}L${nokta}L${x(parca.at(-1).t + adim / 2)} ${c.alt}Z` });
    }
    parca = [];
  };
  for (const m of liste) {
    const o = parca.at(-1);
    if (o && (m.t - o.t > adim || (adim < GUN && arada(o.t + adim / 2, m.t + adim / 2)))) bitir();
    parca.push(m);
  }
  bitir();
}

const isaretli = (v) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(v);

function degisimYaz() {
  const satirlar = veri.semboller[new FormData(secim).get("sembol")] ?? [];
  const kutu = bul("degisim");
  const p = (metin, sinif) => {
    const e = document.createElement("p");
    e.className = sinif;
    e.textContent = metin;
    return e;
  };
  const son = satirlar.at(-1);
  const uzunluk = (veri.bitis - veri.baslangic) / GUN;
  kutu.replaceChildren(...SURELER.map((gun) => {
    const kart = document.createElement("div");
    kart.append(p(METIN.sureler[gun], "kart-ad"));
    const hedef = son ? son[0] - gun * GUN : 0;
    if (!son || hedef < veri.baslangic - DILIM) {
      const cubuk = document.createElement("progress");
      cubuk.max = gun;
      cubuk.value = uzunluk;
      cubuk.setAttribute("aria-label", METIN.sureler[gun]);
      kart.className = "bekleyen";
      kart.append(p("–", "kart-deger"), cubuk, p(METIN.dolacak(sayi(Math.min(gun - 1, Math.round(uzunluk))), gun), "kart-not"));
      return kart;
    }
    const eski = satirlar.reduce((e, s) => (Math.abs(s[0] - hedef) < Math.abs(e[0] - hedef) ? s : e));
    if (Math.abs(eski[0] - hedef) > GUN / 2) {
      kart.append(p("–", "kart-deger"), p(METIN.bosAn, "kart-not"));
      return kart;
    }
    const hane = eski[4] < 100 ? 3 : 0;
    kart.append(p(isaretli(son[4] / eski[4] - 1), "kart-deger"), p(METIN.gore(sayi(eski[4], hane), anYaz(eski[0])), "kart-not"));
    return kart;
  }));
}

function oynaklikCiz() {
  const { bas, son, satirlar } = secilenAralik();
  const adim = son - bas > GENIS ? GUN : SAAT;
  const saatler = new Map();
  for (const s of satirlar) {
    const t = hizala(s[0], adim);
    const k = saatler.get(t) ?? { t, r2: 0, n: 0 };
    k.r2 += s[7];
    k.n += s[8];
    saatler.set(t, k);
  }
  const noktalar = [...saatler.values()].filter((k) => k.n >= EN_AZ_OLCUM).map((k) => ({ t: k.t, v: Math.sqrt(k.r2 / k.n) * 1e-4 }));
  if (!noktalar.length) return bosGoster(kutular.oynaklik, okumalar.oynaklik);
  const c = tuval(kutular.oynaklik, 66, 10, 14, 30);
  const x = (t) => c.sol + ((t - bas) / (son - bas)) * (c.sag - c.sol);
  const ust = Math.max(...noktalar.map((n) => n.v), 1e-7) * 1.08;
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  dikeyEksen(c, y, 0, ust, 4, (v, hane) => yuzde(v, Math.max(0, hane - 2)));
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  izCiz(c, noktalar, x, y, adim);
  const kenar = (t) => Math.min(c.sag - 3, Math.max(c.sol + 3, x(t + adim / 2)));
  const r = x(bas + adim) - x(bas) < 2.5 ? 0.9 : 2.4;
  for (const n of noktalar) ekle(c.svg, "circle", { class: "nokta", cx: kenar(n.t), cy: y(n.v), r });
  imlecKur(c, noktalar.map((n) => ({ x: kenar(n.t), metin: `${adim === GUN ? gunKisa(n.t) : anYaz(n.t)}: ${yuzde(n.v)}` })), okumalar.oynaklik, `${METIN.oynaklik}. ${METIN.her.cizgi(dilimYaz(adim))}`);
}

function ortanca(liste) {
  const s = [...liste].sort((a, b) => a - b);
  const o = s.length >> 1;
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}

function saatleriTopla() {
  const saatler = new Map();
  for (const a of anlar) {
    if (!a.dk) continue;
    const t = hizala(a.t, SAAT);
    const k = saatler.get(t) ?? { n: 0, dk: 0 };
    k.n += a.toplam * a.dk;
    k.dk += a.dk;
    saatler.set(t, k);
  }
  const gunler = Array.from({ length: 24 }, () => []);
  for (const [t, k] of saatler) {
    if (k.dk >= EN_AZ_OLCUM) gunler[((t + FARK) % GUN) / SAAT].push(k.n / k.dk);
  }
  return gunler.map((liste) => ({ liste, m: liste.length >= EN_AZ_GUN ? ortanca(liste) : null }));
}

const saatAdi = (s) => `${String(s).padStart(2, "0")}:00–${String((s + 1) % 24).padStart(2, "0")}:00`;

function saatCiz() {
  const saatler = saatleriTopla();
  const enIyi = saatler.reduce((e, s, i) => (s.m !== null && (e < 0 || s.m > saatler[e].m) ? i : e), -1);
  const gunSayisi = new Set(veri.acik.map(([t]) => gunBasi(t))).size;
  bul("yogunluk-sonuc").textContent = enIyi < 0 ? METIN.azVeri : METIN.sonuc(saatAdi(enIyi), sayi(saatler[enIyi].m), gunSayisi);
  const c = tuval(kutular.saat, 58, 10, 34, 48);
  const ust = Math.max(...saatler.map((s) => s.m ?? 0), 0.1) * 1.02;
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  const en = (c.sag - c.sol) / 24;
  const dolgu = taramaTanimi(c);
  dikeyEksen(c, y, 0, ust, 4, sayi);
  const noktalar = saatler.map(({ liste, m }, s) => {
    const sol = c.sol + s * en;
    const orta = sol + en / 2;
    if (s % 3 === 0) ekle(c.svg, "text", { x: orta, y: c.alt + 19, "text-anchor": "middle" }, String(s).padStart(2, "0"));
    if (m === null) {
      ekle(c.svg, "rect", { x: sol, y: c.ust, width: en, height: c.alt - c.ust, fill: dolgu });
      return { x: orta, metin: `${saatAdi(s)}: ${liste.length ? `${METIN.gunluk(liste.length)}, ${METIN.azGun}` : METIN.veriYok}` };
    }
    const bosluk = Math.min(4, en * 0.14);
    ekle(c.svg, "rect", { class: s === enIyi ? "sutun" : "sutun sakin", x: sol + bosluk, y: y(m), width: en - 2 * bosluk, height: Math.max(1, c.alt - y(m)), rx: 3 });
    if (s === enIyi) ekle(c.svg, "text", { class: "tepe", x: orta, y: y(m) - 9, "text-anchor": "middle" }, sayi(m));
    return { x: orta, metin: `${saatAdi(s)}: ${sayi(m)} ${METIN.hiz}, ${METIN.gunluk(liste.length)}` };
  });
  ekle(c.svg, "text", { x: (c.sol + c.sag) / 2, y: c.alt + 39, "text-anchor": "middle" }, METIN.saatler);
  imlecKur(c, noktalar, okumalar.saat, tr ? "Dakikadaki işlem sayısı, dört çift" : "Trades per minute, all four pairs");
}

function tabloYaz() {
  const gunler = new Map();
  const al = (t) => {
    const g = gunBasi(t);
    if (!gunler.has(g)) gunler.set(g, { dk: 0, islem: 0 });
    return gunler.get(g);
  };
  for (const [t, dk] of veri.acik) al(t).dk += dk;
  for (const satirlar of Object.values(veri.semboller)) for (const s of satirlar) al(s[0]).islem += s[5];
  const govde = document.querySelector("#gunluk tbody");
  for (const [g, d] of [...gunler].sort((a, b) => a[0] - b[0])) {
    const satir = govde.insertRow();
    const bas = document.createElement("th");
    bas.scope = "row";
    bas.textContent = gunUzun(g);
    satir.append(bas);
    satir.insertCell().textContent = METIN.sure(Math.floor(d.dk / 60), d.dk % 60);
    satir.insertCell().textContent = sayi(d.islem);
  }
}

function secimeGoreCiz() {
  degisimYaz();
  fiyatCiz();
  oynaklikCiz();
}

function gunSecildi() {
  const { gun, sure } = secim.elements;
  for (const s of sure) s.checked = !gun.value && s.value === "tumu";
}

function secimDegisti() {
  const p = new URLSearchParams(new FormData(secim));
  if (!p.get("gun")) p.delete("gun");
  if (p.get("sure") === "tumu") p.delete("sure");
  if (p.get("grafik") === "mum") p.delete("grafik");
  history.replaceState(null, "", `?${p}${location.hash}`);
  secimeGoreCiz();
}

function secimiKur() {
  const { gun, sure, sembol, grafik } = secim.elements;
  const gunler = [...new Set(veri.acik.map(([t]) => gunBasi(t)))];
  for (const g of gunler) gun.add(new Option(gunUzun(g), gunKodu(g)));
  const uzunluk = (veri.bitis - veri.baslangic) / GUN;
  for (const s of sure) s.disabled = s.value !== "tumu" && Number(s.value) > Math.ceil(uzunluk);
  const p = new URLSearchParams(location.search);
  for (const [ad, liste] of Object.entries({ sembol, sure, grafik })) {
    const e = [...liste].find((x) => x.value === p.get(ad) && !x.disabled);
    if (e) e.checked = true;
  }
  if (gunler.some((g) => gunKodu(g) === p.get("gun"))) {
    gun.value = p.get("gun");
    gunSecildi();
  }
  document.addEventListener("change", (e) => {
    if (e.target.form !== secim) return;
    if (e.target === gun) gunSecildi();
    if (e.target.name === "sure") gun.value = "";
    secimDegisti();
  });
  secim.addEventListener("submit", (e) => e.preventDefault());
}

async function basla() {
  try {
    const yanit = await fetch(new URL("../veri/piyasa.json", import.meta.url));
    if (!yanit.ok) throw new Error(yanit.status);
    veri = await yanit.json();
  } catch {
    bul("aralik").textContent = METIN.hata;
    bul("uyku").textContent = METIN.hata;
    for (const e of document.querySelectorAll("#kayit button, #kayit input, #veri input, #veri select")) e.disabled = true;
    return;
  }
  for (const e of document.querySelectorAll("[data-ornek]")) e.hidden = !veri.ornek;
  bul("aralik").textContent = METIN.aralik(gunUzun(veri.baslangic), gunUzun(veri.bitis - 60), sayi(veri.mum_sayisi), sayi(veri.islem_sayisi));
  await document.fonts.ready;
  anlariHazirla();
  konum = anlar.reduce((e, a, i) => (a.toplam > anlar[e].toplam ? i : e), 0);
  secimiKur();
  tabloYaz();
  seritCiz();
  secimeGoreCiz();
  saatCiz();
  oynaticiKur();

  let en = innerWidth;
  let bekle;
  addEventListener("resize", () => {
    if (innerWidth === en) return;
    en = innerWidth;
    clearTimeout(bekle);
    bekle = setTimeout(() => {
      seritCiz();
      secimeGoreCiz();
      saatCiz();
    }, 120);
  });
}

basla();
