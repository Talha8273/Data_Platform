import os
import sys
import json
import time
import signal
import logging
import psycopg2
from kafka import KafkaConsumer

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka-lab:29092")
KAFKA_TOPIC = os.getenv("KAFKA_TOPIC", "sensor-verileri")
DB_HOST = os.getenv("DB_HOST", "wanderlog-postgres-db")
DB_NAME = os.getenv("DB_NAME", "postgres")
DB_USER = os.getenv("DB_USER", "postgres")

def get_db_password():
    try:
        with open('/run/secrets/postgres_password', 'r') as f:
            return f.read().strip()
    except FileNotFoundError:
        return "postgres"

is_running = True

def graceful_shutdown(signum, frame):
    global is_running
    logging.info("Kapatma sinyali (SIGTERM/SIGINT) alındı. Zarifçe kapanış başlatılıyor...")
    is_running = False


signal.signal(signal.SIGINT, graceful_shutdown)
signal.signal(signal.SIGTERM, graceful_shutdown)

def initialize_db(conn):
    with conn.cursor() as cur:
        cur.execute("""
            CREATE TABLE IF NOT EXISTS raw_events (
                id SERIAL PRIMARY KEY,
                payload JSONB,
                kafka_offset BIGINT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
    conn.commit()
    logging.info("Veritabanı tablosu doğrulandı.")

def main():
    logging.info("Tüketici servisi başlatılıyor...")
    pg_password = get_db_password()
    
    while is_running:
        try:
            conn = psycopg2.connect(host=DB_HOST, database=DB_NAME, user=DB_USER, password=pg_password)
            logging.info("PostgreSQL bağlantısı başarılı.")
            break
        except Exception as e:
            logging.warning(f"DB bağlantı hatası: {e}. 5 saniye içinde tekrar deneniyor...")
            time.sleep(5)
            
    if not is_running:
        sys.exit(0)

    initialize_db(conn)
    logging.info(f"Connecting to Kafka broker at {KAFKA_BROKER}...")


    while is_running:
        try:
            consumer = KafkaConsumer(
                KAFKA_TOPIC,
                bootstrap_servers=[KAFKA_BROKER],
                group_id='pg-writer-group',
                auto_offset_reset='earliest',
                enable_auto_commit=False,
                value_deserializer=lambda x: json.loads(x.decode('utf-8')),
                consumer_timeout_ms=1000
            )
            logging.info("Kafka Consumer is active. Listening for messages.")
            break
        except Exception as e:
            logging.warning(f"Kafka connection failed: {e}. Retrying in 5 seconds...")
            time.sleep(5)
    try:
        while is_running:
            for msg in consumer:
                if not is_running:
                    break
                
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            "INSERT INTO raw_events (payload, kafka_offset) VALUES (%s, %s)",
                            (json.dumps(msg.value), msg.offset)
                        )
                    conn.commit()
                    consumer.commit()
                    logging.info(f"Processed and committed message offset {msg.offset}")
                except Exception as e:
                    conn.rollback()
                    logging.error(f"Critical error processing message: {e}")
                    
    finally:
        
        logging.info("Veri akışı durduruldu. Bağlantılar temizleniyor...")
        if 'consumer' in locals():
            consumer.close()
        if 'conn' in locals():
            conn.close()
        logging.info("Sistem güvenle kapatıldı.")
        sys.exit(0)

if __name__ == "__main__":
    main()
