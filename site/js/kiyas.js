import { METIN } from "./metin.js";
import { bul, yorumKoy } from "./sayfa.js";
import { anYaz, DILIM } from "./zaman.js";
import { birimi, ciftAdi, ikiHane, isaretli, kisaAd, sayi, yuzde } from "./bicim.js";
import { ciftler, dilimle, hacimVar, kesit, tipikDegisim, veri } from "./veri.js";
import { bosluklariCiz, cizgiAdimi, dikeyEksen, ekle, izCiz, tuval, zamanEkseni, zamanOlcegi } from "./cizim.js";
import { bosGoster, imlecKur } from "./imlec.js";

const RENKLER = ["#34589c", "#c08a2c", "#6aa0d8", "#a8486c"];
const YAKIN = 1.05;
const TAM = 0.995;

const kutu = bul("kiyas-grafik");
const okuma = bul("kiyas-okuma");
const cubuklar = bul("olcu-cubuklar");
const olculer = bul("kiyas-olcu");

const stil = (s) => {
  const i = ciftler().indexOf(s);
  return { renk: RENKLER[i % RENKLER.length], kesik: i >= RENKLER.length };
};
const topla = (liste, oku) => liste.reduce((n, s) => n + oku(s), 0);

function acikDakika({ bas, son }) {
  return topla(veri.acik.filter(([t]) => t + DILIM > bas && t < son), ([, dk]) => dk);
}

function liraTutari(satirlar, sembol) {
  if (!hacimVar(satirlar)) return null;
  const lira = birimi(sembol) === "TRY";
  const kur = new Map((veri.semboller.USDTTRY ?? []).map((s) => [s.t, s.c]));
  const uygun = satirlar.filter((s) => lira || kur.has(s.t));
  if (!uygun.length) return null;
  return topla(uygun, (s) => s.hacim * (lira ? 1 : kur.get(s.t))) / topla(uygun, (s) => s.islem);
}

const OLCULER = {
  oynaklik: { hesapla: tipikDegisim, yaz: (v) => yuzde(v, 3) },
  islem: { hesapla: (satirlar, { dakika }) => topla(satirlar, (s) => s.islem) / dakika, yaz: (v) => sayi(v, v < 10 ? 1 : 0) },
  siklik: { hesapla: (satirlar, { dakika }) => topla(satirlar, (s) => s.mum) / dakika, yaz: (v) => yuzde(v, 0) },
  aralik: { hesapla: (satirlar) => Math.max(...satirlar.map((s) => s.h)) / Math.min(...satirlar.map((s) => s.l)) - 1, yaz: (v) => yuzde(v, 1) },
  tutar: { hesapla: (satirlar, { sembol }) => liraTutari(satirlar, sembol), yaz: (v) => `${sayi(v)} TRY` },
};

export const seciliOlcu = () => olculer.querySelector("input:checked").value;

function degisimCiz({ bas, son }, secilen) {
  const seriler = secilen.map((s) => ({ s, ...stil(s), ...kesit(s, bas, son) })).filter((s) => s.satirlar.length);
  if (!seriler.length) {
    bosGoster(kutu, okuma);
    if (!secilen.length) kutu.firstChild.textContent = METIN.secYok;
    return;
  }
  const c = tuval(kutu, 58, 62, 16, 30);
  const x = zamanOlcegi(c, bas, son);
  const adim = cizgiAdimi(x, bas, son);
  for (const s of seriler) s.liste = dilimle(s.satirlar, adim).map((m) => ({ t: m.t, v: m.c / s.basi.v - 1 }));
  const degerler = seriler.flatMap((s) => s.liste.map((n) => n.v));
  let alt = Math.min(0, ...degerler);
  let ust = Math.max(0, ...degerler);
  const pay = (ust - alt || 0.001) * 0.07;
  alt -= pay;
  ust += pay;
  const y = (v) => c.alt - ((v - alt) / (ust - alt)) * (c.alt - c.ust);
  dikeyEksen(c, y, alt, ust, 5, (v, h) => yuzde(v, Math.max(0, h - 2)));
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  ekle(c.svg, "line", { class: "sifir", x1: c.sol, x2: c.sag, y1: y(0), y2: y(0) });
  for (const s of seriler) {
    const iz = izCiz(c, s.liste, x, y, adim, { bag: true, renk: s.renk });
    if (s.kesik) iz.style.strokeDasharray = "7 4";
  }
  const etiketler = seriler.map((s) => ({ s, y: y(s.liste.at(-1).v) })).sort((a, b) => a.y - b.y);
  etiketler.forEach((e, i) => { if (i) e.y = Math.max(e.y, etiketler[i - 1].y + 17); });
  const tasma = etiketler.at(-1).y - (c.alt - 2);
  if (tasma > 0) {
    etiketler.at(-1).y -= tasma;
    for (let i = etiketler.length - 2; i >= 0; i--) etiketler[i].y = Math.min(etiketler[i].y, etiketler[i + 1].y - 17);
  }
  for (const { s, y: yy } of etiketler) {
    ekle(c.svg, "rect", { x: c.sag + 6, y: yy - 4, width: 8, height: 8, rx: 2 }).style.fill = s.renk;
    ekle(c.svg, "text", { class: "son-ad", x: c.sag + 18, y: yy + 5 }, kisaAd(s.s));
  }
  const zamanlar = [...new Set(seriler.flatMap((s) => s.liste.map((n) => n.t)))].sort((a, b) => a - b);
  const haritalar = seriler.map((s) => new Map(s.liste.map((n) => [n.t, n.v])));
  const satir = (t) => seriler.map((s, i) => (haritalar[i].has(t) ? `${ciftAdi(s.s)} ${isaretli(haritalar[i].get(t))}` : null)).filter(Boolean).join(", ");
  const ozet = seriler.map((s) => `${ciftAdi(s.s)} ${isaretli(s.degisim)}`).join(", ");
  imlecKur(c, zamanlar.map((t) => ({ x: x.orta(t, adim), metin: `${anYaz(t)}: ${satir(t)}` })), okuma, ozet);
}

function cubukYap({ sembol, v }, enCok, yaz) {
  const satir = document.createElement("li");
  const ad = document.createElement("b");
  ad.textContent = ciftAdi(sembol);
  ad.translate = false;
  const yol = document.createElement("span");
  const cubuk = document.createElement("i");
  cubuk.style.width = `${enCok ? (v / enCok) * 100 : 0}%`;
  cubuk.style.backgroundColor = stil(sembol).renk;
  yol.append(cubuk);
  const deger = document.createElement("strong");
  deger.textContent = yaz(v);
  satir.append(ad, yol, deger);
  return satir;
}

function olcuYorumla(ad, liste, yaz) {
  if (liste.length < 2) return [];
  const [ilk, son] = [liste[0], liste.at(-1)];
  const kat = ilk.v / son.v;
  if (ad === "siklik" && son.v >= TAM) return [METIN.olcuHepsi];
  const cumleler = kat < YAKIN || !ilk.v
    ? [METIN.olcuYakin]
    : METIN.olcuYorum[ad](ciftAdi(ilk.sembol), ciftAdi(son.sembol), ikiHane(kat), yaz(son.v));
  if (!son.v) return cumleler.slice(0, 1);
  return ad === "tutar" ? [...cumleler, METIN.olcuKur] : cumleler;
}

export function kiyasCiz(donem, secilen) {
  const ad = seciliOlcu();
  const { hesapla, yaz } = OLCULER[ad] ?? {};
  const dakika = acikDakika(donem);
  const liste = !hesapla ? [] : secilen
    .map((sembol) => ({ sembol, satirlar: kesit(sembol, donem.bas, donem.son).satirlar }))
    .filter(({ satirlar }) => satirlar.length)
    .map(({ sembol, satirlar }) => ({ sembol, v: hesapla(satirlar, { sembol, dakika }) }))
    .filter(({ v }) => v !== null)
    .sort((a, b) => b.v - a.v);
  bul("kiyas-donem").textContent = METIN.donemi(donem.ad);
  bul("olcu-baslik").textContent = METIN.olcu[ad][0];
  bul("olcu-aciklama").textContent = METIN.olcu[ad][1];
  cubuklar.hidden = !liste.length;
  kutu.hidden = okuma.hidden = liste.length > 0;
  cubuklar.replaceChildren(...liste.map((satir) => cubukYap(satir, liste[0].v, yaz)));
  yorumKoy("olcu-yorum", olcuYorumla(ad, liste, yaz));
  if (hesapla && secilen.length) {
    if (!liste.length) bosGoster(kutu, okuma);
    return;
  }
  degisimCiz(donem, secilen);
}

export function kiyasSecimiKur(ilk, ilkOlcu, degisti) {
  const olcu = [...olculer.querySelectorAll("input")].find((e) => e.value === ilkOlcu);
  if (olcu) olcu.checked = true;
  const alan = bul("kiyas-ciftler");
  for (const s of ciftler()) {
    const etiket = document.createElement("label");
    const giris = document.createElement("input");
    giris.type = "checkbox";
    giris.name = "kiyas";
    giris.value = s;
    giris.checked = !ilk || ilk.includes(s);
    const yazi = document.createElement("span");
    yazi.translate = false;
    const renk = document.createElement("i");
    renk.style.backgroundColor = stil(s).renk;
    yazi.append(renk, ciftAdi(s));
    etiket.append(giris, yazi);
    alan.append(etiket);
  }
  const secilen = () => [...alan.querySelectorAll("input:checked")].map((e) => e.value);
  alan.addEventListener("change", degisti);
  olculer.addEventListener("change", degisti);
  return secilen;
}
