import { METIN } from "./metin.js";
import { bul, veriOku, yorumKoy } from "./sayfa.js";
import { anYaz, gunBasi, gunKisa, gunUzun } from "./zaman.js";
import { sayi } from "./bicim.js";
import { ortanca, veriKoy } from "./veri.js";
import { bosluklariCiz, dikeyEksen, ekle, izCiz, tuval, zamanEkseni, zamanOlcegi } from "./cizim.js";
import { imlecKur } from "./imlec.js";

const EN_COK_GUN = 6;
const HEPSI = "hepsi";
const TASMA = 3;
const OLCUM_SINIRI = 300;
const DURUMLAR = ["binance", "ingestor", "consumer", "prometheus", "cadvisor"];

const hizYaz = (v) => METIN.panoHiz(sayi(v, v < 10 ? 1 : 0));

const OLCULER = {
  gelen: { yaz: hizYaz, enAz: 1, esi: "yazilan" },
  yazilan: { yaz: hizYaz, enAz: 1, esi: "gelen" },
  gecikme: { yaz: (v) => (v >= OLCUM_SINIRI ? METIN.panoUzun : METIN.saniye(sayi(v, 2))), enAz: 0.1, kes: true },
  bekleyen: { yaz: (v) => METIN.panoMesaj(sayi(v)), enAz: 10 },
};

const gunler = bul("pano-gun");
let kayit;

const satirAc = ([t, gelen, yazilan, gecikme, bekleyen, ...durum]) => ({ t, gelen, yazilan, gecikme, bekleyen, durum });
const dolu = (satirlar, ad) => satirlar.filter((s) => s[ad] !== null);
const sinir = (degerler) => ortanca(degerler) * TASMA;
const enBuyuk = (satirlar, ad) => satirlar.reduce((a, b) => (b[ad] > a[ad] ? b : a));

function durumYaz(satir) {
  DURUMLAR.forEach((ad, i) => {
    const kutu = bul(`durum-${ad}`);
    const acik = satir.durum[i] === 1;
    kutu.classList.toggle("kapali-servis", !acik);
    kutu.querySelector("strong").textContent = METIN.panoDurum(ad, acik);
  });
}

function tasanlariCiz(c, x, noktalar) {
  for (const { t } of noktalar) {
    const orta = x.orta(t, kayit.adim);
    ekle(c.svg, "path", { class: "tasan", d: `M${orta - 5} ${c.ust + 1}h10l-5 -8z` });
  }
}

function olcuCiz(ad, { satirlar, bas, son }, degisti) {
  const { yaz, enAz, kes, esi = ad } = OLCULER[ad];
  const noktalar = dolu(satirlar, ad).map((s) => ({ t: s.t, v: s[ad] }));
  const c = tuval(bul(`pano-${ad}`), 46, 10, 12, 30);
  const x = zamanOlcegi(c, bas, son);
  const degerler = noktalar.map((n) => n.v);
  const tavan = kes && degerler.length ? sinir(degerler) : Infinity;
  const ust = Math.min(tavan, 1.1 * Math.max(enAz, ...degerler, ...satirlar.map((s) => s[esi] ?? 0)));
  const y = (v) => c.alt - (Math.min(v, ust) / ust) * (c.alt - c.ust);
  dikeyEksen(c, y, 0, ust, 3, (v, hane) => sayi(v, hane));
  zamanEkseni(c, x, bas, son);
  bosluklariCiz(c, x, bas, son);
  izCiz(c, noktalar, x, y, kayit.adim);
  tasanlariCiz(c, x, noktalar.filter((n) => n.v > ust));
  const deger = (s) => (s[ad] === null ? METIN.veriYok : yaz(s[ad]));
  return imlecKur(
    c,
    satirlar.map((s) => ({ x: x.orta(s.t, kayit.adim), metin: deger(s), sesli: `${anYaz(s.t)}: ${deger(s)}` })),
    bul(`pano-${ad}-deger`),
    deger(satirlar.at(-1)),
    degisti,
  );
}

function gelenYorumu(satirlar) {
  if (!satirlar.length) return [];
  const tepe = enBuyuk(satirlar, "gelen");
  return [METIN.panoYogun(sayi(ortanca(satirlar.map((s) => s.gelen))), anYaz(tepe.t), sayi(tepe.gelen))];
}

function gecikmeYorumu(satirlar) {
  if (!satirlar.length) return [];
  const { yaz } = OLCULER.gecikme;
  const degerler = satirlar.map((s) => s.gecikme);
  const tasan = degerler.filter((v) => v > sinir(degerler)).length;
  const tepe = enBuyuk(satirlar, "gecikme");
  const cumleler = [METIN.panoGecikme(yaz(ortanca(degerler)))];
  if (tasan) cumleler.push(METIN.panoTasan(sayi(tasan), METIN.saniye(sayi(sinir(degerler), 1)), yaz(tepe.gecikme), anYaz(tepe.t)));
  return cumleler;
}

function bekleyenYorumu(satirlar) {
  if (!satirlar.length) return [];
  const tepe = enBuyuk(satirlar, "bekleyen");
  return [tepe.bekleyen ? METIN.panoBekleyen(sayi(tepe.bekleyen), anYaz(tepe.t)) : METIN.panoBeklemedi];
}

const yorumla = (satirlar) => yorumKoy("pano-yorum", [
  ...gelenYorumu(dolu(satirlar, "gelen")),
  ...gecikmeYorumu(dolu(satirlar, "gecikme")),
  ...bekleyenYorumu(dolu(satirlar, "bekleyen")),
]);

function ciz() {
  const gun = gunler.querySelector("input:checked").value;
  const satirlar = gun === HEPSI ? kayit.satirlar : kayit.satirlar.filter((s) => gunBasi(s.t) === Number(gun));
  const donem = { satirlar, bas: satirlar[0].t, son: satirlar.at(-1).t + kayit.adim };
  const imlecler = {};
  const anYerlestir = (sira) => {
    const satir = satirlar.at(sira);
    bul("pano-an").textContent = sira < 0 ? METIN.panoSon(anYaz(satir.t)) : anYaz(satir.t);
    durumYaz(satir);
  };
  for (const ad of Object.keys(OLCULER)) {
    imlecler[ad] = olcuCiz(ad, donem, (sira) => {
      for (const [diger, imlec] of Object.entries(imlecler)) if (diger !== ad) imlec.tasi(sira);
      anYerlestir(sira);
    });
  }
  anYerlestir(-1);
  yorumla(satirlar);
}

function gunSecenegi(deger, ad, dakika, secili) {
  const etiket = document.createElement("label");
  const giris = Object.assign(document.createElement("input"), { type: "radio", name: "pano-gun", value: deger, checked: secili });
  const kutu = document.createElement("span");
  const sure = Math.round(dakika);
  kutu.append(
    Object.assign(document.createElement("b"), { textContent: ad }),
    Object.assign(document.createElement("small"), { textContent: METIN.sure(Math.floor(sure / 60), sure % 60) }),
  );
  etiket.append(giris, kutu);
  return etiket;
}

function gunleriKur() {
  const sayac = new Map();
  for (const { t } of kayit.satirlar) sayac.set(gunBasi(t), (sayac.get(gunBasi(t)) ?? 0) + kayit.adim / 60);
  const son = [...sayac].slice(-EN_COK_GUN);
  gunler.append(
    ...son.map(([gun, dakika], i) => gunSecenegi(gun, gunKisa(gun), dakika, i === son.length - 1)),
    gunSecenegi(HEPSI, METIN.panoHepsi, (kayit.satirlar.length * kayit.adim) / 60, false),
  );
  gunler.addEventListener("change", ciz);
}

async function basla() {
  const aralik = bul("pano-aralik");
  let ham;
  try {
    ham = await veriOku("saglik.json");
  } catch {
    aralik.textContent = METIN.hata;
    return;
  }
  if (!ham.satirlar.length) {
    aralik.textContent = METIN.kayitsiz;
    return;
  }
  kayit = { ...ham, satirlar: ham.satirlar.map(satirAc) };
  veriKoy({ ...ham, acik: [], semboller: {} });
  for (const e of document.querySelectorAll("#pano [data-ornek]")) e.hidden = !ham.ornek;
  aralik.textContent = METIN.panoAralik(gunUzun(ham.baslangic), gunUzun(ham.bitis - 1));
  gunleriKur();
  bul("pano-icerik").hidden = false;
  ciz();
  let en = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === en) return;
    en = innerWidth;
    ciz();
  });
}

basla();
