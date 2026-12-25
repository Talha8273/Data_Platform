#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib/common.sh

DATA_SERVICES=(postgres kafka airflow grafana prometheus)
CONFIG_SERVICES=(prometheus alertmanager grafana)
SETTLE_SECONDS="${SETTLE_SECONDS:-150}"
RETRY_SECONDS="${RETRY_SECONDS:-60}"
SMOKE_ATTEMPTS=3
ALLOW_IMAGE_CHANGE="${ALLOW_IMAGE_CHANGE:-}"

unset APP_VERSION
switched=false

say() { printf '\n== %s\n' "$1"; }
stop() {
  echo "DURDU  $1" >&2
  exit 1
}

read_version() { sed -n 's/^APP_VERSION=//p' .env | tail -1; }

write_version() {
  if grep -q '^APP_VERSION=' .env; then
    sed -i "s/^APP_VERSION=.*/APP_VERSION=$1/" .env
  else
    printf '\nAPP_VERSION=%s\n' "$1" >> .env
  fi
}

check_data_images() {
  local compose service running
  for service in "${DATA_SERVICES[@]}"; do
    [ "$service" != "$ALLOW_IMAGE_CHANGE" ] || continue
    running=$(docker inspect -f '{{.Config.Image}}' "dp-$service")
    for compose in "$(<docker-compose.yml)" "$new_compose"; do
      grep -qE "^ +image: ${running//./\\.}\$" <<<"$compose" \
        || stop "$service imajı değişiyor (çalışan: $running): docs/yayinlama.md, Veri tutan servisler"
    done
  done
}

keep_running_images() {
  local service
  for service in "${APP_SERVICES[@]}"; do
    docker tag "$(docker inspect -f '{{.Image}}' "dp-$service")" "$(app_image "$service")"
    old_images+=("$(app_image "$service")")
  done
}

new_release() { APP_VERSION="$version" docker compose --project-directory . -f - "$@" <<<"$new_compose"; }

pull_images() {
  local service image
  new_release pull --quiet
  for service in "${APP_SERVICES[@]}"; do
    image=$(new_release config --images "$service" | grep -- "-$service")
    docker image inspect "$image" > /dev/null || stop "$image indirilemedi"
  done
}

start_services() {
  local service changed=()
  docker compose up -d --no-build --remove-orphans || return 1
  for service in "${CONFIG_SERVICES[@]}"; do
    git diff --quiet "$old_commit" "$new_commit" -- "config/$service" || changed+=("$service")
  done
  if [ "${#changed[@]}" -gt 0 ]; then
    docker compose up -d --no-build --no-deps --force-recreate "${changed[@]}"
  fi
}

verify() {
  local attempt
  echo "Servislerin oturması bekleniyor ($SETTLE_SECONDS sn)"
  sleep "$SETTLE_SECONDS"
  for ((attempt = 1; attempt <= SMOKE_ATTEMPTS; attempt++)); do
    bash scripts/smoke_test.sh && return 0
    if [ "$attempt" -lt "$SMOKE_ATTEMPTS" ]; then
      echo "Deneme $attempt/$SMOKE_ATTEMPTS başarısız; $RETRY_SECONDS sn sonra yinelenecek"
      sleep "$RETRY_SECONDS"
    fi
  done
  return 1
}

on_exit() {
  local status=$?
  [ "$switched" = true ] || exit "$status"
  set +e
  trap '' HUP INT TERM
  say "Güncelleme başarısız; önceki sürüme dönülüyor"
  if git checkout --quiet "$old_ref" && write_version "$old_version" && start_services && verify; then
    say "Önceki sürüm çalışıyor: $old_name"
  else
    say "GERİ DÖNÜŞ TAMAMLANAMADI: docs/yayinlama.md, Elle geri dönüş"
  fi
  exit 1
}

remove_old_images() {
  local service image keep
  for service in "${APP_SERVICES[@]}"; do
    keep=$(app_image "$service")
    docker image ls --format '{{.Repository}}:{{.Tag}}' "${keep%:*}" \
      | { grep -vxF -e "$keep" -e "$(printf '%s\n' "${old_images[@]}")" || true; } \
      | while read -r image; do docker image rm "$image" > /dev/null || true; done
  done
}

main() {
  version=${1:-}
  [[ "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "kullanım: bash scripts/update.sh v1.2.3"

  mkdir -p backups
  exec 9> backups/update.lock
  flock -n 9 || stop "başka bir güncelleme sürüyor"

  say "Ön kontrol"
  [ -f .env ] || stop ".env bulunamadı"
  [ -z "$(git status --porcelain --untracked-files=no)" ] || stop "kaydedilmemiş dosya değişikliği var: git status"
  git fetch --quiet --tags origin
  new_commit=$(git rev-parse --verify --quiet "refs/tags/$version^{commit}") || stop "$version etiketi bulunamadı"
  new_compose=$(git show "$new_commit:docker-compose.yml")
  old_commit=$(git rev-parse HEAD)
  old_ref=$(git symbolic-ref --short -q HEAD || echo "$old_commit")
  old_version=$(read_version)
  old_name=${old_version:-$(git rev-parse --short HEAD)}
  if [ "$version" = "$old_version" ] && [ "$new_commit" = "$old_commit" ]; then
    echo "$version zaten kurulu"
    exit 0
  fi
  check_data_images
  bash scripts/smoke_test.sh || stop "sistem güncellemeden önce hatalı; önce hataları giderin"

  say "İmajlar indiriliyor: $version"
  pull_images
  old_images=()
  keep_running_images

  say "Yedek alınıyor"
  bash scripts/backup_postgres.sh

  say "Geçiliyor: $old_name → $version"
  trap on_exit EXIT
  trap 'exit 1' HUP INT TERM
  switched=true
  git -c advice.detachedHead=false checkout --quiet "$version"
  write_version "$version"
  start_services
  verify
  switched=false

  remove_old_images
  say "Güncelleme tamamlandı: $version"
  exit 0
}

main "$@"
