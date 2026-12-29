import { METIN, tr, yerel } from "./metin.js";

export const DILIM = 900;
export const SAAT = 3600;
export const GUN = 86400;
export const FARK = 3 * SAAT;

export const gunBasi = (t) => Math.floor((t + FARK) / GUN) * GUN - FARK;
export const hizala = (t, adim) => Math.floor((t + FARK) / adim) * adim - FARK;
export const gunKodu = (t) => new Date((t + FARK) * 1000).toISOString().slice(0, 10);
export const kodGun = (kod) => Date.parse(`${kod}T00:00:00+03:00`) / 1000;

const bicim = (secenek) => {
  const f = new Intl.DateTimeFormat(yerel, { timeZone: "Europe/Istanbul", ...secenek });
  return (t) => f.format(t * 1000);
};
export const gunKisa = bicim({ day: "numeric", month: "short" });
export const gunUzun = bicim({ day: "numeric", month: "long", year: "numeric" });
export const anYaz = bicim({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const anUzun = bicim({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const saatYaz = bicim({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function dilimYaz(adim) {
  if (adim < SAAT) return `${adim / 60} ${METIN.dk}`;
  if (adim === GUN) return `1 ${METIN.gun}`;
  if (adim === SAAT && !tr) return "1 hour";
  return `${adim / SAAT} ${METIN.sa}`;
}
