#!/usr/bin/env bash
# Daily backup of the WordPress database and files on the hotel's own hosting (no paid service).
#
#   backup.sh <wordpress-dir> <backup-dir> [days-to-keep]
#
# The backup directory must be outside the web root: the archives hold wp-config.php and personal data.
# cPanel → Cron Jobs, once a night:
#   30 2 * * * /bin/bash $HOME/bin/hc-backup.sh $HOME/public_html $HOME/backups/hotelcentral 5
# The account quota is also used by e-mail: choose the days to keep after measuring the first copy.
# A non-zero exit and a message on stderr make cron e-mail the failure to the account's contact address.
# These copies stay on the same server: download one to the hotel's own computer regularly.
set -euo pipefail
umask 077

site=${1:?WordPress directory}
dest=${2:?backup directory}
keep=${3:-14}
[ -f "$site/wp-config.php" ] || { echo "No wp-config.php in $site" >&2; exit 1; }
[[ "$keep" =~ ^[1-9][0-9]*$ ]] || { echo "Days to keep must be a whole number" >&2; exit 1; }
mkdir -p "$dest"
site=$(cd "$site" && pwd)
dest=$(cd "$dest" && pwd)
case "$dest/" in "$site"/*) echo "The backup directory must be outside the web root" >&2; exit 1 ;; esac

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
# Old copies are removed only after a new good one exists.
find "$dest" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' -mtime +"$keep" -exec rm -rf {} +
echo "Backup written to $dest/$stamp"
