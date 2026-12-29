import { METIN } from "./metin.js";
import { bul } from "./sayfa.js";
import { anUzun, DILIM, GUN, gunBasi, gunKisa, gunKodu, SAAT } from "./zaman.js";
import { birimi, buyukSayi, ciftAdi, fiyatYaz, isaretli } from "./bicim.js";
import { dilimle, kesit, veri } from "./veri.js";
import { bosluklariCiz, cizgiAdimi, ekle, izCiz, tuval, zamanOlcegi } from "./cizim.js";

const EN_UZUN_OYNATMA = 30;
const EN_KISA_OYNATMA = 10;
const BOSLUK_HIZI = 5;

const zaman = bul("zaman");
const oynat = bul("kayit-oynat");
const sureler = [...bul("oynat-sure").querySelectorAll("input")];
const kartlar = [...document.querySelectorAll("#kartlar li")].map((li) => ({
  li,
  sembol: li.dataset.sembol,
  dugme: li.querySelector("button"),
  fiyat: li.querySelector(".kart-fiyat span"),
  birim: li.querySelector(".kart-fiyat small"),
  degisim: li.querySelector(".kart-degisim strong"),
  beri: li.querySelector(".kart-degisim span"),
  cizim: li.querySelector(".cizim"),
  hacim: li.querySelector(".kart-hacim b"),
}));

export const anlar = [];
let konum = 0;
let kare = 0;
let sonKare = 0;
let hiz = 0;
let ilkSira = 0;
let oynatBas = 0;

function anlariHazirla() {
  const satir = Object.fromEntries(kartlar.map(({ sembol }) => [sembol, new Map((veri.semboller[sembol] ?? []).map((s) => [s.t, s]))]));
  const acik = new Map(veri.acik);
  const son = Object.fromEntries(kartlar.map(({ sembol }) => [sembol, { fiyat: null, hacim: 0 }]));
  for (let t = Math.floor(veri.baslangic / DILIM) * DILIM; t < veri.bitis; t += DILIM) {
    const dk = acik.get(t) ?? 0;
    const an = { t, dk, toplam: 0, semboller: {} };
    for (const { sembol } of kartlar) {
      const s = satir[sembol].get(t);
      if (s) {
        son[sembol] = { fiyat: s.c, hacim: son[sembol].hacim + s.hacim };
        an.toplam += s.islem / dk;
      }
      an.semboller[sembol] = son[sembol];
    }
    anlar.push(an);
  }
  zaman.max = anlar.length - 1;
  for (const e of sureler) e.disabled = e.value !== "tumu" && Number(e.value) * GUN > veri.bitis - veri.baslangic + SAAT;
  oynatDonemi();
}

function oynatDonemi() {
  const { value } = sureler.find((e) => e.checked);
  oynatBas = value === "tumu" ? veri.baslangic : Math.max(veri.baslangic, veri.bitis - Number(value) * GUN);
  ilkSira = Math.max(0, Math.floor((oynatBas - anlar[0].t) / DILIM));
  zaman.min = ilkSira;
  konum = anlar.length - 1;
  hiz = (anlar.length - ilkSira) / Math.min(EN_UZUN_OYNATMA, EN_KISA_OYNATMA + (veri.bitis - oynatBas) / GUN);
}

function kartCiz(k) {
  const bas = oynatBas;
  const son = veri.bitis;
  const { satirlar, basi } = kesit(k.sembol, bas, son);
  k.li.hidden = !satirlar.length;
  if (!satirlar.length) return;
  k.basi = basi.v;
  k.birim.textContent = birimi(k.sembol);
  k.beri.textContent = METIN.beri(gunKisa(bas));
  const c = tuval(k.cizim, 2, 8, 10, 10);
  const x = zamanOlcegi(c, bas, son);
  const adim = cizgiAdimi(x, bas, son);
  const liste = dilimle(satirlar, adim).map((m) => ({ t: m.t, v: m.c }));
  const degerler = [basi.v, ...liste.map((m) => m.v)];
  const alt = Math.min(...degerler);
  const ust = Math.max(...degerler);
  const y = (v) => c.alt - ((v - alt) / (ust - alt || 1)) * (c.alt - c.ust);
  bosluklariCiz(c, x, bas, son);
  ekle(c.svg, "line", { class: "baslangic", x1: c.sol, x2: c.sag, y1: y(basi.v), y2: y(basi.v) });
  const kirp = ekle(ekle(c.svg, "defs"), "clipPath", { id: `kirp-${k.sembol}` });
  k.perde = ekle(kirp, "rect", { x: 0, y: 0, width: 0, height: c.boy });
  const iz = ekle(c.svg, "g", { "clip-path": `url(#kirp-${k.sembol})` });
  izCiz({ ...c, svg: iz }, liste, x, y, adim, { sinif: "iz yonlu", bag: true });
  k.nokta = ekle(c.svg, "circle", { class: "uc-nokta", r: 4.5 });
  k.x = x;
  k.noktalar = [{ x: x(Math.max(bas, basi.t)), y: y(basi.v) }, ...liste.map((m) => ({ x: x.orta(m.t, adim), y: y(m.v) }))];
}

export function kartlariCiz() {
  for (const k of kartlar) kartCiz(k);
  goster(konum);
}

function kartGoster(k, sira, t) {
  const an = anlar[sira].semboller[k.sembol];
  const degisim = an.fiyat === null ? null : an.fiyat / k.basi - 1;
  k.li.dataset.yon = degisim < 0 ? "dustu" : "artti";
  k.fiyat.textContent = an.fiyat === null ? "–" : fiyatYaz(an.fiyat);
  k.degisim.textContent = degisim === null ? "–" : `${degisim < 0 ? "▼" : "▲"} ${isaretli(degisim)}`;
  const once = sira + 1 - GUN / DILIM;
  const hacim = once < 0 ? NaN : an.hacim - (anlar[once - 1]?.semboller[k.sembol].hacim ?? 0);
  k.hacim.textContent = Number.isNaN(hacim) ? "–" : `${buyukSayi(hacim)} ${birimi(k.sembol)}`;
  const n = k.noktalar;
  const yer = sira === anlar.length - 1 ? n.at(-1).x : Math.max(n[0].x, Math.min(n.at(-1).x, k.x(t)));
  const i = Math.max(1, n.findIndex((p) => p.x >= yer));
  const [a, b] = [n[i - 1], n[i]];
  k.perde.setAttribute("width", yer);
  k.nokta.setAttribute("cx", yer);
  k.nokta.setAttribute("cy", a.y + (b.y - a.y) * (b.x > a.x ? (yer - a.x) / (b.x - a.x) : 1));
}

function goster(yeni) {
  konum = Math.max(ilkSira, Math.min(anlar.length - 1, yeni));
  const sira = Math.floor(konum);
  const an = anlar[sira];
  zaman.value = sira;
  const ad = anUzun(an.t);
  bul("an").textContent = ad;
  bul("uyku").textContent = an.dk ? "" : METIN.uykuda;
  bul("kartlar").classList.toggle("uyuyor", !an.dk);
  const dolu = kartlar.filter((k) => !k.li.hidden);
  for (const k of dolu) kartGoster(k, sira, an.t + (konum % 1) * DILIM);
  zaman.setAttribute("aria-valuetext", [ad, ...(an.dk ? [] : [METIN.veriYok]), ...dolu.map((k) => `${ciftAdi(k.sembol)} ${k.fiyat.textContent}`)].join(", "));
}

function dur() {
  cancelAnimationFrame(kare);
  kare = 0;
  oynat.textContent = oynat.dataset.baslat;
}

function ilerle(simdi) {
  const gecen = Math.max(0, Math.min(simdi - sonKare, 100)) / 1000;
  sonKare = simdi;
  goster(konum + gecen * (anlar[Math.floor(konum)].dk ? hiz : hiz * BOSLUK_HIZI));
  if (konum >= anlar.length - 1) return dur();
  kare = requestAnimationFrame(ilerle);
}

export function oynaticiKur({ kartSecildi, gunSecildi }) {
  anlariHazirla();
  oynat.addEventListener("click", () => {
    if (kare) return dur();
    if (konum >= anlar.length - 1) konum = ilkSira;
    oynat.textContent = oynat.dataset.durdur;
    sonKare = performance.now();
    kare = requestAnimationFrame(ilerle);
  });
  bul("oynat-sure").addEventListener("change", () => {
    dur();
    oynatDonemi();
    kartlariCiz();
  });
  zaman.addEventListener("input", () => {
    dur();
    goster(Number(zaman.value));
  });
  for (const k of kartlar) {
    k.dugme.addEventListener("click", () => {
      dur();
      kartSecildi(k.sembol);
    });
  }
  bul("gune-git").addEventListener("click", () => {
    dur();
    gunSecildi(gunKodu(gunBasi(anlar[Math.floor(konum)].t)));
  });
}
