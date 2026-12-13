#!/usr/bin/env bash
# Builds an upload-ready production bundle (web root + database) for a host without shell access.
# Runs in throwaway local containers; it never connects to the production server.
#
# usage: build.sh <release zip> <output dir> <admin email> <enquiry test recipient>
# Set HC_ADMIN_USER to choose the administrator name; do not commit it.
set -euo pipefail

zip_in="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
mkdir -p "$2"; out="$(cd "$2" && pwd)"
admin_email="$3"; test_recipient="$4"
admin_user="${HC_ADMIN_USER:-hc-admin}"
url=https://www.hotelcentral.ba
src="${HC_PLUGIN_SOURCE:-hc-candidate-wp}"   # container holding wp-cli, Elementor, Polylang, Hello Elementor
net=hc-cutover; web=hc-cutover-web; db=hc-cutover-db

stage="$(mktemp -d)"
cleanup() { docker rm -f "$web" "$db" >/dev/null 2>&1 || true; docker network rm "$net" >/dev/null 2>&1 || true; rm -rf "$stage"; }
trap cleanup EXIT
cleanup; stage="$(mktemp -d)"

rand() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c "$1" || true; }
db_pass="$(rand 32)"; admin_pass="$(rand 28)"; prefix="hc$(rand 6 | tr 'A-Z' 'a-z')_"

docker network create "$net" >/dev/null
docker run -d --name "$db" --network "$net" -e MARIADB_DATABASE=wp -e MARIADB_USER=wp \
  -e MARIADB_PASSWORD="$db_pass" -e MARIADB_RANDOM_ROOT_PASSWORD=1 mariadb:10.11 >/dev/null
docker run -d --name "$web" --network "$net" wordpress:php8.5-apache sleep infinity >/dev/null

unzip -q "$zip_in" -d "$stage/release"
docker cp "$src:/tmp/wp-cli.phar" "$stage/wp-cli.phar"
for p in plugins/elementor plugins/polylang themes/hello-elementor; do
  mkdir -p "$stage/$(dirname "$p")"; docker cp "$src:/var/www/html/wp-content/$p" "$stage/$p"
done
docker exec "$web" mkdir -p /build/site /build/in
docker cp "$stage/wp-cli.phar" "$web:/build/wp-cli.phar"
docker cp "$stage/release/." "$web:/build/in/"
docker exec "$web" sh -c 'cp -a /usr/src/wordpress/. /build/site/ && rm -rf /build/site/wp-content/plugins/* /build/site/wp-content/themes/* /build/site/wp-config-docker.php'
docker cp "$stage/plugins/." "$web:/build/site/wp-content/plugins/"
docker cp "$stage/themes/." "$web:/build/site/wp-content/themes/"

# The command line has no TLS; without this, WordPress stores its own asset URLs as http://.
docker exec "$web" sh -c 'echo "<?php \$_SERVER[\"HTTPS\"] = \"on\";" > /build/https.php'
php_cli='php -d memory_limit=512M -d auto_prepend_file=/build/https.php'
wp() { docker exec "$web" $php_cli /build/wp-cli.phar --allow-root --path=/build/site "$@"; }

until docker exec "$db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1; do sleep 2; done
wp config create --dbname=wp --dbuser=wp --dbpass="$db_pass" --dbhost="$db" --dbprefix="$prefix" >/dev/null
printf '%s\n' "$admin_pass" | docker exec -i "$web" $php_cli /build/wp-cli.phar --allow-root --path=/build/site \
  core install --url="$url" --title='Hotel Central' --admin_user="$admin_user" --admin_email="$admin_email" \
  --skip-email --prompt=admin_password >/dev/null
# wp-cli guesses the address from the local folder name, so set it explicitly before the import.
wp option update home "$url"
wp option update siteurl "$url"
wp option update blog_public 0
wp plugin install two-factor
wp plugin activate elementor polylang two-factor
wp transient delete pll_activation_redirect elementor_activation_redirect >/dev/null 2>&1 || true
wp transient delete --all >/dev/null
wp theme install /build/in/hotel-central-theme.zip --force
wp plugin install /build/in/hotel-central-setup.zip --activate --force
docker exec "$web" sh -c 'cat > /build/import.php <<"PHP"
<?php define( "WP_ADMIN", true );
PHP'
wp --require=/build/import.php --user="$admin_user" eval "hc_site_import('/build/in/media/');"
wp rewrite structure '/%postname%/'
wp post list --post_type=page --post_status=publish --format=count

echo "--- integrity (official checksums)"
wp core verify-checksums
# A download hiccup makes wp-cli skip a plugin and still exit 0, so require all three.
for try in 1 2 3 4 5; do
  report="$(wp plugin verify-checksums elementor polylang two-factor 2>&1)" || true
  grep -q 'Verified 3 of 3 plugins' <<<"$report" && break
  sleep 10
done
echo "$report"
grep -q 'Verified 3 of 3 plugins' <<<"$report"
wp core version; wp plugin list --fields=name,version,status; wp theme list --fields=name,version,status
wp user list --fields=user_login,roles

# Smoke test under the production host name before packaging.
docker exec "$web" sh -c 'sed -i "s#DocumentRoot /var/www/html#DocumentRoot /build/site#" /etc/apache2/sites-available/000-default.conf
printf "<Directory /build/site>\nAllowOverride All\nRequire all granted\n</Directory>\n" > /etc/apache2/conf-enabled/cutover.conf
a2enmod rewrite >/dev/null; chown -R www-data:www-data /build/site'
# There is no TLS locally, so the smoke test runs without the HTTPS/www block.
sed '/# BEGIN canonical/,/# END canonical/d' "$(dirname "$0")/htaccess" > "$stage/htaccess.smoke"
docker cp "$stage/htaccess.smoke" "$web:/build/site/.htaccess"
docker exec "$web" sed -i "s#^<?php#<?php \$_SERVER['HTTPS'] = 'on';#" /build/site/wp-config.php
docker exec "$web" apachectl start >/dev/null 2>&1
docker cp "$(dirname "$0")/smoke.php" "$web:/build/smoke.php"
docker cp "$(dirname "$0")/../qa/redirect-map.csv" "$web:/build/redirect-map.csv"
docker exec "$web" php /build/smoke.php

# Package: production config, hardening files, no test-only changes.
docker exec "$web" rm -f /build/site/wp-config.php /build/site/wp-content/debug.log
wp db check >/dev/null 2>&1 || true
docker exec "$db" sh -c "mariadb-dump --single-transaction --no-tablespaces -uwp -p'$db_pass' wp" > "$out/database.sql"
# Newer mariadb-dump adds a first line that MySQL and older phpMyAdmin reject.
sed -i.bak '1{/sandbox mode/d;}' "$out/database.sql" && rm "$out/database.sql.bak"

if grep -qE '127\.0\.0\.1|localhost:|www\.hotelcentral\.ba\\?/site\\?/|/build/site' "$out/database.sql"; then echo 'local address left in database' >&2; exit 1; fi
# Insecure own URLs (plain or JSON-escaped) cause mixed content once the site is served over HTTPS.
if grep -qE 'http:(\\*/){2}www\.hotelcentral\.ba' "$out/database.sql"; then echo 'insecure site address left in database' >&2; exit 1; fi

gzip -kf "$out/database.sql"

salts="$(for k in AUTH_KEY SECURE_AUTH_KEY LOGGED_IN_KEY NONCE_KEY AUTH_SALT SECURE_AUTH_SALT LOGGED_IN_SALT NONCE_SALT; do printf "define( '%s', '%s' );\n" "$k" "$(rand 64)"; done)"
cat > "$stage/wp-config.php" <<PHP
<?php
// Fill in the three database values created in cPanel.
define( 'DB_NAME', 'FILL_DB_NAME' );
define( 'DB_USER', 'FILL_DB_USER' );
define( 'DB_PASSWORD', 'FILL_DB_PASSWORD' );
define( 'DB_HOST', 'localhost' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
$salts
\$table_prefix = '$prefix';
define( 'WP_ENVIRONMENT_TYPE', 'production' );
define( 'DISALLOW_FILE_EDIT', true );
define( 'FORCE_SSL_ADMIN', true );
define( 'WP_DEBUG', false );
// Test recipient first. After the delivery test, change to the official hotel address.
define( 'HC_ENQUIRY_RECIPIENT', '$test_recipient' );
define( 'HC_ENQUIRY_FROM', 'info@hotelcentral.ba' );
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', __DIR__ . '/' );
}
require_once ABSPATH . 'wp-settings.php';
PHP
docker cp "$stage/wp-config.php" "$web:/build/site/wp-config.php"
docker cp "$(dirname "$0")/htaccess" "$web:/build/site/.htaccess"
docker cp "$(dirname "$0")/user.ini" "$web:/build/site/.user.ini"
docker cp "$(dirname "$0")/uploads.htaccess" "$web:/build/site/wp-content/uploads/.htaccess"
docker exec "$web" sh -c 'cd /build/site && find . -type d -exec chmod 755 {} + && find . -type f -exec chmod 644 {} + && chmod 600 wp-config.php
php -r '"'"'$z=new ZipArchive;$z->open("/build/web.zip",ZipArchive::CREATE);foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator(".",FilesystemIterator::SKIP_DOTS)) as $f){$n=substr($f->getPathname(),2);$z->addFile($f->getPathname(),$n);$z->setExternalAttributesName($n,ZipArchive::OPSYS_UNIX,fileperms($f->getPathname())<<16);}$z->close();'"'"
docker cp "$web:/build/web.zip" "$out/web-root.zip"
( umask 077; printf 'admin user: %s\nadmin password (change at first login): %s\n' "$admin_user" "$admin_pass" > "$out/ADMIN-LOGIN.txt" )
( cd "$out" && shasum -a 256 web-root.zip database.sql database.sql.gz > SHA256SUMS.txt && chmod 600 web-root.zip database.sql database.sql.gz )
ls -l "$out"
