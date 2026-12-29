import json
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

VERI = Path(__file__).resolve().parent.parent / "site" / "veri"
TR = timezone(timedelta(hours=3))
BASLANGIC = datetime(2026, 9, 28, tzinfo=TR)
GUN_SAYISI = 91
DAKIKA = GUN_SAYISI * 1440
SON = DAKIKA
TEPE = 43 * 1440 + 720
DIP = 53 * 1440 + 720
SAGLIK_GUN = 5
SAGLIK_ADIM = 120

HIZ_DAGILIMI = [
    (None, 250, 0.10), (250, 500, 0.20), (500, 750, 0.25), (750, 1000, 0.25),
    (1000, 2000, 0.16), (2000, 5000, 0.03), (5000, None, 0.01),
]
CIFTLER = {
    "BTCUSDT": {
        "son": 94500, "hane": 2, "oynaklik": 0.0004, "ortak": 0.9, "islem": 0.62, "tutar": 800,
        "degisim": {1: 0.01, 7: -0.03, 30: 0.05, 90: 0.08, 91: 0.12},
        "capa": {TEPE: 100000, DIP: 80000}, "sinir": (80000, 100000),
    },
    "ETHUSDT": {
        "son": 3300, "hane": 2, "oynaklik": 0.0005, "ortak": 0.9, "islem": 0.33, "tutar": 500,
        "degisim": {1: 0.015, 7: -0.04, 30: 0.06, 90: 0.1, 91: 0.15},
        "capa": {TEPE: 3600, DIP: 2700}, "sinir": (2700, 3600),
    },
    "USDTTRY": {
        "son": 51.5, "hane": 3, "oynaklik": 0.00004, "ortak": 0.0, "islem": 0.04, "tutar": 20000,
        "degisim": {1: 0.0005, 7: 0.004, 30: 0.015, 90: 0.045, 91: 0.046},
        "capa": {}, "sinir": (1, 1000),
    },
    "PAXGTRY": {
        "son": 185000, "hane": 0, "oynaklik": 0.0002, "ortak": 0.3, "islem": 0.01, "tutar": 15000,
        "degisim": {1: -0.005, 7: 0.02, 30: 0.03, 90: 0.12, 91: 0.125},
        "capa": {}, "sinir": (1, 1000000),
    },
}


def yogunluk(saat):
    return 500 + 1500 * math.exp(-(((saat - 17) / 4) ** 2))


def fiyat_yolu(ayar, ortak, rastgele):
    capalar = {SON - gun * 1440: ayar["son"] / (1 + d) for gun, d in ayar["degisim"].items()}
    capalar.update(ayar["capa"])
    capalar[SON] = ayar["son"]
    noktalar = sorted(capalar.items())
    alt, ust = (math.log(s) for s in ayar["sinir"])
    kalan = math.sqrt(1 - ayar["ortak"] ** 2)
    yol = [math.log(noktalar[0][1])]
    for (t0, p0), (t1, p1) in zip(noktalar, noktalar[1:]):
        adim = [
            ayar["oynaklik"] * math.sqrt(yogunluk(t % 1440 // 60) / 1000)
            * (ayar["ortak"] * ortak[t] + kalan * rastgele.gauss(0, 1))
            for t in range(t0, t1)
        ]
        duzeltme = (math.log(p1 / p0) - sum(adim)) / (t1 - t0)
        ham = math.log(p0)
        for a in adim:
            ham += a + duzeltme
            yer = ham
            while yer > ust + 1e-12 or yer < alt - 1e-12:
                yer = 2 * ust - yer if yer > ust else 2 * alt - yer
            yol.append(yer)
    return [round(math.exp(v), ayar["hane"]) for v in yol]


def dilimler(ayar, yol, gunluk, bas, rastgele):
    satirlar = []
    for i in range(0, DAKIKA, 15):
        parca = yol[i:i + 16]
        r2 = sum(math.log(b / a) ** 2 for a, b in zip(parca, parca[1:]))
        islem = sum(
            max(1, round(yogunluk(t % 1440 // 60) * ayar["islem"] * gunluk[t // 1440] * rastgele.uniform(0.9, 1.1)))
            for t in range(i, i + 15)
        )
        satirlar.append([
            bas + i * 60, parca[0], max(parca), min(parca), parca[-1],
            islem, 15, round(r2 * 1e8, 3), 15, islem * ayar["tutar"],
        ])
    return satirlar


def uret():
    rastgele = random.Random(8273)
    bas = int(BASLANGIC.timestamp())
    ortak = [rastgele.gauss(0, 1) for _ in range(DAKIKA)]
    gunluk = [rastgele.uniform(0.8, 1.2) for _ in range(GUN_SAYISI)]
    semboller = {
        ad: dilimler(ayar, fiyat_yolu(ayar, ortak, rastgele), gunluk, bas, rastgele)
        for ad, ayar in CIFTLER.items()
    }
    return {
        "ornek": True,
        "baslangic": bas,
        "bitis": bas + DAKIKA * 60,
        "mum_sayisi": DAKIKA * len(CIFTLER),
        "islem_sayisi": sum(s[5] for liste in semboller.values() for s in liste),
        "bosluklar": [],
        "acik": [[bas + i * 60, 15] for i in range(0, DAKIKA, 15)],
        "semboller": semboller,
    }


def hiz_uret(piyasa):
    bas = piyasa["bitis"] - 7 * 86400
    islem = sum(s[5] for liste in piyasa["semboller"].values() for s in liste if s[0] >= bas)
    dagilim = [[alt, ust, round(islem * oran)] for alt, ust, oran in HIZ_DAGILIMI]
    dagilim[-1][2] += islem - sum(d[2] for d in dagilim)
    return {
        "ornek": True,
        "baslangic": bas,
        "bitis": piyasa["bitis"],
        "islem_sayisi": islem,
        "ortanca": {"toplam": 700, "varis": 120, "yazma": 580},
        "p95": {"toplam": 1940, "varis": 260, "yazma": 1700},
        "dagilim": dagilim,
    }


def saglik_uret(bitis):
    rastgele = random.Random(8274)
    satirlar = []
    for gun in range(bitis - SAGLIK_GUN * 86400, bitis, 86400):
        for t in range(gun + 10 * 3600, gun + 16 * 3600, SAGLIK_ADIM):
            tepe = t == bitis - 86400 + 15 * 3600
            gelen = 400 if tepe else round(60 + 40 * math.sin((t - gun) / 3600) + rastgele.uniform(-15, 15), 1)
            bekleyen = 120 if tepe else rastgele.choice([0] * 9 + [rastgele.randint(1, 40)])
            satirlar.append([t, gelen, gelen, round(1.4 + rastgele.uniform(-0.1, 0.1), 2), bekleyen, 1, 1, 1, 1, 1])
    anlar = [s[0] for s in satirlar]
    return {
        "ornek": True,
        "baslangic": anlar[0],
        "bitis": anlar[-1] + SAGLIK_ADIM,
        "adim": SAGLIK_ADIM,
        "bosluklar": [[a + SAGLIK_ADIM, b] for a, b in zip(anlar, anlar[1:]) if b - a > SAGLIK_ADIM],
        "satirlar": satirlar,
    }


def yaz(ad, icerik):
    (VERI / ad).write_text(json.dumps(icerik, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    piyasa = uret()
    yaz("piyasa.json", piyasa)
    yaz("hiz.json", hiz_uret(piyasa))
    yaz("saglik.json", saglik_uret(piyasa["bitis"]))
