const HIZ = 150;

const dugme = document.getElementById("oynat");
const sema = document.getElementById("sema");
const vagon = document.getElementById("vagon");
const yol = document.getElementById("veri-yolu");
const parcalar = document.getElementById("parcalar");
const oklar = document.querySelector(".oklar");
const baglar = [...oklar.querySelectorAll("[data-uc]")];
const duraklar = [...document.querySelectorAll(".harita a")];
const paneller = [...parcalar.querySelectorAll("details")];
const azHareket = matchMedia("(prefers-reduced-motion: reduce)");
const uzunluk = yol.getTotalLength();
const kutular = duraklar.filter((d) => d.classList.contains("dugum")).map((durak) => ({ durak, kutu: durak.getBBox() }));

let konum = 0;
let onceki = 0;
let istek = 0;
let gorunur = false;
let oynuyor = !azHareket.matches;
let secili = 0;

function yerlestir() {
  const { x, y } = yol.getPointAtLength(konum);
  vagon.setAttribute("cx", x);
  vagon.setAttribute("cy", y);
  for (const { durak, kutu } of kutular) {
    durak.classList.toggle("simdi", x > kutu.x && x < kutu.x + kutu.width && y > kutu.y && y < kutu.y + kutu.height);
  }
}

function kare(zaman) {
  konum = (konum + Math.max(0, Math.min(zaman - onceki, 100)) / 1000 * HIZ) % uzunluk;
  onceki = zaman;
  yerlestir();
  istek = requestAnimationFrame(kare);
}

function guncelle() {
  cancelAnimationFrame(istek);
  dugme.textContent = oynuyor ? dugme.dataset.durdur : dugme.dataset.baslat;
  if (!oynuyor || !gorunur) return;
  onceki = performance.now();
  istek = requestAnimationFrame(kare);
}

function sec(ad, kaydir = true) {
  secili = paneller.findIndex((p) => p.id === ad);
  paneller[secili].open = true;
  for (const bag of baglar) bag.classList.toggle("bagli", bag.dataset.uc.split(" ").includes(ad));
  for (const durak of duraklar) {
    const bu = durak.getAttribute("href") === `#${ad}`;
    durak.classList.toggle("secili", bu);
    if (!bu) {
      durak.removeAttribute("aria-current");
      continue;
    }
    durak.setAttribute("aria-current", "true");
    if (!kaydir) continue;
    const d = durak.getBoundingClientRect();
    const s = sema.getBoundingClientRect();
    sema.scrollBy({ left: d.left + d.width / 2 - s.left - s.width / 2, behavior: azHareket.matches ? "auto" : "smooth" });
  }
}

for (const durak of duraklar) {
  durak.addEventListener("click", (e) => {
    e.preventDefault();
    sec(durak.getAttribute("href").slice(1));
  });
}
for (const [id, yon] of [["onceki", -1], ["sonraki", 1]]) {
  document.getElementById(id).addEventListener("click", () => {
    sec(paneller[(secili + yon + paneller.length) % paneller.length].id);
  });
}
dugme.addEventListener("click", () => {
  oynuyor = !oynuyor;
  guncelle();
});
azHareket.addEventListener("change", () => {
  oynuyor = !azHareket.matches;
  guncelle();
});

dugme.hidden = false;
document.getElementById("gezinti").hidden = false;
parcalar.classList.add("panel");
parcalar.setAttribute("aria-live", "polite");
oklar.classList.add("secimli");
for (const p of paneller) p.querySelector("summary").tabIndex = -1;
const baslangic = paneller.find((p) => `#${p.id}` === location.hash);
sec(baslangic ? baslangic.id : "binance", Boolean(baslangic));

new IntersectionObserver(([kayit]) => {
  gorunur = kayit.isIntersecting;
  guncelle();
}).observe(sema);
yerlestir();
guncelle();
