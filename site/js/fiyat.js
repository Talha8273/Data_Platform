import { METIN, yerel } from "./metin.js";
import { bul } from "./sayfa.js";
import { anYaz, dilimYaz, GUN, gunKisa, SAAT } from "./zaman.js";
import { birimi, buyukSayi, ciftAdi, fiyatYaz, isaretli, sayi, yuzde } from "./bicim.js";
import { dilimle, GENIS, hacimVar, kesit, veri } from "./veri.js";
import { bosluklariCiz, cizgiAdimi, dikeyEksen, ekle, izCiz, tuval, zamanEkseni, zamanOlcegi } from "./cizim.js";
import { bosGoster, enYakin, imlecKur, imlecler, tusHedefi } from "./imlec.js";

const HACIM_PAYI = 0.26;
const KENAR_PAYI = 0.06;

const kutu = bul("mum");
const okuma = bul("mum-okuma");
const aciklama = bul("mum-aciklama");
let dokunma;

function basligiYaz(sembol, fiyat, degisim, alt) {
  bul("fiyat-deger").textContent = fiyat === null ? "–" : fiyatYaz(fiyat);
  bul("fiyat-birim").textContent = birimi(sembol);
  const d = bul("fiyat-degisim");
  d.textContent = degisim === null ? "" : `${degisim < 0 ? "▼" : "▲"} ${isaretli(degisim)}`;
  d.className = degisim < 0 ? "dustu" : "artti";
  bul("fiyat-alt").textContent = alt;
}

function seriHazirla(satirlar, sembol, tur, adim) {
  const liste = dilimle(satirlar, adim);
  if (tur === "islem") return liste.filter((m) => m.dk).map((m) => ({ ...m, v: m.islem / m.dk }));
  if (tur !== "degisim") return liste.map((m) => ({ ...m, v: m.c }));
  const kapanis = new Map(dilimle(veri.semboller[sembol], adim).map((m) => [m.t, m.c]));
  return liste.filter((m) => kapanis.has(m.t - adim)).map((m) => ({ ...m, v: m.c / kapanis.get(m.t - adim) - 1 }));
}

function sinirlariBul(liste, tur, taban) {
  let alt = Math.min(taban, ...liste.map((m) => (tur === "mum" ? m.l : m.v)));
  let ust = Math.max(taban, ...liste.map((m) => (tur === "mum" ? m.h : m.v)));
  const pay = (ust - alt || Math.abs(ust) * 0.001 || 1) * KENAR_PAYI;
  if (alt !== 0) alt -= pay;
  if (ust !== 0) ust += pay;
  if (alt === ust) {
    ust = pay;
    if (tur === "degisim") alt = -pay;
  }
  return { alt, ust };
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

function mumCiz(c, m, x, y, en) {
  const renk = m.c >= m.o ? "artis" : "dusus";
  ekle(c.svg, "line", { class: `fitil ${renk}`, x1: x, x2: x, y1: y(m.h), y2: y(m.l) });
  ekle(c.svg, "rect", { class: renk, x: x - en / 2, y: y(Math.max(m.o, m.c)), width: en, height: Math.max(1, Math.abs(y(m.o) - y(m.c))) });
}

function sutunCiz(c, m, x, y, en, tur) {
  const sinif = tur === "islem" ? "sutun" : m.v < 0 ? "sutun dustu" : "sutun artti";
  ekle(c.svg, "rect", { class: sinif, x: x - en / 2, y: Math.min(y(0), y(m.v)), width: en, height: Math.max(1, Math.abs(y(0) - y(m.v))), rx: 2 });
}

const DEGER = {
  cizgi: (m) => fiyatYaz(m.v),
  mum: (m) => `${METIN.o} ${fiyatYaz(m.o)}, ${METIN.h} ${fiyatYaz(m.h)}, ${METIN.l} ${fiyatYaz(m.l)}, ${METIN.c} ${fiyatYaz(m.c)}`,
  degisim: (m) => isaretli(m.v),
  islem: (m) => `${sayi(m.v, m.v < 10 ? 1 : 0)} ${METIN.hiz}`,
};

function baslangicCiz(c, yer, fiyat) {
  ekle(c.svg, "line", { class: "baslangic", x1: c.sol, x2: c.sag, y1: yer, y2: yer });
  const cip = ekle(c.svg, "g", { class: "cip" });
  const k = ekle(cip, "text", { x: c.sol + 14, y: yer - 12 }, fiyatYaz(fiyat)).getBBox();
  cip.prepend(ekle(cip, "rect", { x: k.x - 9, y: k.y - 4, width: k.width + 18, height: k.height + 8, rx: 8 }));
}

function dokunmaKur(c, noktalar, { basi, sembol, an, sakin, bosMetin }) {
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
    basligiYaz(sembol, b.c, d, cift ? METIN.arasi(an(a.t), an(b.t), fiyatYaz(a.c), fiyatYaz(b.c)) : an(b.t));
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
  kutu.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    kutu.setPointerCapture(e.pointerId);
    basili = true;
    capa = enYakin(kutu, noktalar, e);
    ciz(capa);
  }, secenek);
  kutu.addEventListener("pointermove", (e) => {
    if (basili || (e.pointerType === "mouse" && capa === null)) ciz(enYakin(kutu, noktalar, e));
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
    const git = tusHedefi(e.key, sira, noktalar.length);
    if (git === undefined) return;
    e.preventDefault();
    if (!e.shiftKey) capa = null;
    else if (capa === null) capa = Math.max(0, sira);
    ciz(git);
  }, secenek);
}

export function fiyatCiz({ bas, son, ad }, sembol, tur, buyuk) {
  const { satirlar, basi, degisim } = kesit(sembol, bas, son);
  const bosluklu = veri.bosluklar.some(([a, b]) => b > bas && a < son);
  bul("cift-ad").textContent = ciftAdi(sembol);
  bul("cift-tanim").textContent = METIN.tanim[sembol] ?? "";
  aciklama.textContent = METIN.notlar[tur]
    + (bosluklu && tur === "cizgi" ? METIN.kopuk : "")
    + (bosluklu && son - bas > GENIS ? METIN.genis : "");
  if (!satirlar.length) {
    basligiYaz(sembol, null, null, ad);
    return bosGoster(kutu, okuma);
  }
  const cizgili = tur === "cizgi";
  const fiyatli = cizgili || tur === "mum";
  const eksenli = buyuk || !cizgili;
  const c = tuval(kutu, eksenli ? 66 : 14, 16, 26, 30);
  const x = zamanOlcegi(c, bas, son);
  const adim = tur === "degisim" ? (x.kalan > 2 * GUN ? GUN : SAAT) : cizgiAdimi(x, bas, son, cizgili ? 2.5 : 7);
  const liste = seriHazirla(satirlar, sembol, tur, adim);
  const sakin = () => basligiYaz(sembol, satirlar.at(-1).c, degisim, `${ad}, ${METIN.gore(anYaz(basi.t), fiyatYaz(basi.v))}`);
  sakin();
  if (!liste.length) return bosGoster(kutu, okuma);

  const hacimli = fiyatli && hacimVar(satirlar);
  const taban = c.alt - (hacimli ? Math.round((c.alt - c.ust) * HACIM_PAYI) : 0);
  const { alt, ust } = sinirlariBul(liste, tur, fiyatli ? basi.v : 0);
  const y = (v) => taban - ((v - alt) / (ust - alt)) * (taban - c.ust);
  if (eksenli) dikeyEksen(c, y, alt, ust, 5, tur === "degisim" ? (v, h) => yuzde(v, Math.max(0, h - 2)) : sayi);
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son, true);
  aciklama.textContent += (hacimli ? METIN.hacimNot : "") + (x.daralan.length ? METIN.dar + (x.yazili ? METIN.darSure : "") : "");
  kutu.dataset.yon = degisim < 0 ? "dustu" : "artti";

  if (hacimli) hacimCiz(c, liste, x, adim, taban, birimi(sembol));
  if (cizgili) {
    izCiz(c, liste, x, y, adim, { sinif: "iz yonlu", bag: true });
    const ucu = liste.at(-1);
    ekle(c.svg, "circle", { class: "uc-nokta", cx: x.orta(ucu.t, adim), cy: y(ucu.v), r: 5 });
  }
  if (tur === "degisim") ekle(c.svg, "line", { class: "sifir", x1: c.sol, x2: c.sag, y1: y(0), y2: y(0) });
  const en = Math.max(3, Math.min(tur === "mum" ? 14 : 34, adim * x.piksel - 3));
  const kenar = cizgili ? 0 : en / 2 + 1;
  const an = adim >= GUN ? gunKisa : anYaz;
  const noktalar = liste.map((m) => {
    const orta = Math.min(c.sag - kenar, Math.max(c.sol + kenar, x.orta(m.t, adim)));
    if (tur === "mum") mumCiz(c, m, orta, y, en);
    else if (!cizgili) sutunCiz(c, m, orta, y, en, tur);
    const hacim = hacimli ? `, ${METIN.hacimAd.toLocaleLowerCase(yerel)} ${buyukSayi(m.hacim)} ${birimi(sembol)}` : "";
    return { x: orta, y: fiyatli ? y(m.c) : null, t: m.t, c: m.c, metin: `${an(m.t)}: ${DEGER[tur](m)}${hacim}` };
  });
  if (fiyatli) baslangicCiz(c, y(basi.v), basi.v);
  dokunmaKur(c, noktalar, { basi, sembol, an, sakin, bosMetin: `${METIN.her[tur](dilimYaz(adim))}. ${METIN.ipucu}` });
}
