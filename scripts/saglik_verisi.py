import json
import math
import time
from urllib.parse import urlencode
from urllib.request import urlopen

ADRES = "http://127.0.0.1:9090/api/v1/query_range"
ADIM = 120
GUN_SAYISI = 15
SORGULAR = {
    "gelen": 'sum(rate(market_messages_total{status="delivered"}[2m]))',
    "yazilan": "sum(rate(consumer_rows_inserted_total[2m]))",
    "gecikme": "histogram_quantile(0.95, sum(rate(consumer_e2e_latency_seconds_bucket[5m])) by (le))",
    "bekleyen": "sum(last_over_time(consumer_lag_messages[2m]))",
    "binance": "min(last_over_time(ws_connected[2m]))",
    "ingestor": 'min(last_over_time(up{instance="ingestor:8000"}[2m]))',
    "consumer": 'min(last_over_time(up{instance="consumer:8001"}[2m]))',
    "prometheus": 'min(last_over_time(up{job="prometheus"}[2m]))',
    "cadvisor": 'min(last_over_time(up{job="cadvisor"}[2m]))',
}
HANELER = {"gelen": 1, "yazilan": 1, "gecikme": 2, "bekleyen": 0}
DURUMLAR = ("binance", "ingestor", "consumer", "prometheus", "cadvisor")


def oku(sorgu, bas, son):
    parametre = urlencode({"query": sorgu, "start": bas, "end": son, "step": ADIM})
    with urlopen(f"{ADRES}?{parametre}", timeout=60) as yanit:
        sonuc = json.load(yanit)["data"]["result"]
    if not sonuc:
        return {}
    degerler = ((int(t), float(v)) for t, v in sonuc[0]["values"])
    return {t: v for t, v in degerler if math.isfinite(v)}


def yuvarla(deger, hane):
    if deger is None:
        return None
    return round(deger, hane) if hane else round(deger)


def akis_var(seriler, t):
    return bool(seriler["binance"].get(t) or seriler["gelen"].get(t))


def ozetle(seriler):
    satirlar = [
        [t - ADIM]
        + [yuvarla(seriler[ad].get(t), hane) for ad, hane in HANELER.items()]
        + [int(seriler[ad].get(t, 0)) for ad in DURUMLAR]
        for t in sorted(seriler["prometheus"])
        if akis_var(seriler, t)
    ]
    anlar = [s[0] for s in satirlar]
    return {
        "ornek": False,
        "baslangic": anlar[0] if anlar else None,
        "bitis": anlar[-1] + ADIM if anlar else None,
        "adim": ADIM,
        "bosluklar": [[a + ADIM, b] for a, b in zip(anlar, anlar[1:]) if b - a > ADIM],
        "satirlar": satirlar,
    }


if __name__ == "__main__":
    son = int(time.time()) // ADIM * ADIM
    bas = son - GUN_SAYISI * 86400
    seriler = {ad: oku(sorgu, bas, son) for ad, sorgu in SORGULAR.items()}
    print(json.dumps(ozetle(seriler), separators=(",", ":")))
