const VERI = new URL("../veri/", import.meta.url);

export const bul = (id) => document.getElementById(id);
export const hareketAz = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function veriOku(ad) {
  const yanit = await fetch(new URL(ad, VERI));
  if (!yanit.ok) throw new Error(`${ad}: ${yanit.status}`);
  return yanit.json();
}

export function yorumKoy(id, cumleler) {
  const kutu = bul(id);
  kutu.hidden = !cumleler.length;
  kutu.querySelector("ul").replaceChildren(...cumleler.map((c) => Object.assign(document.createElement("li"), { textContent: c })));
}
