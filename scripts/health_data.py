import json
import math
import time
from urllib.parse import urlencode
from urllib.request import urlopen

PROMETHEUS_URL = "http://127.0.0.1:9090/api/v1/query_range"
STEP = 120
DAYS = 15
QUERIES = {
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
DECIMALS = {"gelen": 1, "yazilan": 1, "gecikme": 2, "bekleyen": 0}
STATUSES = ("binance", "ingestor", "consumer", "prometheus", "cadvisor")


def query_range(query, start, end):
    parameters = urlencode({"query": query, "start": start, "end": end, "step": STEP})
    with urlopen(f"{PROMETHEUS_URL}?{parameters}", timeout=60) as response:
        result = json.load(response)["data"]["result"]
    if not result:
        return {}
    values = ((int(t), float(value)) for t, value in result[0]["values"])
    return {t: value for t, value in values if math.isfinite(value)}


def round_value(value, decimals):
    if value is None:
        return None
    return round(value, decimals) if decimals else round(value)


def has_flow(series, t):
    return bool(series["binance"].get(t) or series["gelen"].get(t))


def summarize(series):
    rows = [
        [t - STEP]
        + [round_value(series[name].get(t), decimals) for name, decimals in DECIMALS.items()]
        + [int(series[name].get(t, 0)) for name in STATUSES]
        for t in sorted(series["prometheus"])
        if has_flow(series, t)
    ]
    times = [row[0] for row in rows]
    return {
        "ornek": False,
        "baslangic": times[0] if times else None,
        "bitis": times[-1] + STEP if times else None,
        "adim": STEP,
        "bosluklar": [[a + STEP, b] for a, b in zip(times, times[1:]) if b - a > STEP],
        "satirlar": rows,
    }


def main():
    end = int(time.time()) // STEP * STEP
    start = end - DAYS * 86400
    series = {name: query_range(query, start, end) for name, query in QUERIES.items()}
    print(json.dumps(summarize(series), separators=(",", ":")))


if __name__ == "__main__":
    main()
