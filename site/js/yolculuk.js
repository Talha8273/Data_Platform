import { bul } from "./sayfa.js";

const kutu = bul("yol-kutu");
const adimlar = bul("adimlar");
const tur = bul("mesaj-turu");
const listeler = [...kutu.querySelectorAll(".yol-liste")];

function sec(liste, sira) {
  [...liste.children].forEach((li, i) => { li.hidden = i !== sira; });
  [...adimlar.children].forEach((b, i) => {
    b.classList.toggle("gecildi", i < sira);
    if (i === sira) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
}

function ac(ad) {
  const liste = listeler.find((l) => l.id === ad);
  for (const l of listeler) l.hidden = l !== liste;
  adimlar.replaceChildren(...[...liste.children].map((li, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = li.dataset.ad;
    b.translate = false;
    b.addEventListener("click", () => sec(liste, i));
    return b;
  }));
  adimlar.classList.toggle("hatali", ad !== "gecerli");
  sec(liste, 0);
}

tur.hidden = false;
adimlar.hidden = false;
kutu.setAttribute("aria-live", "polite");
kutu.classList.add("tekli");
tur.addEventListener("change", (e) => ac(e.target.value));
ac(tur.querySelector("input:checked").value);
