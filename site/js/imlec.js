import { METIN } from "./metin.js";
import { ekle } from "./cizim.js";

const UZUN_ADIM = 12;

export const imlecler = new WeakMap();

export function enYakin(kutu, noktalar, e) {
  const px = e.clientX - kutu.getBoundingClientRect().left;
  return noktalar.reduce((y, n, i) => (Math.abs(n.x - px) < Math.abs(noktalar[y].x - px) ? i : y), 0);
}

export const tusHedefi = (tus, sira, adet) => ({
  ArrowRight: sira + 1,
  ArrowUp: sira + 1,
  ArrowLeft: sira - 1,
  ArrowDown: sira - 1,
  PageUp: sira + UZUN_ADIM,
  PageDown: sira - UZUN_ADIM,
  Home: 0,
  End: adet - 1,
}[tus]);

export function imlecKur(c, noktalar, okuma, bosMetin, degisti = () => {}) {
  const { kutu } = c;
  imlecler.get(kutu)?.abort();
  const denetim = new AbortController();
  imlecler.set(kutu, denetim);
  const secenek = { signal: denetim.signal };
  const cizgi = ekle(c.svg, "line", { class: "imlec", y1: c.ust, y2: c.alt, visibility: "hidden" });
  let sira = -1;

  kutu.tabIndex = 0;
  kutu.setAttribute("role", "slider");
  kutu.setAttribute("aria-label", kutu.dataset.ad);
  kutu.setAttribute("aria-valuemin", 1);
  kutu.setAttribute("aria-valuemax", noktalar.length);

  const isaretle = (i) => {
    sira = Math.max(0, Math.min(noktalar.length - 1, i));
    const n = noktalar[sira];
    cizgi.setAttribute("x1", n.x);
    cizgi.setAttribute("x2", n.x);
    cizgi.setAttribute("visibility", "visible");
    okuma.textContent = n.metin;
    kutu.setAttribute("aria-valuenow", sira + 1);
    kutu.setAttribute("aria-valuetext", n.sesli ?? n.metin);
  };
  const sil = () => {
    cizgi.setAttribute("visibility", "hidden");
    okuma.textContent = bosMetin;
  };
  const goster = (i) => {
    isaretle(i);
    degisti(sira);
  };
  const gizle = () => {
    sil();
    degisti(-1);
  };
  kutu.setAttribute("aria-valuenow", 1);
  kutu.setAttribute("aria-valuetext", bosMetin);
  okuma.textContent = bosMetin;

  const izle = (e) => {
    goster(enYakin(kutu, noktalar, e));
  };
  kutu.addEventListener("pointermove", izle, secenek);
  kutu.addEventListener("pointerdown", izle, secenek);
  kutu.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") gizle(); }, secenek);
  kutu.addEventListener("blur", gizle, secenek);
  kutu.addEventListener("keydown", (e) => {
    const git = tusHedefi(e.key, sira, noktalar.length);
    if (git === undefined) return;
    e.preventDefault();
    goster(git);
  }, secenek);
  return { tasi: (i) => (i < 0 ? sil() : isaretle(i)) };
}

export function bosGoster(kutu, okuma) {
  imlecler.get(kutu)?.abort();
  for (const ad of ["role", "tabindex", "aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) kutu.removeAttribute(ad);
  const p = document.createElement("p");
  p.className = "bos";
  p.textContent = METIN.bos;
  kutu.replaceChildren(p);
  okuma.textContent = "";
}
