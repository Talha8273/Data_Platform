import { METIN, yerel } from "./metin.js";
import { bul } from "./sayfa.js";
import { GUN, gunBasi, gunKodu, gunUzun, kodGun } from "./zaman.js";
import { veri } from "./veri.js";

export function takvimKur(uygula) {
  const kutu = bul("takvim");
  const izgara = bul("takvim-gunler");
  const baslik = bul("takvim-ay");
  const durum = bul("takvim-durum");
  const ayYaz = new Intl.DateTimeFormat(yerel, { month: "long", year: "numeric", timeZone: "UTC" });
  const haftaYaz = new Intl.DateTimeFormat(yerel, { weekday: "short", timeZone: "UTC" });
  const dolu = new Set(veri.acik.map(([t]) => gunKodu(gunBasi(t))));
  const ilkAy = gunKodu(veri.baslangic).slice(0, 7);
  const sonAy = gunKodu(veri.bitis - 1).slice(0, 7);
  let ay = sonAy;
  let ilk = null;
  let secili = null;

  bul("takvim-hafta").replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const e = document.createElement("span");
    e.textContent = haftaYaz.format(Date.UTC(2024, 0, 1 + i));
    return e;
  }));

  const kaydir = (kod, n) => {
    const [y, a] = kod.split("-").map(Number);
    return new Date(Date.UTC(y, a - 1 + n, 1)).toISOString().slice(0, 7);
  };

  function ciz() {
    const [y, a] = ay.split("-").map(Number);
    baslik.textContent = ayYaz.format(Date.UTC(y, a - 1, 1));
    bul("ay-geri").disabled = ay <= ilkAy;
    bul("ay-ileri").disabled = ay >= sonAy;
    durum.textContent = ilk ? `${gunUzun(kodGun(ilk))}. ${METIN.bitir}` : METIN.basla;
    const [bas, bit] = ilk ? [ilk, ilk] : secili ?? [];
    const kayma = (new Date(Date.UTC(y, a - 1, 1)).getUTCDay() + 6) % 7;
    const adet = new Date(Date.UTC(y, a, 0)).getUTCDate();
    izgara.replaceChildren(...Array.from({ length: adet }, (_, i) => {
      const kod = `${ay}-${String(i + 1).padStart(2, "0")}`;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = i + 1;
      b.dataset.kod = kod;
      b.disabled = !dolu.has(kod);
      const ad = gunUzun(kodGun(kod));
      b.setAttribute("aria-label", b.disabled ? `${ad}, ${METIN.kayitYok}` : ad);
      if (bas && kod >= bas && kod <= bit) {
        b.classList.add("arada");
        if (kod === bas || kod === bit) b.classList.add("uc");
        b.setAttribute("aria-pressed", "true");
      }
      if (!i) b.style.gridColumnStart = kayma + 1;
      return b;
    }));
  }

  izgara.addEventListener("click", (e) => {
    const kod = e.target.closest("button")?.dataset.kod;
    if (!kod) return;
    if (!ilk) {
      ilk = kod;
      ciz();
      izgara.querySelector(`[data-kod="${kod}"]`).focus();
      return;
    }
    const aralik = [ilk, kod].sort();
    ilk = null;
    kutu.hidePopover();
    uygula({ bas: aralik[0], bit: aralik[1] });
  });
  izgara.addEventListener("pointerover", (e) => {
    const kod = e.target.closest("button")?.dataset.kod;
    if (!ilk || !kod) return;
    const [a, b] = [ilk, kod].sort();
    for (const g of izgara.children) g.classList.toggle("arada", g.dataset.kod >= a && g.dataset.kod <= b);
  });
  izgara.addEventListener("keydown", (e) => {
    const git = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    const gunler = [...izgara.children];
    let i = gunler.indexOf(e.target);
    if (!git || i < 0) return;
    e.preventDefault();
    do i += git; while (gunler[i]?.disabled);
    if (gunler[i]) {
      gunler[i].focus();
      return;
    }
    const hedef = kaydir(ay, Math.sign(git));
    if (hedef < ilkAy || hedef > sonAy) return;
    ay = hedef;
    ciz();
    const acik = [...izgara.children].filter((b) => !b.disabled);
    (acik.at(git > 0 ? 0 : -1) ?? kutu.querySelector(".yuvarlak:enabled")).focus();
  });
  bul("ay-geri").addEventListener("click", () => { ay = kaydir(ay, -1); ciz(); });
  bul("ay-ileri").addEventListener("click", () => { ay = kaydir(ay, 1); ciz(); });
  kutu.addEventListener("beforetoggle", (e) => {
    if (e.newState !== "open") return;
    ilk = null;
    ay = (secili?.[1] ?? gunKodu(veri.bitis - 1)).slice(0, 7);
    ciz();
  });
  ciz();
  return {
    goster: (aralik) => { secili = aralik && [aralik.bas, aralik.bit]; },
    gecerli: (kod) => /^\d{4}-\d{2}-\d{2}$/.test(kod ?? "") && kodGun(kod) + GUN > veri.baslangic && kodGun(kod) < veri.bitis,
  };
}
