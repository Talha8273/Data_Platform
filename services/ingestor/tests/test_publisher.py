from types import SimpleNamespace

import pytest
from market_ingestor import metrics
from market_ingestor.publisher import Publisher


@pytest.mark.parametrize("error, lost", [("zaman aşımı", 1), (None, 0)])
def test_undelivered_message_is_counted_as_dropped(error, lost):
    counter = metrics.DROPPED.labels(reason="delivery_failed")
    before = counter._value.get()
    publisher = Publisher(SimpleNamespace(last_ack=None))
    publisher._on_delivery(error, SimpleNamespace(latency=lambda: 0.01))
    assert counter._value.get() - before == lost
