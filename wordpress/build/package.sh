#!/usr/bin/env bash
# Builds the WordPress version from the Next.js site and packages the theme and plugin as zips (and for the Playground blueprint).
#  1. next build          → the prerendered pages and CSS of the Next.js site (.next/)
#  2. generate.mts        → pages, menus, settings and photos list (plugin data/site.json)
#  3. from-next.mts       → each page's <main> as Elementor containers and widgets with the same classes, the headers and
#                           footers, and the site's CSS and fonts for the theme
#  4. esbuild             → the interactive React parts (menu, booking bar, carousel, forms) as theme/assets/js/islands.js
set -euo pipefail
cd "$(dirname "$0")/../.."
[ "${SKIP_NEXT_BUILD:-}" = 1 ] || npx next build
npx tsx wordpress/build/generate.mts
npx tsx wordpress/build/from-next.mts
npx esbuild wordpress/islands/entry.tsx --bundle --minify --format=iife --target=es2019 --jsx=automatic \
  --tsconfig=tsconfig.json \
  --alias:next/link=./wordpress/islands/shims/next-link.tsx \
  --alias:next/image=./wordpress/islands/shims/next-image.tsx \
  --alias:next/navigation=./wordpress/islands/shims/next-navigation.ts \
  --define:process.env.NODE_ENV='"production"' --define:process.env='{}' \
  --outfile=wordpress/theme/hotel-central/assets/js/islands.js
mkdir -p wordpress/dist
rm -f wordpress/dist/hotel-central-theme.zip wordpress/dist/hotel-central-setup.zip
(cd wordpress/theme && zip -qr ../dist/hotel-central-theme.zip hotel-central)
(cd wordpress/plugin && zip -qr ../dist/hotel-central-setup.zip hotel-central-setup)
ls -la wordpress/dist
