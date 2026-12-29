import { DILIM, EN_AZ_GUN, EN_AZ_OLCUM, FARK, GENIS, GUN, METIN, SAAT, anUzun, anYaz, birimi, bosGoster, bosluklariCiz, bul, buyukSayi, ciftAdi, cizgiAdimi, dikeyEksen, dilimYaz, dilimle, ekle, fiyatYaz, gunBasi, gunKisa, gunKodu, gunUzun, hareketAz, hizala, ikiHane, imlecKur, imlecler, isaretli, izCiz, kesit, kodGun, ortanca, sadeAd, sayi, taramaTanimi, tr, tuval, veri, veriKoy, yerel, yorumKoy, yuzde, zamanEkseni, zamanOlcegi } from "./ortak.js";
import { takvimKur } from "./takvim.js";
import { ciftler, kiyasCiz, kiyasSecimiKur, korelasyonYaz, ozetYaz } from "./metrik.js";

const kutular = Object.fromEntries(["mum", "oynaklik", "saat"].map((id) => [id, bul(id)]));
const okumalar = Object.fromEntries(["mum", "oynaklik", "saat"].map((id) => [id, bul(`${id}-okuma`)]));
const secim = bul("secim");
const zaman = bul("zaman");
const oynat = bul("kayit-oynat");
const kartlar = [...document.querySelectorAll("#kartlar li")].map((li) => ({
  li,
  sembol: li.dataset.sembol,
  dugme: li.querySelector("button"),
  fiyat: li.querySelector(".kart-fiyat span"),
  birim: li.querySelector(".kart-fiyat small"),
  degisim: li.querySelector(".kart-degisim strong"),
  beri: li.querySelector(".kart-degisim span"),
  cizim: li.querySelector(".cizim"),
  hacim: li.querySelector(".kart-hacim b"),
}));
let aralik = null;
let takvim;
let kiyasSecili;
let anlar = [];
let konum = 0;
let kare = 0;
let sonKare = 0;
let hiz = 9;
let ilkSira = 0;
let oynatBas = 0;

function anlariHazirla() {
  const satir = Object.fromEntries(kartlar.map(({ sembol }) => [sembol, new Map((veri.semboller[sembol] ?? []).map((x) => [x[0], x]))]));
  const acik = new Map(veri.acik);
  const son = Object.fromEntries(kartlar.map(({ sembol }) => [sembol, { fiyat: null, hacim: 0 }]));
  for (let t = Math.floor(veri.baslangic / DILIM) * DILIM; t < veri.bitis; t += DILIM) {
    const dk = acik.get(t) ?? 0;
    const an = { t, dk, toplam: 0, semboller: {} };
    for (const { sembol } of kartlar) {
      const s = satir[sembol].get(t);
      if (s) {
        son[sembol] = { fiyat: s[4], hacim: son[sembol].hacim + s[9] };
        an.toplam += s[5] / dk;
      }
      an.semboller[sembol] = son[sembol];
    }
    anlar.push(an);
  }
  zaman.max = anlar.length - 1;
  for (const e of oynatSure()) e.disabled = e.value !== "tumu" && Number(e.value) * GUN > veri.bitis - veri.baslangic + SAAT;
  oynatDonemi();
}

const oynatSure = () => bul("oynat-sure").querySelectorAll("input");

function oynatDonemi() {
  const { value } = [...oynatSure()].find((e) => e.checked);
  oynatBas = value === "tumu" ? veri.baslangic : Math.max(veri.baslangic, veri.bitis - Number(value) * GUN);
  ilkSira = Math.max(0, Math.floor((oynatBas - anlar[0].t) / DILIM));
  zaman.min = ilkSira;
  konum = anlar.length - 1;
  hiz = (anlar.length - ilkSira) / Math.min(30, 10 + (veri.bitis - oynatBas) / GUN);
}

function kartCiz(k) {
  const bas = oynatBas;
  const son = veri.bitis;
  const { satirlar, basi } = kesit(k.sembol, bas, son);
  k.li.hidden = !satirlar.length;
  if (!satirlar.length) return;
  k.basi = basi.v;
  k.birim.textContent = birimi(k.sembol);
  k.beri.textContent = METIN.beri(gunKisa(bas));
  const c = tuval(k.cizim, 2, 8, 10, 10);
  const x = zamanOlcegi(c, bas, son);
  const adim = cizgiAdimi(x, bas, son);
  const liste = dilimle(satirlar, adim).map((m) => ({ t: m.t, v: m.c }));
  const degerler = [basi.v, ...liste.map((m) => m.v)];
  const alt = Math.min(...degerler);
  const ust = Math.max(...degerler);
  const y = (v) => c.alt - ((v - alt) / (ust - alt || 1)) * (c.alt - c.ust);
  bosluklariCiz(c, x, bas, son);
  ekle(c.svg, "line", { class: "baslangic", x1: c.sol, x2: c.sag, y1: y(basi.v), y2: y(basi.v) });
  const kirp = ekle(ekle(c.svg, "defs"), "clipPath", { id: `kirp-${k.sembol}` });
  k.perde = ekle(kirp, "rect", { x: 0, y: 0, width: 0, height: c.boy });
  const iz = ekle(c.svg, "g", { "clip-path": `url(#kirp-${k.sembol})` });
  izCiz({ ...c, svg: iz }, liste, x, y, adim, { sinif: "iz yonlu", bag: true });
  k.nokta = ekle(c.svg, "circle", { class: "uc-nokta", r: 4.5 });
  k.x = x;
  k.noktalar = [{ x: x(Math.max(bas, basi.t)), y: y(basi.v) }, ...liste.map((m) => ({ x: x.orta(m.t, adim), y: y(m.v) }))];
}

function kartlariCiz() {
  for (const k of kartlar) kartCiz(k);
  goster(konum);
}

function kartGoster(k, sira, t) {
  const an = anlar[sira].semboller[k.sembol];
  const degisim = an.fiyat === null ? null : an.fiyat / k.basi - 1;
  k.li.dataset.yon = degisim < 0 ? "dustu" : "artti";
  k.fiyat.textContent = an.fiyat === null ? "–" : fiyatYaz(an.fiyat);
  k.degisim.textContent = degisim === null ? "–" : `${degisim < 0 ? "▼" : "▲"} ${isaretli(degisim)}`;
  const once = sira + 1 - GUN / DILIM;
  const hacim = once < 0 ? NaN : an.hacim - (anlar[once - 1]?.semboller[k.sembol].hacim ?? 0);
  k.hacim.textContent = Number.isNaN(hacim) ? "–" : `${buyukSayi(hacim)} ${birimi(k.sembol)}`;
  const n = k.noktalar;
  const yer = sira === anlar.length - 1 ? n.at(-1).x : Math.max(n[0].x, Math.min(n.at(-1).x, k.x(t)));
  const i = Math.max(1, n.findIndex((p) => p.x >= yer));
  const [a, b] = [n[i - 1], n[i]];
  k.perde.setAttribute("width", yer);
  k.nokta.setAttribute("cx", yer);
  k.nokta.setAttribute("cy", a.y + (b.y - a.y) * (b.x > a.x ? (yer - a.x) / (b.x - a.x) : 1));
}

function goster(yeni) {
  konum = Math.max(ilkSira, Math.min(anlar.length - 1, yeni));
  const sira = Math.floor(konum);
  const an = anlar[sira];
  zaman.value = sira;
  const ad = anUzun(an.t);
  bul("an").textContent = ad;
  bul("uyku").textContent = an.dk ? "" : METIN.uykuda;
  bul("kartlar").classList.toggle("uyuyor", !an.dk);
  const dolu = kartlar.filter((k) => !k.li.hidden);
  for (const k of dolu) kartGoster(k, sira, an.t + (konum % 1) * DILIM);
  zaman.setAttribute("aria-valuetext", [ad, ...(an.dk ? [] : [METIN.veriYok]), ...dolu.map((k) => `${ciftAdi(k.sembol)} ${k.fiyat.textContent}`)].join(", "));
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
    if (konum >= anlar.length - 1) konum = ilkSira;
    oynat.textContent = oynat.dataset.durdur;
    sonKare = performance.now();
    kare = requestAnimationFrame(ilerle);
  });
  bul("oynat-sure").addEventListener("change", () => {
    dur();
    oynatDonemi();
    kartlariCiz();
  });
  zaman.addEventListener("input", () => {
    dur();
    goster(Number(zaman.value));
  });
  for (const k of kartlar) {
    k.dugme.addEventListener("click", () => {
      dur();
      const secili = [...secim.elements.sembol].find((e) => e.value === k.sembol);
      secili.checked = true;
      adresiYaz();
      secimeGoreCiz();
      secim.scrollIntoView({ behavior: hareketAz() ? "auto" : "smooth" });
      secili.focus({ preventScroll: true });
    });
  }
  bul("gune-git").addEventListener("click", () => {
    dur();
    const gun = gunKodu(gunBasi(anlar[Math.floor(konum)].t));
    aralikSec({ bas: gun, bit: gun });
    bul("veri").scrollIntoView({ behavior: hareketAz() ? "auto" : "smooth" });
    bul("tarih-ac").focus({ preventScroll: true });
  });
}

function donemBul(sure = secim.elements.sure.value) {
  if (aralik) {
    const bas = kodGun(aralik.bas);
    const son = kodGun(aralik.bit) + GUN;
    return { bas, son, ad: aralik.bas === aralik.bit ? gunUzun(bas) : `${gunUzun(bas)} – ${gunUzun(son - GUN)}` };
  }
  return { bas: sure === "tumu" ? veri.baslangic : Math.max(veri.baslangic, veri.bitis - sure * GUN), son: veri.bitis, ad: METIN.donem[sure] };
}

const seciliCift = () => secim.elements.sembol.value;

function secilenAralik() {
  const { bas, son } = donemBul();
  return { bas, son, satirlar: kesit(seciliCift(), bas, son).satirlar };
}

function donemleriYaz() {
  const uzunluk = (veri.bitis - veri.baslangic) / GUN;
  const saklanan = aralik;
  aralik = null;
  for (const e of secim.elements.sure) {
    const not = e.parentElement.querySelector("small");
    const gun = Number(e.value);
    e.disabled = e.value !== "tumu" && gun > uzunluk + 1 / 24;
    e.parentElement.title = e.disabled ? METIN.kilitNot : "";
    if (e.disabled) {
      not.textContent = METIN.kilit(sayi(Math.min(gun - 1, Math.round(uzunluk))), gun);
      continue;
    }
    const { bas, son } = donemBul(e.value);
    const { degisim } = kesit(seciliCift(), bas, son);
    not.textContent = degisim === null ? "–" : isaretli(degisim);
    not.className = degisim === null ? "" : degisim < 0 ? "dustu" : "artti";
  }
  aralik = saklanan;
}

function basligiYaz(fiyat, degisim, alt) {
  bul("fiyat-deger").textContent = fiyat === null ? "–" : fiyatYaz(fiyat);
  bul("fiyat-birim").textContent = birimi(seciliCift());
  const d = bul("fiyat-degisim");
  d.textContent = degisim === null ? "" : `${degisim < 0 ? "▼" : "▲"} ${isaretli(degisim)}`;
  d.className = degisim < 0 ? "dustu" : "artti";
  bul("fiyat-alt").textContent = alt;
}

function hacimCiz(c, liste, x, adim, taban, birim) {
  const enCok = Math.max(...liste.map((m) => m.hacim), 1);
  const boy = c.alt - taban - 26;
  ekle(c.svg, "text", { class: "hacim-yazi", x: c.sol + 4, y: taban + 19 }, `${METIN.hacimAd}, ${METIN.enCokHacim(`${buyukSayi(enCok)} ${birim}`)}`);
  for (const m of liste) {
    const sol = x(m.t);
    const en = x(m.t + adim) - sol;
    const ara = en > 6 ? 2 : en > 2.5 ? 1 : 0.4;
    const h = Math.max(1, (m.hacim / enCok) * boy);
    ekle(c.svg, "rect", { class: "hacim", x: sol + ara / 2, y: c.alt - h, width: Math.max(0.6, en - ara), height: h });
  }
}

function fiyatCiz() {
  const tur = secim.elements.grafik.value;
  const { bas, son, ad } = donemBul();
  const sembol = seciliCift();
  const { satirlar, basi, degisim } = kesit(sembol, bas, son);
  bul("cift-ad").textContent = ciftAdi(sembol);
  bul("cift-tanim").textContent = METIN.tanim[sembol] ?? "";
  const bosluklu = veri.bosluklar.some(([a, b]) => b > bas && a < son);
  bul("mum-aciklama").textContent = METIN.notlar[tur]
    + (bosluklu && tur === "cizgi" ? METIN.kopuk : "")
    + (bosluklu && son - bas > GENIS ? METIN.genis : "");
  if (!satirlar.length) {
    basligiYaz(null, null, ad);
    return bosGoster(kutular.mum, okumalar.mum);
  }
  const buyuk = bul("buyut-kutu").open;
  const cizgili = tur === "cizgi";
  const eksenli = buyuk || !cizgili;
  const c = tuval(kutular.mum, eksenli ? 66 : 14, 16, 26, 30);
  const x = zamanOlcegi(c, bas, son);
  let adim = cizgiAdimi(x, bas, son, cizgili ? 2.5 : 7);
  if (tur === "degisim") adim = x.kalan > 2 * GUN ? GUN : SAAT;
  let liste = dilimle(satirlar, adim);
  if (tur === "degisim") {
    const kapanis = new Map(dilimle(veri.semboller[sembol], adim).map((m) => [m.t, m.c]));
    liste = liste.filter((m) => kapanis.has(m.t - adim)).map((m) => ({ ...m, v: m.c / kapanis.get(m.t - adim) - 1 }));
  } else if (tur === "islem") liste = liste.filter((m) => m.dk).map((m) => ({ ...m, v: m.islem / m.dk }));
  else liste = liste.map((m) => ({ ...m, v: m.c }));
  const sakin = () => basligiYaz(satirlar.at(-1)[4], degisim, `${ad}, ${METIN.gore(anYaz(basi.t), fiyatYaz(basi.v))}`);
  sakin();
  if (!liste.length) return bosGoster(kutular.mum, okumalar.mum);

  const hacimli = (cizgili || tur === "mum") && satirlar.every((s) => s[9] !== undefined);
  const taban = c.alt - (hacimli ? Math.round((c.alt - c.ust) * 0.26) : 0);
  let alt = Math.min(...liste.map((m) => (tur === "mum" ? m.l : m.v)));
  let ust = Math.max(...liste.map((m) => (tur === "mum" ? m.h : m.v)));
  if (tur === "islem" || tur === "degisim") {
    alt = Math.min(0, alt);
    ust = Math.max(0, ust);
  } else {
    alt = Math.min(alt, basi.v);
    ust = Math.max(ust, basi.v);
  }
  const pay = (ust - alt || Math.abs(ust) * 0.001 || 1) * 0.06;
  if (alt !== 0) alt -= pay;
  if (ust !== 0) ust += pay;
  if (alt === ust) {
    ust = pay;
    if (tur === "degisim") alt = -pay;
  }
  const y = (v) => taban - ((v - alt) / (ust - alt)) * (taban - c.ust);
  if (eksenli) dikeyEksen(c, y, alt, ust, 5, tur === "degisim" ? (v, h) => yuzde(v, Math.max(0, h - 2)) : sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son, true);
  if (hacimli) bul("mum-aciklama").textContent += METIN.hacimNot;
  if (x.daralan.length) bul("mum-aciklama").textContent += METIN.dar + (x.yazili ? METIN.darSure : "");
  kutular.mum.dataset.yon = degisim < 0 ? "dustu" : "artti";

  const en = Math.max(3, Math.min(tur === "mum" ? 14 : 34, adim * x.piksel - 3));
  const orta = (m) => Math.min(c.sag - (cizgili ? 0 : en / 2 + 1), Math.max(c.sol + (cizgili ? 0 : en / 2 + 1), x.orta(m.t, adim)));
  if (hacimli) hacimCiz(c, liste, x, adim, taban, birimi(sembol));
  if (cizgili) {
    izCiz(c, liste, x, y, adim, { sinif: "iz yonlu", bag: true });
    const ucu = liste.at(-1);
    ekle(c.svg, "circle", { class: "uc-nokta", cx: x.orta(ucu.t, adim), cy: y(ucu.v), r: 5 });
  }
  if (tur === "degisim") ekle(c.svg, "line", { class: "sifir", x1: c.sol, x2: c.sag, y1: y(0), y2: y(0) });
  const an = (t) => (adim >= GUN ? gunKisa(t) : anYaz(t));
  const noktalar = liste.map((m) => {
    const ox = orta(m);
    const n = { x: ox, y: cizgili || tur === "mum" ? y(m.c) : null, t: m.t, c: m.c };
    if (tur === "mum") {
      const renk = m.c >= m.o ? "artis" : "dusus";
      ekle(c.svg, "line", { class: `fitil ${renk}`, x1: ox, x2: ox, y1: y(m.h), y2: y(m.l) });
      ekle(c.svg, "rect", { class: renk, x: ox - en / 2, y: y(Math.max(m.o, m.c)), width: en, height: Math.max(1, Math.abs(y(m.o) - y(m.c))) });
      n.metin = `${an(m.t)}: ${METIN.o} ${fiyatYaz(m.o)}, ${METIN.h} ${fiyatYaz(m.h)}, ${METIN.l} ${fiyatYaz(m.l)}, ${METIN.c} ${fiyatYaz(m.c)}`;
    } else if (cizgili) n.metin = `${an(m.t)}: ${fiyatYaz(m.v)}`;
    else {
      ekle(c.svg, "rect", { class: tur === "islem" ? "sutun" : m.v < 0 ? "sutun dustu" : "sutun artti", x: ox - en / 2, y: Math.min(y(0), y(m.v)), width: en, height: Math.max(1, Math.abs(y(0) - y(m.v))), rx: 2 });
      n.metin = tur === "degisim" ? `${an(m.t)}: ${isaretli(m.v)}` : `${an(m.t)}: ${sayi(m.v, m.v < 10 ? 1 : 0)} ${METIN.hiz}`;
    }
    if (hacimli) n.metin += `, ${METIN.hacimAd.toLocaleLowerCase(yerel)} ${buyukSayi(m.hacim)} ${birimi(sembol)}`;
    return n;
  });
  if (cizgili || tur === "mum") {
    const yer = y(basi.v);
    ekle(c.svg, "line", { class: "baslangic", x1: c.sol, x2: c.sag, y1: yer, y2: yer });
    const cip = ekle(c.svg, "g", { class: "cip" });
    const yazi = ekle(cip, "text", { x: c.sol + 14, y: yer - 12 }, fiyatYaz(basi.v));
    const k = yazi.getBBox();
    cip.prepend(ekle(cip, "rect", { x: k.x - 9, y: k.y - 4, width: k.width + 18, height: k.height + 8, rx: 8 }));
  }
  dokunmaKur(c, noktalar, basi, an, sakin, `${METIN.her[tur](dilimYaz(adim))}. ${METIN.ipucu}`);
}

let dokunma;

function dokunmaKur(c, noktalar, basi, an, sakin, bosMetin) {
  const kutu = kutular.mum;
  const okuma = okumalar.mum;
  imlecKur(c, noktalar, okuma, bosMetin);
  imlecler.get(kutu).abort();
  dokunma?.abort();
  dokunma = new AbortController();
  imlecler.set(kutu, dokunma);
  const secenek = { signal: dokunma.signal };
  const katman = ekle(c.svg, "g", { class: "secilen", visibility: "hidden" });
  const golge = ekle(katman, "rect", { y: c.ust, height: c.alt - c.ust });
  const cizgiler = [0, 1].map(() => ekle(katman, "line", { y1: c.ust, y2: c.alt }));
  const uclar = [0, 1].map(() => ekle(katman, "circle", { r: 5 }));
  let capa = null;
  let sira = -1;
  let basili = false;

  const ciz = (i) => {
    sira = Math.max(0, Math.min(noktalar.length - 1, i));
    const cift = capa !== null && capa !== sira;
    const [a, b] = cift ? [capa, sira].sort((p, q) => p - q).map((s) => noktalar[s]) : [noktalar[sira], noktalar[sira]];
    katman.setAttribute("visibility", "visible");
    golge.setAttribute("x", a.x);
    golge.setAttribute("width", b.x - a.x);
    [a, b].forEach((n, s) => {
      cizgiler[s].setAttribute("x1", n.x);
      cizgiler[s].setAttribute("x2", n.x);
      uclar[s].setAttribute("cx", n.x);
      uclar[s].setAttribute("cy", n.y ?? c.alt);
    });
    const d = b.c / (cift ? a.c : basi.v) - 1;
    basligiYaz(b.c, d, cift ? METIN.arasi(an(a.t), an(b.t), fiyatYaz(a.c), fiyatYaz(b.c)) : an(b.t));
    okuma.textContent = b.metin;
    kutu.setAttribute("aria-valuenow", sira + 1);
    kutu.setAttribute("aria-valuetext", cift ? `${an(a.t)} – ${an(b.t)}: ${isaretli(d)}` : `${b.metin}, ${isaretli(d)}`);
  };
  const birak = () => {
    capa = null;
    katman.setAttribute("visibility", "hidden");
    okuma.textContent = bosMetin;
    sakin();
  };
  const enYakin = (e) => {
    const px = e.clientX - kutu.getBoundingClientRect().left;
    return noktalar.reduce((y, n, i) => (Math.abs(n.x - px) < Math.abs(noktalar[y].x - px) ? i : y), 0);
  };
  kutu.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    kutu.setPointerCapture(e.pointerId);
    basili = true;
    capa = enYakin(e);
    ciz(capa);
  }, secenek);
  kutu.addEventListener("pointermove", (e) => {
    if (basili || (e.pointerType === "mouse" && capa === null)) ciz(enYakin(e));
  }, secenek);
  const kalk = () => {
    basili = false;
    if (capa === sira) capa = null;
  };
  kutu.addEventListener("pointerup", kalk, secenek);
  kutu.addEventListener("pointercancel", kalk, secenek);
  kutu.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !basili && capa === null) birak(); }, secenek);
  kutu.addEventListener("blur", birak, secenek);
  kutu.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sira >= 0 && katman.getAttribute("visibility") === "visible") {
      e.preventDefault();
      sira = -1;
      return birak();
    }
    const git = { ArrowRight: sira + 1, ArrowUp: sira + 1, ArrowLeft: sira - 1, ArrowDown: sira - 1, PageUp: sira + 12, PageDown: sira - 12, Home: 0, End: noktalar.length - 1 }[e.key];
    if (git === undefined) return;
    e.preventDefault();
    if (!e.shiftKey) capa = null;
    else if (capa === null) capa = Math.max(0, sira);
    ciz(git);
  }, secenek);
}

function buyutmeKur() {
  const dugme = bul("buyut");
  const kutu = bul("buyut-kutu");
  const yer = secim.parentElement;
  const kapat = () => {
    yer.prepend(secim);
    dugme.setAttribute("aria-label", dugme.dataset.ac);
    fiyatCiz();
    dugme.focus({ preventScroll: true });
  };
  dugme.addEventListener("click", () => {
    if (kutu.open) return kutu.close();
    kutu.append(secim);
    kutu.showModal();
    dugme.setAttribute("aria-label", dugme.dataset.kapat);
    fiyatCiz();
    dugme.focus();
  });
  kutu.addEventListener("close", kapat);
}

function tipikDegisim(satirlar) {
  const n = satirlar.reduce((t, s) => t + s[8], 0);
  return n < EN_AZ_OLCUM ? null : Math.sqrt(satirlar.reduce((t, s) => t + s[7], 0) / n) * 1e-4;
}

function oynaklikYorumla(bas, son, adim, noktalar) {
  const sembol = seciliCift();
  const sira = ciftler().map((s) => ({ s, v: tipikDegisim(kesit(s, bas, son).satirlar) })).filter((c) => c.v).sort((a, b) => b.v - a.v);
  const secili = sira.find((c) => c.s === sembol);
  if (!secili) return yorumKoy("oynaklik-yorum", []);
  const cumleler = [METIN.oynadi(sadeAd(sembol), yuzde(secili.v, 3), `${ikiHane(secili.v * kesit(sembol, bas, son).satirlar.at(-1)[4])} ${birimi(sembol)}`)];
  if (noktalar.length > 2) {
    const dizi = [...noktalar].sort((a, b) => b.v - a.v);
    const an = (t) => (adim === GUN ? gunKisa(t) : anYaz(t));
    const uc = dizi.at(-1);
    cumleler.push(METIN.oynakUc(adim === GUN, an(dizi[0].t), yuzde(dizi[0].v, 3), an(uc.t), yuzde(uc.v, 3)));
  }
  if (sira.length > 1) cumleler.push(METIN.oynakSira(sira.map((c) => `${sadeAd(c.s)} ${yuzde(c.v, 3)}`).join(", "), sadeAd(sira[0].s), sira[0].v / sira.at(-1).v < 1.2 ? "" : sayi(sira[0].v / sira.at(-1).v, 1), sadeAd(sira.at(-1).s)));
  if (METIN.zemin[sembol]) cumleler.push(METIN.zemin[sembol]);
  yorumKoy("oynaklik-yorum", cumleler);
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
  oynaklikYorumla(bas, son, adim, noktalar);
  if (!noktalar.length) return bosGoster(kutular.oynaklik, okumalar.oynaklik);
  const c = tuval(kutular.oynaklik, 66, 10, 14, 30);
  const x = zamanOlcegi(c, bas, son);
  const ust = Math.max(...noktalar.map((n) => n.v), 1e-7) * 1.08;
  const y = (v) => c.alt - (v / ust) * (c.alt - c.ust);
  dikeyEksen(c, y, 0, ust, 4, (v, hane) => yuzde(v, Math.max(0, hane - 2)));
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  izCiz(c, noktalar, x, y, adim);
  const kenar = (t) => Math.min(c.sag - 3, Math.max(c.sol + 3, x.orta(t, adim)));
  const r = adim * x.piksel < 2.5 ? 0.9 : 2.4;
  for (const n of noktalar) ekle(c.svg, "circle", { class: "nokta", cx: kenar(n.t), cy: y(n.v), r });
  imlecKur(c, noktalar.map((n) => ({ x: kenar(n.t), metin: `${adim === GUN ? gunKisa(n.t) : anYaz(n.t)}: ${yuzde(n.v)}` })), okumalar.oynaklik, `${METIN.oynaklik}. ${METIN.her.cizgi(dilimYaz(adim))}`);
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
  const yeterli = saatler.filter((s) => s.m !== null).length;
  const gunSayisi = new Set(veri.acik.map(([t]) => gunBasi(t))).size;
  bul("yogunluk-sonuc").textContent = enIyi < 0 ? METIN.azVeri : yeterli < 12 ? METIN.azSaat(saatAdi(enIyi), sayi(saatler[enIyi].m), yeterli, gunSayisi) : METIN.sonuc(saatAdi(enIyi), sayi(saatler[enIyi].m), gunSayisi);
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

function metrikleriCiz() {
  const donem = donemBul();
  const secilen = kiyasSecili();
  kiyasCiz(donem, secilen);
  korelasyonYaz(donem, secilen);
}

function secimeGoreCiz() {
  donemleriYaz();
  fiyatCiz();
  oynaklikCiz();
  ozetYaz(donemBul(), seciliCift());
  metrikleriCiz();
}

function tarihiYaz() {
  const d = bul("tarih-ac");
  const kisa = (kod) => gunKisa(kodGun(kod));
  d.querySelector("span").textContent = !aralik ? METIN.tarihSec : aralik.bas === aralik.bit ? kisa(aralik.bas) : `${kisa(aralik.bas)} – ${kisa(aralik.bit)}`;
  d.classList.toggle("secili", Boolean(aralik));
  takvim.goster(aralik);
  if (aralik) for (const s of secim.elements.sure) s.checked = false;
}

function adresiYaz() {
  const p = new URLSearchParams({ sembol: seciliCift() });
  if (aralik) {
    p.set("bas", aralik.bas);
    p.set("bit", aralik.bit);
  } else p.set("sure", secim.elements.sure.value);
  p.set("grafik", secim.elements.grafik.value);
  const secilen = kiyasSecili();
  if (secilen.length < ciftler().length) p.set("kiyas", secilen.join("."));
  history.replaceState(null, "", `?${p}${location.hash}`);
}

function aralikSec(yeni) {
  aralik = yeni;
  tarihiYaz();
  adresiYaz();
  secimeGoreCiz();
}

function secimiKur() {
  const p = new URLSearchParams(location.search);
  takvim = takvimKur(aralikSec);
  kiyasSecili = kiyasSecimiKur(p.has("kiyas") ? p.get("kiyas").split(".") : null, () => {
    adresiYaz();
    metrikleriCiz();
  });
  donemleriYaz();
  const { sure, sembol, grafik } = secim.elements;
  for (const [ad, liste] of Object.entries({ sembol, sure, grafik })) {
    const e = [...liste].find((x) => x.value === p.get(ad) && !x.disabled);
    if (e) e.checked = true;
  }
  if (secim.querySelector("[name=sure]:checked")?.disabled) [...sure].find((x) => x.value === "tumu").checked = true;
  if (takvim.gecerli(p.get("bas")) && takvim.gecerli(p.get("bit")) && p.get("bas") <= p.get("bit")) aralik = { bas: p.get("bas"), bit: p.get("bit") };
  tarihiYaz();
  secim.addEventListener("change", (e) => {
    if (e.target.name === "sure") {
      aralik = null;
      tarihiYaz();
    }
    adresiYaz();
    secimeGoreCiz();
  });
  secim.addEventListener("submit", (e) => e.preventDefault());
  buyutmeKur();
}

async function basla() {
  bul("an").textContent = METIN.yukleniyor;
  let neden = METIN.hata;
  try {
    const yanit = await fetch(new URL("../veri/piyasa.json", import.meta.url));
    if (!yanit.ok) throw new Error(yanit.status);
    veriKoy(await yanit.json());
    if (!veri.acik?.length) {
      neden = METIN.kayitsiz;
      throw new Error(neden);
    }
  } catch {
    bul("aralik").textContent = neden;
    bul("uyku").textContent = neden;
    bul("an").textContent = "";
    bul("kartlar").hidden = true;
    for (const e of document.querySelectorAll("#kayit button, #kayit input, #veri input, #veri button")) e.disabled = true;
    return;
  }
  for (const e of document.querySelectorAll("[data-ornek]")) e.hidden = !veri.ornek;
  for (const e of document.querySelectorAll("[data-bosluk]")) e.hidden = !veri.bosluklar.length;
  bul("aralik").textContent = METIN.aralik(gunUzun(veri.baslangic), gunUzun(veri.bitis - 60), sayi(veri.mum_sayisi), sayi(veri.islem_sayisi));
  await document.fonts.ready;
  anlariHazirla();
  secimiKur();
  tabloYaz();
  kartlariCiz();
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
      kartlariCiz();
      secimeGoreCiz();
      saatCiz();
    }, 120);
  });
}

basla();
