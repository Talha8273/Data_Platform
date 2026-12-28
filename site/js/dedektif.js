const grup = document.getElementById("supheliler");
const sonuc = document.getElementById("dedektif-sonuc");
const yanit = document.getElementById("yanit");
const tr = document.documentElement.lang === "tr";

grup.addEventListener("click", (e) => {
  const secilen = e.target.closest("button");
  if (!secilen) return;
  const dogru = "dogru" in secilen.dataset;
  secilen.classList.add(dogru ? "dogru" : "yanlis");
  sonuc.textContent = dogru ? (tr ? "Doğru. Neden, sunucunun bağlı olduğu ağdı." : "Correct. It was the network the server was on.") : secilen.dataset.ipucu;
  if (dogru) yanit.open = true;
});
