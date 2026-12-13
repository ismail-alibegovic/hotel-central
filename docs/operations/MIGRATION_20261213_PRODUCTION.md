# Production migration, 13 December 2026

The old WordPress site was replaced by a clean WordPress install built from the approved design, on the same
hosting account. DNS, Microsoft 365, mailboxes and the booking services were not changed. Account names,
database names, paths and credentials are deliberately left out of this repository.

## Method

1. `wordpress/cutover/build.sh` produced the web root and database locally, and checked checksums, content and every legacy URL.
2. Files and database were uploaded next to the old site, which was kept untouched for rollback (retain until 12 January 2027).
3. Old files were moved out of the web root, the new files moved in, PHP set to 8.5.
4. A temporary maintenance gate stayed up until the checks passed, then was removed and indexing enabled.

The server `.htaccess` equals `wordpress/cutover/htaccess` plus the PHP handler block that cPanel appends.
`.user.ini` and the uploads `.htaccess` equal the files in `wordpress/cutover/`.

## Verification

`python3 wordpress/qa/live-check.py wordpress/qa/redirect-map.csv` covers legacy URLs, pages and assets,
canonical redirects, language tags, sitemap and blocked files. It only reads. One enquiry per language was
delivered to an approved test mailbox. Delivery to the hotel mailbox was not tested.

## Fixed after the migration

`build.sh` ran WP-CLI without HTTPS, so theme asset URLs were stored as `http://`. Production was corrected with
Elementor's *Replace URL* tool. The script now forces HTTPS for every WP-CLI call and fails if an insecure own
address remains in the dump. A Polylang language cache on production still holds two `http://` flag addresses;
no page outputs them, and saving a language in Polylang rebuilds the cache.

## Site Health: loopback and REST API warnings

Cause: not a server fault. The loopback test forwards the signed-in browser's cookies. An analytics cookie set by
the hosting control panel on the same host name contained a line break, and the web server answers such a header
with 400. Clearing that cookie made the loopback, REST API and Authorization header checks pass. It can return
after using the control panel; use a separate browser profile for hosting administration, or ignore the warning.

## Scheduled tasks

WP-Cron runs from visitor traffic. A due update check ran and was rescheduled, and no events were overdue.
A system cron job is not needed now; add one only if tasks start to lag.

## Caching and compression (proposal, not applied)

The server sends no compression and no expiry headers, and there is no page cache. The home page HTML is about
187 KB and compresses to about 30 KB. Step one, reversible, in `.htaccess` above the WordPress block:

```apache
<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript application/json image/svg+xml application/xml text/xml
</IfModule>
<IfModule mod_expires.c>
ExpiresActive On
ExpiresByType image/jpeg "access plus 1 month"
ExpiresByType image/png "access plus 1 month"
ExpiresByType image/webp "access plus 1 month"
ExpiresByType image/svg+xml "access plus 1 month"
ExpiresByType text/css "access plus 1 month"
ExpiresByType text/javascript "access plus 1 month"
ExpiresByType application/javascript "access plus 1 month"
ExpiresByType font/woff2 "access plus 1 year"
</IfModule>
```

HTML gets no expiry, so Elementor edits, the language cookie and the form behave as before. A photo replaced under
the same file name could stay cached in a visitor's browser for up to a month. Step two, only if pages are still
slow, is a free page cache plugin, tested for language switching, the enquiry form and Elementor publishing.
