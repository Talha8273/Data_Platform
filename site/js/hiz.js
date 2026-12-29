import { METIN, bul, gunUzun, sayi, yuzde, yorumKoy } from "./ortak.js";

const UST_SINIR = 600000;
const saniye = (ms) => sayi(ms / 1000, 2);

function yolCiz({ varis, yazma }) {
  const toplam = Math.max(varis, 0) + yazma;
  for (const [ad, ms] of [["varis", varis], ["yazma", yazma]]) {
    bul(`hiz-${ad}`).textContent = METIN.saniye(saniye(ms));
    bul(`hiz-${ad}-cubuk`).style.width = `${Math.max(2, (Math.max(ms, 0) / toplam) * 100)}%`;
  }
}

function dagilimCiz(dagilim, hepsi) {
  const enCok = Math.max(...dagilim.map((d) => d[2]));
  bul("hiz-dagilim").replaceChildren(...dagilim.map(([alt, ust, adet]) => {
    const satir = document.createElement("tr");
    const ad = document.createElement("th");
    ad.scope = "row";
    ad.textContent = METIN.sureAraligi(alt === null ? null : sayi(alt / 1000, 2), ust === null ? null : sayi(ust / 1000, 2));
    const cubukYeri = document.createElement("td");
    const cubuk = document.createElement("i");
    cubuk.style.width = `${(adet / enCok) * 100}%`;
    cubukYeri.append(cubuk);
    const oran = document.createElement("td");
    oran.textContent = yuzde(adet / hepsi, 1);
    satir.append(ad, cubukYeri, oran);
    return satir;
  }));
}

async function basla() {
  let hiz;
  try {
    const yanit = await fetch(new URL("../veri/hiz.json", import.meta.url));
    if (!yanit.ok) throw new Error(yanit.status);
    hiz = await yanit.json();
  } catch {
    bul("hiz-aralik").textContent = METIN.hata;
    return;
  }
  if (!hiz.islem_sayisi) {
    bul("hiz-aralik").textContent = METIN.kayitsiz;
    return;
  }
  for (const e of document.querySelectorAll("#hiz [data-ornek]")) e.hidden = !hiz.ornek;
  bul("hiz-aralik").textContent = METIN.hizAralik(gunUzun(hiz.baslangic), gunUzun(hiz.bitis - 1), sayi(hiz.islem_sayisi));
  bul("hiz-sure").textContent = METIN.saniye(saniye(hiz.ortanca.toplam));
  yolCiz(hiz.ortanca);
  dagilimCiz(hiz.dagilim, hiz.islem_sayisi);
  const birSaniye = hiz.dagilim.filter((d) => d[1] !== null && d[1] <= 1000).reduce((n, d) => n + d[2], 0) / hiz.islem_sayisi;
  yorumKoy("hiz-yorum", [
    METIN.hizBir(sayi(Math.round(birSaniye * 100))),
    hiz.p95.toplam < UST_SINIR ? METIN.hizP95(METIN.saniye(saniye(hiz.p95.toplam))) : METIN.hizUzun,
    hiz.ortanca.yazma > hiz.ortanca.varis ? METIN.hizBekleme : METIN.hizYol,
  ]);
  bul("hiz-icerik").hidden = false;
}

basla();
