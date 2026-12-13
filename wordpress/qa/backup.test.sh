#!/usr/bin/env bash
# Space and retention guards of cutover/backup.sh, inside a container with PHP, tar and a dump client.
#   backup.test.sh <path-to-backup.sh>
# The dump client and the quota are stand-ins, so no database is needed.
set -u
script=$1
root=$(mktemp -d)
pass=0 fail=0
check() { if eval "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL $1"; fi; }
mkdir -p "$root/site/wp-content" "$root/bin"
printf "<?php\ndefine( 'DB_NAME', 'n' );\ndefine( 'DB_USER', 'u' );\ndefine( 'DB_PASSWORD', 'p' );\ndefine( 'DB_HOST', 'localhost' );\n" >"$root/site/wp-config.php"
printf '#!/bin/sh\necho "-- Dump completed"\n' >"$root/bin/mariadb-dump"
printf '#!/bin/sh\necho "{\\"result\\":{\\"data\\":{\\"megabytes_remain\\":\\"$FAKE_FREE\\"}}}"\n' >"$root/bin/uapi"
chmod +x "$root/bin/"*
export PATH="$root/bin:$PATH"
copies() { find "$root/bk" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' 2>/dev/null | wc -l | tr -d ' '; }
run() { FAKE_FREE=$1 bash "$script" "$root/site" "$root/bk" "${2:-3}" >"$root/out" 2>&1; }

run 9000; check "a copy is made when there is room" '[ $? -eq 0 ] && [ $(copies) = 1 ]'
run 4000; rc=$?; check "refused when the reserve for e-mail would be touched" '[ $rc -ne 0 ] && [ $(copies) = 1 ] && grep -q "Not enough" "$root/out"'
run ''; rc=$?; check "refused when the quota cannot be read" '[ $rc -ne 0 ] && [ $(copies) = 1 ]'
for i in 1 2 3 4; do sleep 1; run 9000; done
check "only the newest copies are kept" '[ $(copies) = 3 ]'
mkdir "$root/bk/keep-me"; sleep 1; run 9000
check "other folders are never removed" '[ -d "$root/bk/keep-me" ]'
check "no half-written folder stays" '[ -z "$(ls -A "$root/bk" | grep part)" ]'
rm -rf "$root"
echo "passed $pass, failed $fail"
[ $fail -eq 0 ]
