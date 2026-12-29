import { DILIM, GUN, hizala } from "./zaman.js";

export const GENIS = 45 * GUN;
export const EN_AZ_OLCUM = 30;
export const EN_AZ_GUN = 3;
export const R2_OLCEGI = 1e-4;

export let veri;

const satirAc = ([t, o, h, l, c, islem, mum, r2, olcum, hacim]) => ({ t, o, h, l, c, islem, mum, r2, olcum, hacim });

export function veriKoy(ham) {
  veri = { ...ham, semboller: Object.fromEntries(Object.entries(ham.semboller).map(([ad, satirlar]) => [ad, satirlar.map(satirAc)])) };
}

export const ciftler = () => Object.keys(veri.semboller);
export const hacimVar = (satirlar) => satirlar.length > 0 && satirlar.every((s) => s.hacim !== undefined);
export const arada = (a, b) => veri.bosluklar.some(([s, e]) => s < b && e > a);

export function kayitsizlar(bas, son) {
  const { bosluklar, baslangic, bitis } = veri;
  return [[bas, baslangic], ...bosluklar, [bitis, son]]
    .map(([a, b]) => [Math.max(a, bas), Math.min(b, son)])
    .filter(([a, b]) => b > a);
}

export function dilimle(satirlar, adim) {
  const acik = new Map(veri.acik);
  const dilimler = new Map();
  for (const { t, o, h, l, c, islem, hacim } of satirlar) {
    const a = hizala(t, adim);
    const m = dilimler.get(a);
    const dk = acik.get(t) ?? 0;
    if (!m) dilimler.set(a, { t: a, o, h, l, c, islem, dk, hacim });
    else {
      m.h = Math.max(m.h, h);
      m.l = Math.min(m.l, l);
      m.c = c;
      m.islem += islem;
      m.dk += dk;
      m.hacim += hacim;
    }
  }
  return [...dilimler.values()];
}

export function kesit(sembol, bas, son) {
  const hepsi = veri.semboller[sembol] ?? [];
  const satirlar = hepsi.filter((s) => s.t + DILIM > bas && s.t < son);
  if (!satirlar.length) return { satirlar, basi: null, degisim: null };
  const once = hepsi.findLast((s) => s.t + DILIM <= bas);
  const ilk = satirlar[0];
  const basi = once && bas - once.t - DILIM <= GUN / 2 ? { t: once.t + DILIM, v: once.c } : { t: Math.max(ilk.t, veri.baslangic), v: ilk.o };
  return { satirlar, basi, degisim: satirlar.at(-1).c / basi.v - 1 };
}

export function ortanca(liste) {
  const s = [...liste].sort((a, b) => a - b);
  const o = s.length >> 1;
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}

export function tipikDegisim(satirlar) {
  const n = satirlar.reduce((t, s) => t + s.olcum, 0);
  return n < EN_AZ_OLCUM ? null : Math.sqrt(satirlar.reduce((t, s) => t + s.r2, 0) / n) * R2_OLCEGI;
}
