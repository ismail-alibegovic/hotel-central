#!/usr/bin/env bash
# Daily backup of the WordPress database and files on the hotel's own hosting (no paid service).
#
#   backup.sh <wordpress-dir> <backup-dir> [copies-to-keep]
#
# The backup directory must be outside the web root: the archives hold wp-config.php and personal data.
# The account quota is shared with e-mail, so nothing is written unless HC_MIN_FREE_MB (4096) would still be free
# afterwards, and only the newest copies are kept. If the quota cannot be read, nothing is written either.
# cPanel → Cron Jobs, once a night:
#   30 2 * * * PATH=/usr/local/bin:$PATH /bin/bash $HOME/bin/hc-backup.sh $HOME/public_html $HOME/backups/hotelcentral 5
# A non-zero exit and a message on stderr make cron e-mail the failure to the account's contact address.
# These copies stay on the same server: download one to the hotel's own computer regularly.
set -euo pipefail
umask 077

site=${1:?WordPress directory}
dest=${2:?backup directory}
keep=${3:-5}
reserve=${HC_MIN_FREE_MB:-4096}
[ -f "$site/wp-config.php" ] || { echo "No wp-config.php in $site" >&2; exit 1; }
[[ "$keep" =~ ^[1-9][0-9]*$ ]] || { echo "Copies to keep must be a whole number" >&2; exit 1; }
mkdir -p "$dest"
site=$(cd "$site" && pwd)
dest=$(cd "$dest" && pwd)
case "$dest/" in "$site"/*) echo "The backup directory must be outside the web root" >&2; exit 1 ;; esac

# Uncompressed sizes are used as the estimate, so the archives come out smaller than this.
free=$(uapi --output=json Quota get_quota_info 2>/dev/null | php -r '$j = json_decode(stream_get_contents(STDIN), true); $v = $j["result"]["data"]["megabytes_remain"] ?? null; if (is_numeric($v)) echo (int) $v;') || free=
[ -n "$free" ] || { echo "Cannot read the account quota; no backup written" >&2; exit 1; }
need=$(( $(du -smc "$site/wp-content" | tail -n 1 | cut -f1) + 200 ))
[ $(( free - need )) -ge "$reserve" ] || { echo "Not enough free space: ${free} MB free, the copy needs up to ${need} MB and ${reserve} MB stays reserved for e-mail" >&2; exit 1; }

work=$(mktemp -d "$dest/.part.XXXXXX")
trap 'rm -rf "$work"' EXIT

# Database access goes through a private option file, so the password never appears in the process list.
db=$(php -r '
	$c = file_get_contents($argv[1] . "/wp-config.php");
	$v = array();
	foreach (array("DB_NAME", "DB_USER", "DB_PASSWORD", "DB_HOST") as $k) {
		if (!preg_match("/define\s*\(\s*[\x27\x22]" . $k . "[\x27\x22]\s*,\s*([\x27\x22])((?:\\\\.|(?!\\1).)*)\\1/s", $c, $m)) { fwrite(STDERR, "$k not found\n"); exit(1); }
		$v[$k] = stripcslashes($m[2]);
	}
	$host = explode(":", $v["DB_HOST"], 2);
	$q = function ($s) { return "\"" . addcslashes($s, "\\\"") . "\""; };
	file_put_contents($argv[2], "[client]\nuser=" . $q($v["DB_USER"]) . "\npassword=" . $q($v["DB_PASSWORD"]) . "\nhost=" . $host[0] . "\n" . (isset($host[1]) ? "port=" . (int) $host[1] . "\n" : ""));
	echo $v["DB_NAME"];
' "$site" "$work/db.cnf")

dump=$(command -v mariadb-dump || command -v mysqldump)
"$dump" --defaults-extra-file="$work/db.cnf" --single-transaction --quick --no-tablespaces --default-character-set=utf8mb4 "$db" | gzip >"$work/database.sql.gz"
gzip -t "$work/database.sql.gz"
# A dump that stopped half way has no closing line.
gzip -dc "$work/database.sql.gz" | tail -n 3 | grep -q 'Dump completed' || { echo "Database dump is incomplete" >&2; exit 1; }

tar -czf "$work/files.tar.gz" -C "$site" wp-config.php wp-content $(cd "$site" && ls .htaccess .user.ini 2>/dev/null || true)
tar -tzf "$work/files.tar.gz" >/dev/null

rm "$work/db.cnf"
(cd "$work" && sha256sum database.sql.gz files.tar.gz >SHA256SUMS)
stamp=$(date +%Y-%m-%d_%H%M%S)
mv "$work" "$dest/$stamp"
# Old copies are removed only after a new good one exists. The names sort by date.
find "$dest" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' | sort -r | tail -n +"$((keep + 1))" | while IFS= read -r old; do rm -rf -- "$old"; done
echo "Backup written to $dest/$stamp"
