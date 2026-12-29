import { METIN, yerel } from "./metin.js";

export const sayi = (v, hane = 0) => new Intl.NumberFormat(yerel, { minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
export const yuzde = (v, hane = 3) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: hane, maximumFractionDigits: hane }).format(v);
export const isaretli = (v) => new Intl.NumberFormat(yerel, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(v);
export const ikiHane = (v) => new Intl.NumberFormat(yerel, { maximumSignificantDigits: 2 }).format(v);
export const buyukSayi = (v) => new Intl.NumberFormat(yerel, { notation: "compact", compactDisplay: "long", maximumFractionDigits: v < 1e6 ? 0 : 1 }).format(v);
export const fiyatYaz = (v) => sayi(v, v < 100 ? 3 : 0);

export const ciftAdi = (s) => s.replace(/(USDT|TRY)$/, "/$1");
export const kisaAd = (s) => s.replace(/(USDT|TRY)$/, "");
export const sadeAd = (s) => METIN.sadeAd[s] ?? ciftAdi(s);
export const birimi = (s) => (s.endsWith("TRY") ? "TRY" : "USDT");
