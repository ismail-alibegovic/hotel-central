#!/usr/bin/env bash
# Copies the plugin and the test into the local WordPress container and runs the integration tests.
# Needs DOCKER_HOST set and a container that holds /tmp/wp-cli.phar and /tmp/hc-import-context.php.
set -euo pipefail
cd "$(dirname "$0")/.."
c="${HC_WP_CONTAINER:-hc-candidate-wp}"
docker cp plugin/hotel-central-setup/. "$c:/var/www/html/wp-content/plugins/hotel-central-setup"
docker cp qa/requirements.test.php "$c:/tmp/requirements.test.php"
docker exec -u www-data "$c" php /tmp/wp-cli.phar transient delete pll_activation_redirect >/dev/null 2>&1 || true
docker exec -u www-data "$c" php /tmp/wp-cli.phar --require=/tmp/hc-import-context.php eval-file /tmp/requirements.test.php
