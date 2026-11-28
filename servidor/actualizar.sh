#!/bin/sh
# En srv1: baja lo último de GitHub y reinicia el sitio (los archivos subidos viven aparte en /srv/jenifferbragg/archivos).
set -e
cd /srv/jenifferbragg/repo && git pull -q --ff-only && docker restart goide-jenifferbragg >/dev/null && sleep 2 && curl -s -o /dev/null -w "sitio %{http_code}\n" http://127.0.0.1:3400/
