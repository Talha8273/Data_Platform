import json
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "site" / "veri"
TURKEY = timezone(timedelta(hours=3))
START = datetime(2026, 9, 28, tzinfo=TURKEY)
DAYS = 91
MINUTES = DAYS * 1440
PEAK = 43 * 1440 + 720
TROUGH = 53 * 1440 + 720
HEALTH_DAYS = 5
HEALTH_STEP = 120

LATENCY_SHARES = [
    (None, 250, 0.10), (250, 500, 0.20), (500, 750, 0.25), (750, 1000, 0.25),
    (1000, 2000, 0.16), (2000, 5000, 0.03), (5000, None, 0.01),
]
SYMBOLS = {
    "BTCUSDT": {
        "last": 94500, "decimals": 2, "volatility": 0.0004, "shared": 0.9, "trades": 0.62, "amount": 800,
        "changes": {1: 0.01, 7: -0.03, 30: 0.05, 90: 0.08, 91: 0.12},
        "anchors": {PEAK: 100000, TROUGH: 80000}, "limits": (80000, 100000),
    },
    "ETHUSDT": {
        "last": 3300, "decimals": 2, "volatility": 0.0005, "shared": 0.9, "trades": 0.33, "amount": 500,
        "changes": {1: 0.015, 7: -0.04, 30: 0.06, 90: 0.1, 91: 0.15},
        "anchors": {PEAK: 3600, TROUGH: 2700}, "limits": (2700, 3600),
    },
    "USDTTRY": {
        "last": 51.5, "decimals": 3, "volatility": 0.00004, "shared": 0.0, "trades": 0.04, "amount": 20000,
        "changes": {1: 0.0005, 7: 0.004, 30: 0.015, 90: 0.045, 91: 0.046},
        "anchors": {}, "limits": (1, 1000),
    },
    "PAXGTRY": {
        "last": 185000, "decimals": 0, "volatility": 0.0002, "shared": 0.3, "trades": 0.01, "amount": 15000,
        "changes": {1: -0.005, 7: 0.02, 30: 0.03, 90: 0.12, 91: 0.125},
        "anchors": {}, "limits": (1, 1000000),
    },
}


def activity(minute):
    hour = minute % 1440 // 60
    return 500 + 1500 * math.exp(-(((hour - 17) / 4) ** 2))


def reflect(value, low, high):
    while value > high + 1e-12 or value < low - 1e-12:
        value = 2 * high - value if value > high else 2 * low - value
    return value


def price_path(config, shared_moves, rng):
    anchors = {MINUTES - day * 1440: config["last"] / (1 + change) for day, change in config["changes"].items()}
    anchors.update(config["anchors"])
    anchors[MINUTES] = config["last"]
    points = sorted(anchors.items())
    low, high = (math.log(limit) for limit in config["limits"])
    own_weight = math.sqrt(1 - config["shared"] ** 2)
    path = [math.log(points[0][1])]
    for (t0, p0), (t1, p1) in zip(points, points[1:]):
        moves = [
            config["volatility"] * math.sqrt(activity(t) / 1000)
            * (config["shared"] * shared_moves[t] + own_weight * rng.gauss(0, 1))
            for t in range(t0, t1)
        ]
        correction = (math.log(p1 / p0) - sum(moves)) / (t1 - t0)
        level = math.log(p0)
        for move in moves:
            level += move + correction
            path.append(reflect(level, low, high))
    return [round(math.exp(value), config["decimals"]) for value in path]


def build_slices(config, path, daily_factors, start, rng):
    rows = []
    for i in range(0, MINUTES, 15):
        prices = path[i:i + 16]
        squares = sum(math.log(b / a) ** 2 for a, b in zip(prices, prices[1:]))
        trades = sum(
            max(1, round(activity(t) * config["trades"] * daily_factors[t // 1440] * rng.uniform(0.9, 1.1)))
            for t in range(i, i + 15)
        )
        rows.append([
            start + i * 60, prices[0], max(prices), min(prices), prices[-1],
            trades, 15, round(squares * 1e8, 3), 15, trades * config["amount"],
        ])
    return rows


def market_data():
    rng = random.Random(8273)
    start = int(START.timestamp())
    shared_moves = [rng.gauss(0, 1) for _ in range(MINUTES)]
    daily_factors = [rng.uniform(0.8, 1.2) for _ in range(DAYS)]
    symbols = {
        name: build_slices(config, price_path(config, shared_moves, rng), daily_factors, start, rng)
        for name, config in SYMBOLS.items()
    }
    return {
        "ornek": True,
        "baslangic": start,
        "bitis": start + MINUTES * 60,
        "mum_sayisi": MINUTES * len(SYMBOLS),
        "islem_sayisi": sum(row[5] for rows in symbols.values() for row in rows),
        "bosluklar": [],
        "acik": [[start + i * 60, 15] for i in range(0, MINUTES, 15)],
        "semboller": symbols,
    }


def latency_data(market):
    start = market["bitis"] - 7 * 86400
    trades = sum(row[5] for rows in market["semboller"].values() for row in rows if row[0] >= start)
    histogram = [[low, high, round(trades * share)] for low, high, share in LATENCY_SHARES]
    histogram[-1][2] += trades - sum(bucket[2] for bucket in histogram)
    return {
        "ornek": True,
        "baslangic": start,
        "bitis": market["bitis"],
        "islem_sayisi": trades,
        "ortanca": {"toplam": 700, "varis": 120, "yazma": 580},
        "p95": {"toplam": 1940, "varis": 260, "yazma": 1700},
        "dagilim": histogram,
    }


def health_data(end):
    rng = random.Random(8274)
    rows = []
    for day in range(end - HEALTH_DAYS * 86400, end, 86400):
        for t in range(day + 10 * 3600, day + 16 * 3600, HEALTH_STEP):
            is_peak = t == end - 86400 + 15 * 3600
            rate = 400 if is_peak else round(60 + 40 * math.sin((t - day) / 3600) + rng.uniform(-15, 15), 1)
            lag = 120 if is_peak else rng.choice([0] * 9 + [rng.randint(1, 40)])
            rows.append([t, rate, rate, round(1.4 + rng.uniform(-0.1, 0.1), 2), lag, 1, 1, 1, 1, 1])
    times = [row[0] for row in rows]
    return {
        "ornek": True,
        "baslangic": times[0],
        "bitis": times[-1] + HEALTH_STEP,
        "adim": HEALTH_STEP,
        "bosluklar": [[a + HEALTH_STEP, b] for a, b in zip(times, times[1:]) if b - a > HEALTH_STEP],
        "satirlar": rows,
    }


def write(name, content):
    (DATA_DIR / name).write_text(json.dumps(content, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    market = market_data()
    write("piyasa.json", market)
    write("hiz.json", latency_data(market))
    write("saglik.json", health_data(market["bitis"]))


if __name__ == "__main__":
    main()
