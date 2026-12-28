const adimlar = [...document.querySelectorAll("#yayin-adimlar li")];
const secim = document.getElementById("yayin-durum");
const sonuclar = [...document.querySelectorAll("#yayin-sonuc p")];
const etiket = document.getElementById("yayin-sonuc").dataset;

function goster(durum) {
  const hata = adimlar.findIndex((li) => li.dataset.hata === durum);
  adimlar.forEach((li, i) => {
    const hal = hata < 0 || i < hata ? "gecti" : i === hata ? "kaldi" : "bekliyor";
    li.dataset.hal = hal;
    li.querySelector(".hal").textContent = etiket[hal];
  });
  for (const p of sonuclar) p.hidden = p.dataset.durum !== durum;
}

secim.hidden = false;
secim.addEventListener("change", (e) => goster(e.target.value));
goster(secim.querySelector("input:checked").value);
