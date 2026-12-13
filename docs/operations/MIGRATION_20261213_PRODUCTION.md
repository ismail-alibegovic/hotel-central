# Production migration, 13 December 2026

The site was moved to a clean WordPress install built from the approved design. DNS, mail and booking services
were not part of the change. Account names, server paths, credentials and security status are deliberately left
out of this repository.

## Deployment

`wordpress/cutover/build.sh` builds the web root and database locally and checks checksums, content and every
legacy URL. `wordpress/cutover/` holds the server files: `htaccess`, `user.ini` and `uploads.htaccess`. The host
adds its own PHP handler to `.htaccess`; keep that block when replacing the file.

After any change run `python3 wordpress/qa/live-check.py wordpress/qa/redirect-map.csv`. It only reads.

## Compression and caching

PHP runs over FastCGI, so pages are compressed by `zlib.output_compression` and static text files by
`mod_deflate`. Only files served from disk get `Cache-Control`:

| Files | Browser may reuse for |
|---|---|
| CSS and JS with `?ver=` | 7 days |
| CSS and JS without it | 1 hour |
| Images | 1 day |
| Fonts | 30 days |

Pages, wp-admin, the REST API and forms get none. Elementor changes `?ver=` when it regenerates a stylesheet.
Raise the theme version when theme CSS or JS changes. A photo replaced under the same file name can stay in a
visitor's browser for a day.

## Site Health loopback warning

The loopback test forwards the browser's cookies. A cookie set by another tool on the same host name can contain
characters the web server rejects with 400. Run the check from a separate browser profile before investigating
the server.
