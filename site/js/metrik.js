import { METIN } from "./metin.js";
import { bul, yorumKoy } from "./sayfa.js";
import { anYaz, DILIM, GUN } from "./zaman.js";
import { birimi, buyukSayi, ciftAdi, fiyatYaz, isaretli, kisaAd, sadeAd, sayi, yuzde } from "./bicim.js";
import { ciftler, dilimle, hacimVar, kesit, ortanca } from "./veri.js";
import { bosluklariCiz, cizgiAdimi, dikeyEksen, ekle, izCiz, tuval, zamanEkseni, zamanOlcegi } from "./cizim.js";
import { bosGoster, imlecKur } from "./imlec.js";

const RENKLER = ["#34589c", "#c08a2c", "#6aa0d8", "#a8486c"];
const EN_AZ_CIFT = 30;
const EN_AZ_DAKIKA = 60;
const BELIRGIN = 0.3;
const GUCLU = 0.7;
const YARI_PAYI = 0.05;

const stil = (s) => {
  const i = ciftler().indexOf(s);
  return { renk: RENKLER[i % RENKLER.length], kesik: i >= RENKLER.length };
};

const hacimTopla = (satirlar) => (hacimVar(satirlar) ? satirlar.reduce((n, s) => n + s.hacim, 0) : null);

export function ozetYaz({ bas, son, ad }, sembol) {
  const { satirlar } = kesit(sembol, bas, son);
  bul("ozet").hidden = !satirlar.length;
  if (!satirlar.length) return;
  const birim = birimi(sembol);
  const hacim = hacimTopla(satirlar);
  bul("hacim-kutu").hidden = hacim === null;
  bul("buyukluk-kutu").hidden = hacim === null;
  const islem = satirlar.reduce((n, s) => n + s.islem, 0);
  const buyukluk = hacim / islem;
  bul("buyukluk").textContent = hacim === null ? "" : `${sayi(buyukluk, buyukluk < 100 ? 2 : 0)} ${birim}`;
  bul("hacim-toplam").textContent = hacim === null ? "" : `${buyukSayi(hacim)} ${birim}`;
  const enDusuk = satirlar.reduce((e, s) => (s.l < e.l ? s : e));
  const enYuksek = satirlar.reduce((e, s) => (s.h > e.h ? s : e));
  const [alt, ust] = [enDusuk.l, enYuksek.h];
  const yer = ust > alt ? (satirlar.at(-1).c - alt) / (ust - alt) : 0.5;
  bul("ozet-donem").textContent = `${ciftAdi(sembol)}, ${ad}`;
  bul("en-dusuk").textContent = fiyatYaz(alt);
  bul("en-dusuk-an").textContent = anYaz(enDusuk.t);
  bul("en-yuksek").textContent = fiyatYaz(ust);
  bul("en-yuksek-an").textContent = anYaz(enYuksek.t);
  bul("aralik-isaret").style.left = `${yer * 100}%`;
  bul("aralik-cumle").textContent = METIN.yer(yer);
  bul("ortalama").textContent = `${fiyatYaz(satirlar.reduce((n, s) => n + s.c, 0) / satirlar.length)} ${birim}`;
  bul("islem-toplam").textContent = sayi(islem);
  const gunler = dilimle(satirlar, GUN);
  const yeterli = gunler.filter((g) => g.dk >= EN_AZ_DAKIKA);
  bul("gun-hareket").textContent = yuzde(ortanca((yeterli.length ? yeterli : gunler).map((g) => g.h / g.l - 1)), 2);
}

export function kiyasCiz({ bas, son, ad }, secilen) {
  bul("kiyas-donem").textContent = METIN.donemi(ad);
  const kutu = bul("kiyas-grafik");
  const okuma = bul("kiyas-okuma");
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

function getiriler(sembol, bas, son) {
  const { satirlar } = kesit(sembol, bas, son);
  const g = new Map();
  for (let i = 1; i < satirlar.length; i++) {
    if (satirlar[i].t - satirlar[i - 1].t === DILIM) g.set(satirlar[i].t, Math.log(satirlar[i].c / satirlar[i - 1].c));
  }
  return g;
}

function korelasyon(a, b) {
  const ortak = [...a.keys()].filter((t) => b.has(t));
  const n = ortak.length;
  if (n < EN_AZ_CIFT) return { n, r: null };
  const ort = (m) => ortak.reduce((s, t) => s + m.get(t), 0) / n;
  const [oa, ob] = [ort(a), ort(b)];
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (const t of ortak) {
    const [da, db] = [a.get(t) - oa, b.get(t) - ob];
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return { n, r: aa && bb ? ab / Math.sqrt(aa * bb) : null };
}

function korelasyonYorumla(ciftListesi) {
  const sirali = ciftListesi.filter((c) => c.r !== null).sort((x, y) => y.r - x.r);
  const secilen = new Set();
  if (sirali.length) {
    secilen.add(sirali[0]);
    if (sirali.at(-1).r <= -BELIRGIN) secilen.add(sirali.at(-1));
    secilen.add(sirali.reduce((e, c) => (Math.abs(c.r) < Math.abs(e.r) ? c : e)));
  }
  let yariyaYakin = false;
  const cumleler = [...secilen].map(({ a, b, r, ga, gb }) => {
    const ortak = [...ga.keys()].filter((t) => gb.has(t) && ga.get(t) * gb.get(t) !== 0);
    const ayni = ortak.filter((t) => ga.get(t) * gb.get(t) > 0).length / (ortak.length || 1);
    if (Math.abs(r) < BELIRGIN && Math.abs(ayni - 0.5) <= YARI_PAYI) yariyaYakin = true;
    const bag = r >= GUCLU ? "guclu" : r >= BELIRGIN ? "orta" : r <= -BELIRGIN ? "ters" : "yok";
    return METIN.bagCumle(sadeAd(a), sadeAd(b), sayi(r, 2), METIN.bag[bag], yuzde(ayni, 0));
  });
  if (yariyaYakin) cumleler.push(METIN.yariNot);
  yorumKoy("korelasyon-yorum", cumleler);
}

export function korelasyonYaz({ bas, son }, secilen) {
  const tablo = bul("korelasyon");
  const sonuc = bul("korelasyon-sonuc");
  tablo.replaceChildren();
  if (secilen.length < 2) {
    sonuc.textContent = METIN.ikiSec;
    yorumKoy("korelasyon-yorum", []);
    return;
  }
  const g = secilen.map((s) => getiriler(s, bas, son));
  const hucre = (tur, metin, kapsam) => {
    const e = document.createElement(tur);
    e.textContent = metin;
    if (kapsam) e.scope = kapsam;
    return e;
  };
  const ustSatir = tablo.createTHead().insertRow();
  ustSatir.append(hucre("td", ""), ...secilen.map((s) => hucre("th", kisaAd(s), "col")));
  const govde = tablo.createTBody();
  let enIyi = null;
  const ciftListesi = [];
  secilen.forEach((s, i) => {
    const satir = govde.insertRow();
    satir.append(hucre("th", kisaAd(s), "row"));
    secilen.forEach((_, j) => {
      if (i === j) {
        const h = hucre("td", "1");
        h.className = "kendi";
        satir.append(h);
        return;
      }
      const { n, r } = korelasyon(g[i], g[j]);
      if (i < j) ciftListesi.push({ a: s, b: secilen[j], r, ga: g[i], gb: g[j] });
      const h = hucre("td", r === null ? "–" : sayi(Math.round(r * 100) / 100 + 0, 2));
      const not = document.createElement("small");
      not.textContent = r === null ? METIN.azOlcum : METIN.olcum(sayi(n));
      h.append(not);
      if (r !== null) {
        h.style.backgroundColor = `rgb(${r < 0 ? "160 82 74" : "70 105 156"} / ${Math.min(1, Math.abs(r)) * 0.45})`;
        if (i < j && (!enIyi || r > enIyi.r)) enIyi = { r, i, j };
      }
      satir.append(h);
    });
  });
  korelasyonYorumla(ciftListesi);
  sonuc.textContent = !enIyi ? "" : enIyi.r < BELIRGIN ? METIN.iliskiYok : METIN.enCok(ciftAdi(secilen[enIyi.i]), ciftAdi(secilen[enIyi.j]), sayi(enIyi.r, 2));
}

export function kiyasSecimiKur(ilk, degisti) {
  const alan = bul("kiyas-ciftler");
  for (const s of ciftler()) {
    const etiket = document.createElement("label");
    const kutu = document.createElement("input");
    kutu.type = "checkbox";
    kutu.name = "kiyas";
    kutu.value = s;
    kutu.checked = !ilk || ilk.includes(s);
    const yazi = document.createElement("span");
    yazi.translate = false;
    const renk = document.createElement("i");
    renk.style.backgroundColor = stil(s).renk;
    yazi.append(renk, ciftAdi(s));
    etiket.append(kutu, yazi);
    alan.append(etiket);
  }
  const secilen = () => [...alan.querySelectorAll("input:checked")].map((e) => e.value);
  alan.addEventListener("change", degisti);
  return secilen;
}
