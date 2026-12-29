import { METIN } from "./metin.js";
import { bul, yorumKoy } from "./sayfa.js";
import { anYaz, dilimYaz, GUN, gunKisa, hizala, SAAT } from "./zaman.js";
import { birimi, ikiHane, sadeAd, sayi, yuzde } from "./bicim.js";
import { ciftler, EN_AZ_OLCUM, GENIS, kesit } from "./veri.js";
import { bosluklariCiz, dikeyEksen, ekle, izCiz, tuval, zamanEkseni, zamanOlcegi } from "./cizim.js";
import { bosGoster, imlecKur } from "./imlec.js";

const R2_OLCEGI = 1e-4;

const kutu = bul("oynaklik");
const okuma = bul("oynaklik-okuma");

function tipikDegisim(satirlar) {
  const n = satirlar.reduce((t, s) => t + s.olcum, 0);
  return n < EN_AZ_OLCUM ? null : Math.sqrt(satirlar.reduce((t, s) => t + s.r2, 0) / n) * R2_OLCEGI;
}

function oynaklikYorumla({ bas, son }, sembol, adim, noktalar) {
  const sira = ciftler().map((s) => ({ s, v: tipikDegisim(kesit(s, bas, son).satirlar) })).filter((c) => c.v).sort((a, b) => b.v - a.v);
  const secili = sira.find((c) => c.s === sembol);
  if (!secili) return yorumKoy("oynaklik-yorum", []);
  const cumleler = [METIN.oynadi(sadeAd(sembol), yuzde(secili.v, 3), `${ikiHane(secili.v * kesit(sembol, bas, son).satirlar.at(-1).c)} ${birimi(sembol)}`)];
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

export function oynaklikCiz({ bas, son }, sembol) {
  const { satirlar } = kesit(sembol, bas, son);
  const adim = son - bas > GENIS ? GUN : SAAT;
  const saatler = new Map();
  for (const s of satirlar) {
    const t = hizala(s.t, adim);
    const k = saatler.get(t) ?? { t, r2: 0, n: 0 };
    k.r2 += s.r2;
    k.n += s.olcum;
    saatler.set(t, k);
  }
  const noktalar = [...saatler.values()].filter((k) => k.n >= EN_AZ_OLCUM).map((k) => ({ t: k.t, v: Math.sqrt(k.r2 / k.n) * R2_OLCEGI }));
  oynaklikYorumla({ bas, son }, sembol, adim, noktalar);
  if (!noktalar.length) return bosGoster(kutu, okuma);
  const c = tuval(kutu, 66, 10, 14, 30);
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
  imlecKur(c, noktalar.map((n) => ({ x: kenar(n.t), metin: `${adim === GUN ? gunKisa(n.t) : anYaz(n.t)}: ${yuzde(n.v)}` })), okuma, `${METIN.oynaklik}. ${METIN.her.cizgi(dilimYaz(adim))}`);
}
