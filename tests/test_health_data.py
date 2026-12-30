"""Sağlık panosunun verisini üreten betiği denetler."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("health_data", ROOT / "scripts" / "health_data.py")
health = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(health)


def series(**values):
    return {name: values.get(name, {}) for name in health.QUERIES}


def test_rows_gaps_and_missing_values():
    up = {1200: 1.0, 1320: 1.0, 1440: 1.0, 1800: 1.0}
    result = health.summarize(series(
        gelen={1200: 10.04, 1800: 3.26}, yazilan={1200: 10.0}, gecikme={1200: 1.234},
        bekleyen={1200: 7.0}, binance={1200: 1.0, 1320: 1.0, 1440: 0.0},
        ingestor=up, consumer=up, prometheus=up, cadvisor=up,
    ))
    assert result["satirlar"] == [
        [1080, 10.0, 10.0, 1.23, 7, 1, 1, 1, 1, 1],
        [1200, None, None, None, None, 1, 1, 1, 1, 1],
        [1680, 3.3, None, None, None, 0, 1, 1, 1, 1],
    ]
    assert result["bosluklar"] == [[1320, 1680]]
    assert (result["baslangic"], result["bitis"]) == (1080, 1800)


def test_no_measurements():
    result = health.summarize(series())
    assert result["satirlar"] == [] and result["baslangic"] is None


def test_page_reads_the_same_columns():
    text = (ROOT / "site" / "js" / "pano.js").read_text()
    assert f"[t, {', '.join(health.DECIMALS)}, ...durum]" in text
    assert "[" + ", ".join(f'"{name}"' for name in health.STATUSES) + "]" in text


def test_queries_use_known_metrics():
    source = "".join(path.read_text() for path in (ROOT / "services").glob("*/*/metrics.py"))
    metrics = ("market_messages", "consumer_rows_inserted", "consumer_e2e_latency_seconds", "consumer_lag_messages",
               "ws_connected")
    for name in metrics:
        assert name in source and any(name in query for query in health.QUERIES.values())
