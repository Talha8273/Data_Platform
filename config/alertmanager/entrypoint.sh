#!/bin/sh
set -eu

sed \
  -e "s|__SMTP_SMARTHOST__|$SMTP_SMARTHOST|" \
  -e "s|__SMTP_FROM__|$SMTP_FROM|" \
  -e "s|__SMTP_USER__|$SMTP_USER|" \
  -e "s|__SMTP_REQUIRE_TLS__|$SMTP_REQUIRE_TLS|" \
  -e "s|__ALERT_EMAIL_TO__|$ALERT_EMAIL_TO|" \
  /etc/alertmanager/alertmanager.yml.tmpl > /tmp/alertmanager.yml

exec /bin/alertmanager --config.file=/tmp/alertmanager.yml --storage.path=/alertmanager
