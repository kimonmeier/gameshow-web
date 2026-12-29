#!/usr/bin/env bash
# Startet das Image kurz und prüft, ob der Server antwortet und jedes Spiel annimmt.
# Ein Spiel mit falscher Unterschrift fehlt in seiner Liste.
set -euo pipefail

id=$(docker run -d "$1")
trap 'docker rm -f -v "$id" > /dev/null' EXIT

for _ in $(seq 30); do
	state=$(docker inspect -f '{{.State.Health.Status}}' "$id")
	[ "$state" = healthy ] && break
	sleep 1
done
docker logs "$id" 2>&1 | grep -v GAMEMASTER_SECRET || true
[ "$state" = healthy ] || { echo "Der Server antwortet nicht."; exit 1; }

there=$(docker exec "$id" sh -c 'ls spiele | wc -l')
loaded=$(docker logs "$id" 2> /dev/null | sed -n 's/^Spiele: //p' | awk -F', ' '$0 != "keine" { print NF }')
echo "${loaded:-0} von $there Spielen angenommen"
[ "$there" -gt 0 ] && [ "${loaded:-0}" = "$there" ]
