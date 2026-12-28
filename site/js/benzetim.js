const SVG = "http://www.w3.org/2000/svg";
const HIZ = 10;
const YOL = 0.9;
const URETIM = 0.35;
const TUTMA = 30;
const BOSALTMA = 0.07;
const EN_COK = 24;

const tr = document.documentElement.lang === "tr";
const METIN = tr ? {
  tamam: "Her şey çalışıyor. Bir durağa bas.",
  eriyor: "Her şey yeniden açık. Bekleyen mesajlar sırayla yazılıyor.",
  acik: "çalışıyor", kapali: "durdu", alarm: "Alarm",
  binance: ["Binance bağlantısı koptu. Yeni işlem gelmiyor ve bu sırada yapılan işlemler sonradan alınamıyor. Bağlantı dönünce akış kendiliğinden sürer.", "5 dakika sonra “Binance bağlantısı kopuk” e-postası."],
  ingestor: ["Ingestor durdu. Binance’ten gelenleri alan yok; bu sıradaki işlemler kaybolur.", "2 dakika sonra “servise ulaşılamıyor” e-postası."],
  kafka: ["Kafka durdu. Ingestor mesajları 30 saniye elinde tutar (burada 3 saniye), sonra mesajlar kaybolur. Sahte veriyle yapılan denemede Kafka 45 saniye donduruldu ve 314 mesaj kayboldu.", "Kayıp başlayınca “mesaj kaybı var” e-postası."],
  consumer: ["Consumer durdu. Mesajlar Kafka’da bekler ve kaybolmaz; en çok 1 gün. Açınca kaldığı yerden devam eder.", "2 dakika sonra “servise ulaşılamıyor” e-postası."],
  postgres: ["PostgreSQL durdu. Consumer yazamadığı için “okudum” onayı vermez; mesajlar Kafka’da bekler ve kaybolmaz.", "15 dakika sonra “yeni veri yazılmıyor” e-postası."],
} : {
  tamam: "Everything is running. Press a stop.",
  eriyor: "Everything is back on. The waiting messages are being written in order.",
  acik: "running", kapali: "stopped", alarm: "Alert",
  binance: ["The Binance connection is down. No new trades arrive, and trades made meanwhile cannot be recovered. The flow resumes by itself when the connection returns.", "an email after 5 minutes: “Binance connection is down”."],
  ingestor: ["The Ingestor stopped. Nobody is receiving what Binance sends, so trades made meanwhile are lost.", "an email after 2 minutes: “service unreachable”."],
  kafka: ["Kafka stopped. The Ingestor holds messages for 30 seconds (3 seconds here), then they are lost. In a test with simulated data, Kafka was frozen for 45 seconds and 314 messages were lost.", "an email once the loss begins: “messages are being lost”."],
  consumer: ["The Consumer stopped. Messages wait in Kafka for up to 1 day and are not lost. Switch it back on and it carries on where it left off.", "an email after 2 minutes: “service unreachable”."],
  postgres: ["PostgreSQL stopped. The Consumer cannot write, so it does not confirm the messages. They wait in Kafka and are not lost.", "an email after 15 minutes: “no new data is being written”."],
};

const bul = (id) => document.getElementById(id);
const sahne = bul("sahne");
const raylar = bul("raylar");
const oynat = bul("benzetim-oynat");
const duraklar = [...sahne.querySelectorAll("[data-durak]")].map((li) => ({
  li,
  ad: li.dataset.durak,
  dugme: li.querySelector("button"),
  sembol: li.querySelector(".sembol"),
  yigin: li.querySelector(".yigin"),
  acik: true,
}));
const [BINANCE, INGESTOR, KAFKA, CONSUMER, POSTGRES] = duraklar;
const azHareket = matchMedia("(prefers-reduced-motion: reduce)");
const sayi = new Intl.NumberFormat(tr ? "tr-TR" : "en-GB");

let merkez = [];
let yolda = [];
let dusen = [];
let elde = [];
let kuyruk = 0;
let kayit = 0;
let kayip = 0;
let zaman = 0;
let sonrakiUretim = 0;
let sonrakiBosaltma = 0;
let calisiyor = !azHareket.matches;
let gorunur = false;
let istek = 0;
let onceki = 0;
let eriyor = false;

function sekil(sinif) {
  const c = document.createElementNS(SVG, "circle");
  c.setAttribute("r", 7);
  c.setAttribute("class", sinif);
  raylar.append(c);
  return c;
}

function olc() {
  const kutu = sahne.getBoundingClientRect();
  merkez = duraklar.map(({ sembol }) => {
    const k = sembol.getBoundingClientRect();
    return { x: k.left - kutu.left + k.width / 2, y: k.top - kutu.top + k.height / 2 };
  });
  raylar.setAttribute("width", kutu.width);
  raylar.setAttribute("height", kutu.height);
  let hat = raylar.querySelector("path");
  if (!hat) {
    hat = document.createElementNS(SVG, "path");
    raylar.prepend(hat);
  }
  hat.setAttribute("d", merkez.map((m, i) => `${i ? "L" : "M"}${m.x} ${m.y}`).join(""));
}

function yolla(bolum) {
  yolda.push({ bolum, oran: 0, c: sekil("mesaj") });
}

function dusur(sira, adet = 1) {
  kayip += adet;
  for (let i = 0; i < Math.min(adet, 8); i++) {
    dusen.push({ x: merkez[sira].x + (i - Math.min(adet, 8) / 2) * 12, y: merkez[sira].y + 20, oran: 0, c: sekil("mesaj dusen") });
  }
}

function vardi(m) {
  const sira = m.bolum + 1;
  if (sira === 1) {
    if (!INGESTOR.acik) dusur(1);
    else if (KAFKA.acik && !elde.length) yolla(1);
    else elde.push(zaman);
  } else if (sira === 2) {
    if (KAFKA.acik) kuyruk++;
    else if (INGESTOR.acik) elde.push(zaman);
    else dusur(1);
  } else if (sira === 3) {
    if (CONSUMER.acik && POSTGRES.acik) yolla(3);
    else kuyruk++;
  } else if (POSTGRES.acik) kayit++;
  else kuyruk++;
}

function adim(gecen) {
  zaman += gecen;
  if (zaman >= sonrakiUretim) {
    sonrakiUretim = zaman + URETIM;
    if (BINANCE.acik && INGESTOR.acik) yolla(0);
    else dusur(0);
  }
  const eski = elde.filter((t) => (zaman - t) * HIZ > TUTMA).length;
  if (eski) {
    elde.splice(0, eski);
    dusur(1, eski);
  }
  if (zaman >= sonrakiBosaltma) {
    sonrakiBosaltma = zaman + BOSALTMA;
    if (elde.length && KAFKA.acik) {
      elde.shift();
      yolla(1);
    }
    if (kuyruk && KAFKA.acik && CONSUMER.acik && POSTGRES.acik) {
      kuyruk--;
      yolla(2);
    }
  }
  const varan = [];
  for (const m of yolda) {
    m.oran += gecen / YOL;
    if (m.oran >= 1) varan.push(m);
  }
  yolda = yolda.filter((m) => m.oran < 1);
  for (const m of varan) {
    m.c.remove();
    vardi(m);
  }
  for (const d of dusen) d.oran += gecen / 0.8;
  dusen = dusen.filter((d) => d.oran < 1 || d.c.remove());
}

function yiginYaz(durak, adet) {
  const gorunen = Math.min(adet, EN_COK);
  while (durak.yigin.childElementCount > gorunen) durak.yigin.lastElementChild.remove();
  while (durak.yigin.childElementCount < gorunen) durak.yigin.append(document.createElement("i"));
  durak.yigin.dataset.fazla = adet > EN_COK ? `+${adet - EN_COK}` : "";
}

function ciz() {
  for (const m of yolda) {
    const a = merkez[m.bolum];
    const b = merkez[m.bolum + 1];
    m.c.setAttribute("cx", a.x + (b.x - a.x) * m.oran);
    m.c.setAttribute("cy", a.y + (b.y - a.y) * m.oran);
  }
  for (const d of dusen) {
    d.c.setAttribute("cx", d.x);
    d.c.setAttribute("cy", d.y + d.oran * d.oran * 70);
    d.c.setAttribute("opacity", 1 - d.oran);
  }
  yiginYaz(INGESTOR, elde.length);
  yiginYaz(KAFKA, kuyruk > 2 ? kuyruk : 0);
  bul("s-kayit").textContent = sayi.format(kayit);
  bul("s-bekle").textContent = sayi.format(elde.length + (kuyruk > 2 ? kuyruk : 0));
  bul("s-kayip").textContent = sayi.format(kayip);
  if (eriyor && elde.length + kuyruk <= 2) {
    eriyor = false;
    anlat();
  }
}

function anlat() {
  const kutu = bul("anlati");
  const kapali = duraklar.filter((d) => !d.acik);
  const satir = (metin, sinif) => {
    const p = document.createElement("p");
    if (sinif) p.className = sinif;
    p.textContent = metin;
    return p;
  };
  if (!kapali.length) return kutu.replaceChildren(satir(eriyor ? METIN.eriyor : METIN.tamam));
  kutu.replaceChildren(...kapali.flatMap(({ ad }) => [satir(METIN[ad][0]), satir(`${METIN.alarm}: ${METIN[ad][1]}`, "alarm")]));
}

function dongu(simdi) {
  const gecen = Math.max(0, Math.min(simdi - onceki, 60)) / 1000;
  onceki = simdi;
  adim(gecen);
  ciz();
  istek = requestAnimationFrame(dongu);
}

function guncelle() {
  cancelAnimationFrame(istek);
  oynat.textContent = calisiyor ? oynat.dataset.durdur : oynat.dataset.baslat;
  if (!calisiyor || !gorunur) return;
  onceki = performance.now();
  istek = requestAnimationFrame(dongu);
}

function durumYaz(d) {
  d.dugme.setAttribute("aria-pressed", d.acik);
  d.dugme.setAttribute("aria-label", `${d.li.querySelector(".durak-ad").textContent}, ${d.acik ? METIN.acik : METIN.kapali}`);
  d.li.classList.toggle("kapali", !d.acik);
}

for (const d of duraklar) {
  durumYaz(d);
  d.dugme.addEventListener("click", () => {
    d.acik = !d.acik;
    if (d === INGESTOR && !d.acik && elde.length) {
      dusur(1, elde.length);
      elde = [];
    }
    durumYaz(d);
    eriyor = duraklar.every((x) => x.acik) && elde.length + kuyruk > 2;
    anlat();
    if (!calisiyor) {
      calisiyor = true;
      guncelle();
    }
  });
}

oynat.addEventListener("click", () => {
  calisiyor = !calisiyor;
  guncelle();
});

bul("sifirla").addEventListener("click", () => {
  for (const m of [...yolda, ...dusen]) m.c.remove();
  yolda = [];
  dusen = [];
  elde = [];
  kuyruk = kayit = kayip = 0;
  eriyor = false;
  for (const d of duraklar) {
    d.acik = true;
    durumYaz(d);
  }
  anlat();
  ciz();
});

new ResizeObserver(olc).observe(sahne);
new IntersectionObserver(([k]) => {
  gorunur = k.isIntersecting;
  guncelle();
}).observe(sahne);
olc();
guncelle();
