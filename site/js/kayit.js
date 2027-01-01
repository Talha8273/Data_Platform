import { METIN } from "./metin.js";
import { bul, hareketAz, veriOku } from "./sayfa.js";
import { GUN, gunBasi, gunKisa, gunUzun, kodGun } from "./zaman.js";
import { isaretli, sayi } from "./bicim.js";
import { ciftler, kesit, veri, veriKoy } from "./veri.js";
import { takvimKur } from "./takvim.js";
import { kartlariCiz, oynaticiKur } from "./oynatici.js";
import { fiyatCiz } from "./fiyat.js";
import { oynaklikCiz } from "./oynaklik.js";
import { saatCiz } from "./saatler.js";
import { korelasyonYaz, ozetYaz } from "./metrik.js";
import { kiyasCiz, kiyasSecimiKur, seciliOlcu } from "./kiyas.js";

const secim = bul("secim");
let aralik = null;
let takvim;
let kiyasSecili;

const seciliCift = () => secim.elements.sembol.value;
const kaydir = (id) => bul(id).scrollIntoView({ behavior: hareketAz() ? "auto" : "smooth" });

function sureDonemi(sure) {
  const bas = sure === "tumu" ? veri.baslangic : Math.max(veri.baslangic, veri.bitis - sure * GUN);
  return { bas, son: veri.bitis, ad: METIN.donem[sure] };
}

function donemBul() {
  if (!aralik) return sureDonemi(secim.elements.sure.value);
  const bas = kodGun(aralik.bas);
  const son = kodGun(aralik.bit) + GUN;
  return { bas, son, ad: aralik.bas === aralik.bit ? gunUzun(bas) : `${gunUzun(bas)} – ${gunUzun(son - GUN)}` };
}

function donemleriYaz() {
  const uzunluk = (veri.bitis - veri.baslangic) / GUN;
  for (const e of secim.elements.sure) {
    const not = e.parentElement.querySelector("small");
    const gun = Number(e.value);
    e.disabled = e.value !== "tumu" && gun > uzunluk + 1 / 24;
    e.parentElement.title = e.disabled ? METIN.kilitNot : "";
    if (e.disabled) {
      not.textContent = METIN.kilit(sayi(Math.min(gun - 1, Math.round(uzunluk))), gun);
      continue;
    }
    const { bas, son } = sureDonemi(e.value);
    const { degisim } = kesit(seciliCift(), bas, son);
    not.textContent = degisim === null ? "–" : isaretli(degisim);
    not.className = degisim === null ? "" : degisim < 0 ? "dustu" : "artti";
  }
}

const fiyatiCiz = () => fiyatCiz(donemBul(), seciliCift(), secim.elements.grafik.value, bul("buyut-kutu").open);

function metrikleriCiz() {
  const donem = donemBul();
  const secilen = kiyasSecili();
  kiyasCiz(donem, secilen);
  korelasyonYaz(donem, secilen);
}

function secimeGoreCiz() {
  donemleriYaz();
  fiyatiCiz();
  oynaklikCiz(donemBul(), seciliCift());
  ozetYaz(donemBul(), seciliCift());
  metrikleriCiz();
}

function tarihiYaz() {
  const d = bul("tarih-ac");
  const kisa = (kod) => gunKisa(kodGun(kod));
  d.querySelector("span").textContent = !aralik ? METIN.tarihSec : aralik.bas === aralik.bit ? kisa(aralik.bas) : `${kisa(aralik.bas)} – ${kisa(aralik.bit)}`;
  d.classList.toggle("secili", Boolean(aralik));
  takvim.goster(aralik);
  if (aralik) for (const s of secim.elements.sure) s.checked = false;
}

function adresiYaz() {
  const p = new URLSearchParams({ sembol: seciliCift() });
  if (aralik) {
    p.set("bas", aralik.bas);
    p.set("bit", aralik.bit);
  } else p.set("sure", secim.elements.sure.value);
  p.set("grafik", secim.elements.grafik.value);
  const secilen = kiyasSecili();
  if (secilen.length < ciftler().length) p.set("kiyas", secilen.join("."));
  if (seciliOlcu() !== "degisim") p.set("olcu", seciliOlcu());
  history.replaceState(null, "", `?${p}${location.hash}`);
}

function aralikSec(yeni) {
  aralik = yeni;
  tarihiYaz();
  adresiYaz();
  secimeGoreCiz();
}

function kartSecildi(sembol) {
  const secili = [...secim.elements.sembol].find((e) => e.value === sembol);
  secili.checked = true;
  adresiYaz();
  secimeGoreCiz();
  kaydir("secim");
  secili.focus({ preventScroll: true });
}

function gunSecildi(gun) {
  aralikSec({ bas: gun, bit: gun });
  kaydir("veri");
  bul("tarih-ac").focus({ preventScroll: true });
}

function buyutmeKur() {
  const dugme = bul("buyut");
  const kutu = bul("buyut-kutu");
  const yer = secim.parentElement;
  const kapat = () => {
    yer.prepend(secim);
    dugme.setAttribute("aria-label", dugme.dataset.ac);
    fiyatiCiz();
    dugme.focus({ preventScroll: true });
  };
  dugme.addEventListener("click", () => {
    if (kutu.open) return kutu.close();
    kutu.append(secim);
    kutu.showModal();
    dugme.setAttribute("aria-label", dugme.dataset.kapat);
    fiyatiCiz();
    dugme.focus();
  });
  kutu.addEventListener("close", kapat);
}

function secimiKur() {
  const p = new URLSearchParams(location.search);
  takvim = takvimKur(aralikSec);
  kiyasSecili = kiyasSecimiKur(p.has("kiyas") ? p.get("kiyas").split(".") : null, p.get("olcu"), () => {
    adresiYaz();
    metrikleriCiz();
  });
  donemleriYaz();
  const { sure, sembol, grafik } = secim.elements;
  for (const [ad, liste] of Object.entries({ sembol, sure, grafik })) {
    const e = [...liste].find((x) => x.value === p.get(ad) && !x.disabled);
    if (e) e.checked = true;
  }
  if (secim.querySelector("[name=sure]:checked")?.disabled) [...sure].find((x) => x.value === "tumu").checked = true;
  if (takvim.gecerli(p.get("bas")) && takvim.gecerli(p.get("bit")) && p.get("bas") <= p.get("bit")) aralik = { bas: p.get("bas"), bit: p.get("bit") };
  tarihiYaz();
  secim.addEventListener("change", (e) => {
    if (e.target.name === "sure") {
      aralik = null;
      tarihiYaz();
    }
    adresiYaz();
    secimeGoreCiz();
  });
  secim.addEventListener("submit", (e) => e.preventDefault());
  buyutmeKur();
}

function tabloYaz() {
  const gunler = new Map();
  const al = (t) => {
    const g = gunBasi(t);
    if (!gunler.has(g)) gunler.set(g, { dk: 0, islem: 0 });
    return gunler.get(g);
  };
  for (const [t, dk] of veri.acik) al(t).dk += dk;
  for (const satirlar of Object.values(veri.semboller)) for (const s of satirlar) al(s.t).islem += s.islem;
  const govde = document.querySelector("#gunluk tbody");
  for (const [g, d] of [...gunler].sort((a, b) => a[0] - b[0])) {
    const satir = govde.insertRow();
    const bas = document.createElement("th");
    bas.scope = "row";
    bas.textContent = gunUzun(g);
    satir.append(bas);
    satir.insertCell().textContent = METIN.sure(Math.floor(d.dk / 60), d.dk % 60);
    satir.insertCell().textContent = sayi(d.islem);
  }
}

async function basla() {
  bul("an").textContent = METIN.yukleniyor;
  let neden = METIN.hata;
  try {
    veriKoy(await veriOku("piyasa.json"));
    if (!veri.acik?.length) {
      neden = METIN.kayitsiz;
      throw new Error(neden);
    }
  } catch {
    bul("aralik").textContent = neden;
    bul("uyku").textContent = neden;
    bul("an").textContent = "";
    bul("kartlar").hidden = true;
    for (const e of document.querySelectorAll("#kayit button, #kayit input, #veri input, #veri button")) e.disabled = true;
    return;
  }
  for (const e of document.querySelectorAll("[data-ornek]")) e.hidden = !veri.ornek;
  for (const e of document.querySelectorAll("[data-bosluk]")) e.hidden = !veri.bosluklar.length;
  bul("aralik").textContent = METIN.aralik(gunUzun(veri.baslangic), gunUzun(veri.bitis - 60), sayi(veri.mum_sayisi), sayi(veri.islem_sayisi))
    + (veri.tamamlanan_mum ? METIN.tamamlanan(sayi(veri.tamamlanan_mum)) : "");
  await document.fonts.ready;
  oynaticiKur({ kartSecildi, gunSecildi });
  secimiKur();
  tabloYaz();
  kartlariCiz();
  secimeGoreCiz();
  saatCiz();

  let en = innerWidth;
  let bekle;
  addEventListener("resize", () => {
    if (innerWidth === en) return;
    en = innerWidth;
    clearTimeout(bekle);
    bekle = setTimeout(() => {
      kartlariCiz();
      secimeGoreCiz();
      saatCiz();
    }, 120);
  });
}

basla();
