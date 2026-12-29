import { METIN } from "./metin.js";
import { GUN, gunBasi, gunKisa, hizala, SAAT, saatYaz } from "./zaman.js";
import { arada, GENIS, kayitsizlar } from "./veri.js";

export const SVG = "http://www.w3.org/2000/svg";
const SURE_YERI = 34;

export function ekle(ust, ad, ozellik = {}, metin) {
  const e = document.createElementNS(SVG, ad);
  for (const [k, v] of Object.entries(ozellik)) e.setAttribute(k, v);
  if (metin !== undefined) e.textContent = metin;
  ust.append(e);
  return e;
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

function esikler(alt, ust, adet) {
  const ham = (ust - alt) / adet;
  const us = 10 ** Math.floor(Math.log10(ham));
  const adim = [1, 2, 2.5, 5, 10].map((k) => k * us).find((k) => k >= ham);
  const liste = [];
  for (let i = Math.ceil(alt / adim); i * adim <= ust; i++) liste.push(i * adim + 0);
  const hane = Math.max(0, (adim / us === 2.5 ? 1 : 0) - Math.floor(Math.log10(adim) + 1e-9));
  return { liste, hane };
}

export function dikeyEksen(c, y, alt, ust, adet, yaz) {
  const { liste, hane } = esikler(alt, ust, adet);
  for (const v of liste) {
    ekle(c.svg, "line", { class: "izgara", x1: c.sol, x2: c.sag, y1: y(v), y2: y(v) });
    ekle(c.svg, "text", { x: c.sol - 8, y: y(v) + 4, "text-anchor": "end" }, yaz(v, hane));
  }
}

export function cizgiAdimi(x, bas, son, enAz = 2.5) {
  if (son - bas > GENIS) return GUN;
  return [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400].find((a) => a * x.piksel >= enAz) ?? GUN;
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

export function taramaTanimi(c) {
  const id = `tara-${c.kutu.id}`;
  const desen = ekle(ekle(c.svg, "defs"), "pattern", { id, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  ekle(desen, "line", { class: "tara", x1: 0, y1: 0, x2: 0, y2: 7 });
  return `url(#${id})`;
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

function parcala(noktalar, adim) {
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
