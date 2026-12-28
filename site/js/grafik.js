const DILIM = 900;
const SAAT = 3600;
const GUN = 86400;
const FARK = 3 * SAAT;
const EN_AZ_OLCUM = 30;
const EN_AZ_GUN = 3;
const ARIZA = Date.UTC(2026, 11, 25, 13, 40) / 1000;
const SVG = "http://www.w3.org/2000/svg";

const tr = document.documentElement.lang === "tr";
const yerel = tr ? "tr-TR" : "en-GB";
const METIN = tr ? {
  aralik: (a, b, mum, islem) => `Kayıt ${a} ile ${b} arasını kapsar (Türkiye saati). ${mum} adet 1 dakikalık mum, ${islem} işlemden üretildi. Canlı veri değildir.`,
  kayit: (a, b) => `${a} – ${b}`,
  hiz: "işlem/dk",
  ariza: "25 Aralık arızası",
  mum: (dilim) => `Her mum ${dilim}`,
  dk: "dakika", sa: "saat", gun: "gün",
  o: "Açılış", h: "En yüksek", l: "En düşük", c: "Kapanış",
  oynaklik: "Dakikalık tipik değişim",
  ortanca: "ortanca", gunluk: (n) => `${n} günlük veri`,
  veriYok: "veri yok", azGun: "ortanca için az gün",
  saatler: "Türkiye saatiyle günün saatleri",
  bos: "Bu aralıkta çizilecek kadar ölçüm yok. Daha geniş bir tarih aralığı veya başka bir çift seç.",
  hata: "Veri dosyası okunamadı. Sayfayı yenile.",
  sure: (s, d) => `${s} sa ${d} dk`,
} : {
  aralik: (a, b, mum, islem) => `The recording runs from ${a} to ${b} (Türkiye time, UTC+3). It holds ${mum} one-minute candles built from ${islem} trades. This is not live data.`,
  kayit: (a, b) => `${a} – ${b}`,
  hiz: "trades/min",
  ariza: "25 December outage",
  mum: (dilim) => `Each candle covers ${dilim}`,
  dk: "minutes", sa: "hours", gun: "day",
  o: "Open", h: "High", l: "Low", c: "Close",
  oynaklik: "Typical one-minute change",
  ortanca: "median", gunluk: (n) => `${n} ${n === 1 ? "day" : "days"} of data`,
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
    if (b <= bas || a >= son) continue;
    const x1 = x(Math.max(a, bas));
    ekle(c.svg, "rect", { x: x1, y: c.ust, width: Math.max(1, x(Math.min(b, son)) - x1), height: c.alt - c.ust, fill: dolgu });
  }
}

function arizaCiz(c, x, bas, son) {
  if (ARIZA < bas || ARIZA > son) return;
  const yer = x(ARIZA);
  const solda = yer > (c.sol + c.sag) / 2;
  ekle(c.svg, "line", { class: "ariza-iz", x1: yer, x2: yer, y1: c.ust - 18, y2: c.alt });
  ekle(c.svg, "text", { class: "ariza-ad", x: yer + (solda ? -8 : 8), y: c.ust - 5, "text-anchor": solda ? "end" : "start" }, METIN.ariza);
}

const arada = (a, b) => veri.bosluklar.some(([s, e]) => s < b && e > a);

function izCiz(c, noktalar, x, y, adim) {
  let yol = "";
  noktalar.forEach((n, i) => {
    const o = noktalar[i - 1];
    const kopuk = !o || n.t - o.t > adim || arada(o.t + adim / 2, n.t + adim / 2);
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

const kutular = Object.fromEntries(["serit", "mum", "oynaklik", "saat"].map((id) => [id, document.getElementById(id)]));
const okumalar = Object.fromEntries(Object.keys(kutular).map((id) => [id, document.getElementById(`${id}-okuma`)]));
const secim = document.getElementById("secim");
let veri;
let cizildi = false;

function seritCiz() {
  const dar = kutular.serit.clientWidth < 700;
  const c = tuval(kutular.serit, dar ? 46 : 64, dar ? 10 : 24, 34, 30);
  const { baslangic: bas, bitis: son } = veri;
  const toplam = new Map();
  for (const satirlar of Object.values(veri.semboller)) {
    for (const s of satirlar) toplam.set(s[0], (toplam.get(s[0]) ?? 0) + s[5]);
  }
  const noktalar = veri.acik.map(([t, dk]) => ({ t, v: (toplam.get(t) ?? 0) / dk }));
  const ust = Math.max(...noktalar.map((n) => n.v)) * 1.05;
  const x = (t) => c.sol + ((t - bas) / (son - bas)) * (c.sag - c.sol);
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  dikeyEksen(c, y, 0, ust, 4, sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  const iz = izCiz(c, noktalar, x, y, DILIM);
  arizaCiz(c, x, bas, son);
  imlecKur(c, noktalar.map((n) => ({ x: x(n.t + DILIM / 2), metin: `${anYaz(n.t)}: ${sayi(n.v)} ${METIN.hiz}` })), okumalar.serit, METIN.kayit(gunUzun(bas), gunUzun(son - 60)));

  if (cizildi || hareketAz()) return;
  cizildi = true;
  const maske = ekle(c.svg, "clipPath", { id: "serit-maske" });
  const kapak = ekle(maske, "rect", { x: 0, y: 0, width: 0, height: c.boy });
  iz.setAttribute("clip-path", "url(#serit-maske)");
  const kalem = ekle(c.svg, "line", { class: "imlec", y1: c.ust, y2: c.alt });
  const ilk = performance.now();
  const kare = (an) => {
    const oran = Math.min(1, Math.max(0, an - ilk) / 2600);
    const yer = c.sol + oran * (c.sag - c.sol);
    kapak.setAttribute("width", yer + 2);
    kalem.setAttribute("x1", yer);
    kalem.setAttribute("x2", yer);
    if (oran < 1) return requestAnimationFrame(kare);
    iz.removeAttribute("clip-path");
    kalem.remove();
  };
  requestAnimationFrame(kare);
}

function secilenAralik() {
  const gun = Number(new FormData(secim).get("gun"));
  const bas = gun ? Math.max(veri.baslangic, gunBasi(veri.bitis - 60) - (gun - 1) * GUN) : veri.baslangic;
  const satirlar = veri.semboller[new FormData(secim).get("sembol")] ?? [];
  return { bas, son: veri.bitis, satirlar: satirlar.filter((s) => s[0] + DILIM > bas) };
}

function dilimYaz(adim) {
  if (adim < SAAT) return `${adim / 60} ${METIN.dk}`;
  if (adim === GUN) return `1 ${METIN.gun}`;
  if (adim === SAAT && !tr) return "1 hour";
  return `${adim / SAAT} ${METIN.sa}`;
}

function mumCiz() {
  const { bas, son, satirlar } = secilenAralik();
  if (!satirlar.length) return bosGoster(kutular.mum, okumalar.mum);
  const c = tuval(kutular.mum, 66, 10, 30, 30);
  const x = (t) => c.sol + ((t - bas) / (son - bas)) * (c.sag - c.sol);
  const piksel = (c.sag - c.sol) / (son - bas);
  const adim = [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400].find((a) => a * piksel >= 7) ?? GUN;
  const mumlar = new Map();
  for (const [t, o, h, l, k] of satirlar) {
    const a = hizala(t, adim);
    const m = mumlar.get(a);
    if (!m) mumlar.set(a, { t: a, o, h, l, c: k });
    else { m.h = Math.max(m.h, h); m.l = Math.min(m.l, l); m.c = k; }
  }
  const liste = [...mumlar.values()];
  let alt = Math.min(...liste.map((m) => m.l));
  let ust = Math.max(...liste.map((m) => m.h));
  const pay = (ust - alt || ust * 0.001) * 0.05;
  alt -= pay;
  ust += pay;
  const y = (v) => c.alt - ((v - alt) / (ust - alt)) * (c.alt - c.ust);
  const hane = esikler(alt, ust, 5).hane;
  dikeyEksen(c, y, alt, ust, 5, sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  arizaCiz(c, x, bas, son);
  const govde = Math.max(3, Math.min(14, adim * piksel - 3));
  const noktalar = liste.map((m) => {
    const orta = Math.min(c.sag - govde / 2 - 1, Math.max(c.sol + govde / 2 + 1, x(m.t + adim / 2)));
    ekle(c.svg, "line", { class: "fitil", x1: orta, x2: orta, y1: y(m.h), y2: y(m.l) });
    ekle(c.svg, "rect", { class: m.c >= m.o ? "artis" : "dusus", x: orta - govde / 2, y: y(Math.max(m.o, m.c)), width: govde, height: Math.max(1, Math.abs(y(m.o) - y(m.c))) });
    const f = (v) => sayi(v, Math.max(hane, m.h < 100 ? 3 : 0));
    return { x: orta, metin: `${anYaz(m.t)}: ${METIN.o} ${f(m.o)}, ${METIN.h} ${f(m.h)}, ${METIN.l} ${f(m.l)}, ${METIN.c} ${f(m.c)}` };
  });
  imlecKur(c, noktalar, okumalar.mum, METIN.mum(dilimYaz(adim)));
}

function oynaklikCiz() {
  const { bas, son, satirlar } = secilenAralik();
  const saatler = new Map();
  for (const s of satirlar) {
    const t = hizala(s[0], SAAT);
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
  izCiz(c, noktalar, x, y, SAAT);
  const kenar = (t) => Math.min(c.sag - 3, Math.max(c.sol + 3, x(t + SAAT / 2)));
  const r = x(bas + SAAT) - x(bas) < 2.5 ? 0.9 : 2.4;
  for (const n of noktalar) ekle(c.svg, "circle", { class: "nokta", cx: kenar(n.t), cy: y(n.v), r });
  imlecKur(c, noktalar.map((n) => ({ x: kenar(n.t), metin: `${anYaz(n.t)}: ${yuzde(n.v)}` })), okumalar.oynaklik, METIN.oynaklik);
}

function ortanca(liste) {
  const s = [...liste].sort((a, b) => a - b);
  const o = s.length >> 1;
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}

function saatCiz() {
  const sembol = new FormData(secim).get("sembol");
  const islem = new Map((veri.semboller[sembol] ?? []).map((s) => [s[0], s[5]]));
  const saatler = new Map();
  for (const [t, dk] of veri.acik) {
    const a = hizala(t, SAAT);
    const k = saatler.get(a) ?? { n: 0, dk: 0 };
    k.n += islem.get(t) ?? 0;
    k.dk += dk;
    saatler.set(a, k);
  }
  const gunler = Array.from({ length: 24 }, () => []);
  for (const [t, k] of saatler) {
    if (k.dk >= EN_AZ_OLCUM) gunler[((t + FARK) % GUN) / SAAT].push(k.n / k.dk);
  }
  const c = tuval(kutular.saat, 66, 10, 14, 48);
  const ust = Math.max(...gunler.flat(), 0.1) * 1.06;
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  const en = (c.sag - c.sol) / 24;
  const dolgu = taramaTanimi(c);
  dikeyEksen(c, y, 0, ust, 4, sayi);
  const hane = ust < 10 ? 1 : 0;
  const noktalar = gunler.map((liste, s) => {
    const sol = c.sol + s * en;
    const orta = sol + en / 2;
    const ad = String(s).padStart(2, "0");
    if (s % 3 === 0) ekle(c.svg, "text", { x: orta, y: c.alt + 19, "text-anchor": "middle" }, ad);
    const saatAd = `${ad}:00–${String((s + 1) % 24).padStart(2, "0")}:00`;
    if (!liste.length) {
      ekle(c.svg, "rect", { x: sol, y: c.ust, width: en, height: c.alt - c.ust, fill: dolgu });
      return { x: orta, metin: `${saatAd}: ${METIN.veriYok}` };
    }
    for (const v of liste) ekle(c.svg, "circle", { class: "gun", cx: orta, cy: y(v), r: Math.min(5, en / 3) });
    if (liste.length < EN_AZ_GUN) return { x: orta, metin: `${saatAd}: ${METIN.gunluk(liste.length)}, ${METIN.azGun}` };
    const m = ortanca(liste);
    ekle(c.svg, "line", { class: "ortanca", x1: sol + 3, x2: sol + en - 3, y1: y(m), y2: y(m) });
    return { x: orta, metin: `${saatAd}: ${METIN.ortanca} ${sayi(m, hane)} ${METIN.hiz}, ${METIN.gunluk(liste.length)}` };
  });
  ekle(c.svg, "text", { x: (c.sol + c.sag) / 2, y: c.alt + 39, "text-anchor": "middle" }, METIN.saatler);
  imlecKur(c, noktalar, okumalar.saat, tr ? "Dakikadaki işlem sayısı" : "Trades per minute");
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
  mumCiz();
  oynaklikCiz();
  saatCiz();
}

function adresiOku() {
  const p = new URLSearchParams(location.search);
  for (const ad of ["sembol", "gun"]) {
    const kutu = [...secim.elements[ad]].find((e) => e.value === p.get(ad));
    if (kutu) kutu.checked = true;
  }
}

async function basla() {
  try {
    const yanit = await fetch(new URL("../veri/piyasa.json", import.meta.url));
    if (!yanit.ok) throw new Error(yanit.status);
    veri = await yanit.json();
  } catch {
    document.getElementById("aralik").textContent = METIN.hata;
    okumalar.serit.textContent = METIN.hata;
    return;
  }
  for (const e of document.querySelectorAll("[data-ornek]")) e.hidden = !veri.ornek;
  document.getElementById("aralik").textContent = METIN.aralik(gunUzun(veri.baslangic), gunUzun(veri.bitis - 60), sayi(veri.mum_sayisi), sayi(veri.islem_sayisi));
  adresiOku();
  tabloYaz();
  await document.fonts.ready;
  seritCiz();
  secimeGoreCiz();

  secim.addEventListener("change", () => {
    const p = new URLSearchParams(new FormData(secim));
    history.replaceState(null, "", `?${p}${location.hash}`);
    secimeGoreCiz();
  });
  secim.addEventListener("submit", (e) => e.preventDefault());

  let en = innerWidth;
  let bekle;
  addEventListener("resize", () => {
    if (innerWidth === en) return;
    en = innerWidth;
    clearTimeout(bekle);
    bekle = setTimeout(() => {
      seritCiz();
      secimeGoreCiz();
    }, 120);
  });
}

basla();
