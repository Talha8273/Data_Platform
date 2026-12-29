const ANAHTAR = "dil-yer";
const GORUS = 0.4;
const YERLESME = 2000;

const diger = document.querySelector(".dil a:not([aria-current])");

function sakla(deger) {
  try {
    sessionStorage.setItem(ANAHTAR, JSON.stringify(deger));
  } catch {
    diger.hash = deger?.id ?? "";
  }
}

function al() {
  try {
    const deger = JSON.parse(sessionStorage.getItem(ANAHTAR));
    sessionStorage.removeItem(ANAHTAR);
    return deger;
  } catch {
    return null;
  }
}

function gorunenYer() {
  if (scrollY === 0) return null;
  const bolum = [...document.querySelectorAll("main section[id]")].findLast((b) => b.getBoundingClientRect().top <= innerHeight * GORUS);
  return bolum ? { id: bolum.id, ust: bolum.getBoundingClientRect().top } : null;
}

function yerineGit({ id, ust }) {
  const bolum = document.getElementById(id);
  if (!bolum) return;
  const hizala = () => scrollBy({ top: bolum.getBoundingClientRect().top - ust, behavior: "instant" });
  const izleyici = new ResizeObserver(hizala);
  const birak = () => izleyici.disconnect();
  for (const olay of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(olay, birak, { once: true, passive: true });
  setTimeout(birak, YERLESME);
  hizala();
  izleyici.observe(document.body);
}

diger.addEventListener("click", () => {
  diger.search = location.search;
  sakla(gorunenYer());
});

const yer = al();
if (yer) yerineGit(yer);
