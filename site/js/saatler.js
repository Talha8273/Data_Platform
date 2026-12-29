import { METIN } from "./metin.js";
import { bul } from "./sayfa.js";
import { FARK, GUN, gunBasi, hizala, SAAT } from "./zaman.js";
import { sayi } from "./bicim.js";
import { EN_AZ_GUN, EN_AZ_OLCUM, ortanca, veri } from "./veri.js";
import { dikeyEksen, ekle, taramaTanimi, tuval } from "./cizim.js";
import { imlecKur } from "./imlec.js";
import { anlar } from "./oynatici.js";

const YETERLI_SAAT = 12;

const kutu = bul("saat");
const okuma = bul("saat-okuma");

const saatAdi = (s) => `${String(s).padStart(2, "0")}:00–${String((s + 1) % 24).padStart(2, "0")}:00`;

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

function sonucYaz(saatler, enIyi) {
  if (enIyi < 0) return METIN.azVeri;
  const yeterli = saatler.filter((s) => s.m !== null).length;
  const gunSayisi = new Set(veri.acik.map(([t]) => gunBasi(t))).size;
  const [ad, islem] = [saatAdi(enIyi), sayi(saatler[enIyi].m)];
  return yeterli < YETERLI_SAAT ? METIN.azSaat(ad, islem, yeterli, gunSayisi) : METIN.sonuc(ad, islem, gunSayisi);
}

export function saatCiz() {
  const saatler = saatleriTopla();
  const enIyi = saatler.reduce((e, s, i) => (s.m !== null && (e < 0 || s.m > saatler[e].m) ? i : e), -1);
  bul("yogunluk-sonuc").textContent = sonucYaz(saatler, enIyi);
  const c = tuval(kutu, 58, 10, 34, 48);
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
  imlecKur(c, noktalar, okuma, METIN.saatOkuma);
}
