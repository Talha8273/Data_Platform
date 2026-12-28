const YOL = 1100;
const BEKLEME = 1500;

const dugme = document.getElementById("oynat");
const vagon = document.getElementById("vagon");
const parcalar = document.getElementById("parcalar");
const duraklar = [...document.querySelectorAll(".harita a")];
const konumlar = [60, 250, 455, 660, 860, 1050];
const azHareket = matchMedia("(prefers-reduced-motion: reduce)");

let sure = 0;
let onceki = 0;
let istek = 0;
let gorunur = false;
let oynuyor = !azHareket.matches;
let secili = -1;

function vurgula(sira) {
  if (sira === secili) return;
  secili = sira;
  duraklar.forEach((durak, i) => durak.classList.toggle("simdi", i === sira));
}

function yerlestir() {
  const adim = YOL + BEKLEME;
  const toplam = adim * konumlar.length;
  const an = sure % toplam;
  const sira = Math.floor(an / adim);
  const oran = Math.max(0, (an % adim - BEKLEME) / YOL);
  const son = sira === konumlar.length - 1;
  const yumusak = oran * oran * (3 - 2 * oran);
  const x = son ? konumlar[sira] : konumlar[sira] + (konumlar[sira + 1] - konumlar[sira]) * yumusak;
  vagon.setAttribute("transform", `translate(${x} 130)`);
  vagon.setAttribute("opacity", son ? 1 - oran : 1);
  vurgula(sira);
}

function kare(zaman) {
  sure += Math.max(0, Math.min(zaman - onceki, 100));
  onceki = zaman;
  yerlestir();
  istek = requestAnimationFrame(kare);
}

function guncelle() {
  cancelAnimationFrame(istek);
  dugme.textContent = oynuyor ? dugme.dataset.durdur : dugme.dataset.baslat;
  if (oynuyor && gorunur) {
    onceki = performance.now();
    istek = requestAnimationFrame(kare);
  }
}

dugme.hidden = false;
dugme.addEventListener("click", () => {
  oynuyor = !oynuyor;
  guncelle();
});
azHareket.addEventListener("change", () => {
  oynuyor = !azHareket.matches;
  guncelle();
});
parcalar.classList.add("panel");
parcalar.setAttribute("aria-live", "polite");
function sec(ad) {
  const hedef = document.getElementById(ad);
  hedef.open = true;
  for (const durak of duraklar) durak.classList.toggle("secili", durak.getAttribute("href") === `#${ad}`);
}
for (const durak of duraklar) {
  durak.addEventListener("click", (e) => {
    e.preventDefault();
    sec(durak.getAttribute("href").slice(1));
  });
}
sec("ingestor");

new IntersectionObserver(([kayit]) => {
  gorunur = kayit.isIntersecting;
  guncelle();
}).observe(document.getElementById("harita"));
guncelle();
