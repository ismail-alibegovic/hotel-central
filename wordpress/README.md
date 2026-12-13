# Hotel Central in WordPress

The child theme preserves the design and interactive components of the Hotel Central Next.js site. The import creates 19 English and 19 Bosnian pages linked by Polylang Free. Elementor Free edits page content and footer templates. The Hotel Central setup plugin provides the import, four interactive widgets, contact settings, enquiry handling, metadata and redirect rules.

## Install on a clean WordPress site

1. Use a clean WordPress install, its own database and database user, and a PHP version tested with the installed releases. The local candidate used PHP 8.5, WordPress 7.2, Elementor 4.4.3, Hello Elementor 3.5.2 and Polylang 3.9.3.
2. Install Hello Elementor, Elementor Free and Polylang Free from WordPress.org. Activate both plugins. Skip Polylang’s setup wizard and Elementor’s onboarding; the import creates the languages and settings.
3. Upload and activate `dist/hotel-central-theme.zip` as a theme and `dist/hotel-central-setup.zip` as a plugin.
4. Place the media from the same build in a readable directory outside the web root. Preserve its `images/` hierarchy. In **Tools → Hotel Central import**, supply the absolute path to the media directory. Use a clean database. A failed media import stops before pages are created and can be retried after correcting media access.
5. Save **Settings → Permalinks** with the post-name structure. The import activates the Hotel Central child theme itself; confirm it in **Appearance → Themes**. Open both homepages after the first web request.
6. Configure the approved mail transport and recipient before enabling delivery. Set `HC_ENQUIRY_FROM` to a sender authorized by the transport and `HC_ENQUIRY_RECIPIENT` to the official recipient. The form sends through `wp_mail` with the visitor’s address as Reply-To. Delivery requires an explicit recipient in every environment. Choose the hotel's existing authenticated Microsoft 365 transport and a sender it authorizes. WordPress privacy copy names the hotel's Microsoft 365 mailbox. Use a mail sink for automated tests.

The importer updates site configuration and removes three stock-content slugs. Use a fresh install for a full import and take a database snapshot before a replacement import.

## What staff edit

- Open **Pages → Edit with Elementor** and use the widget Content tab for text, photos and links. Use Elementor’s Structure panel to reorder containers and duplicate styled sections. On the Café pages, use **Hotel Central · Café opening hours** for the heading and hours or reception note.
- The **Hotel Central** widgets expose reservation labels, room slides, SPA treatment prices and conference form copy.
- Use **Appearance → Customize → Hotel Central** for shared contact values, selected header labels and booking links. A new phone number or email entered there replaces the imported one on public pages. Reception and the Fitness Club currently share the main phone control. To publish a dedicated club phone, edit the visible number and its link in the Fitness Club pages and the club card on the Contact page in both languages. Edit opening hours and other page-specific copy in that page’s Elementor widgets.
- Use **Appearance → Menus** for brand menus and **Templates → Saved Templates** for translated footers.
- Photos uploaded to the Media Library get smaller WebP copies automatically, so pages load the size the screen needs. This requires WebP support in the server’s image library (GD or Imagick); without it the original file is served.
- Elementor may show an advert pop-up (“Angie”) in the editor. Close it; do not install it.

## Build and verify

Run `bash wordpress/build/package.sh` from the checked-out commit. It builds the Next.js pages, generates the Elementor import and updates the theme and plugin ZIPs. The setup plugin’s `data/site.json` lists the required media relative to `public/`.

The Playwright scripts under `wordpress/qa/` expect a disposable local WordPress install. `editor.mjs` and `editor-controls.mjs` change content (the latter does not restore it), so re-import before running `visual.mjs` or `functional.mjs`. Pass `HC_EDITOR_USER` and `HC_EDITOR_PASSWORD_FILE` through the local environment and keep that password file out of Git. `functional.mjs` also requires an isolated loopback instance and local mail sink. `visual.mjs` compares the 38 pages at three widths with the reference site. `axe.mjs` (path to `axe.min.js` in `HC_AXE_FILE`) checks them for accessibility; `HC_TARGET=reference` runs the same check on the Next.js site. Set `HC_QA_OUTPUT` to write reports and screenshots to a chosen directory.

Two accessibility findings remain on purpose, because they are identical in the approved design and fixing them would change its look: low contrast of some small or faded text, and small link targets (footer contacts and navigation).

## Host without shell access

`bash wordpress/cutover/build.sh <release zip> <output dir> <admin email> <test recipient>` builds `web-root.zip` and `database.sql.gz` with production URLs in throwaway containers, verifies official checksums, imports the content and checks every legacy URL, all 38 pages and their assets before packaging. Upload through the hosting file manager and phpMyAdmin, then fill in the database values in `wp-config.php`. The output holds the database and the first admin password; keep it out of Git. WP-CLI runs as an HTTPS request so stored asset addresses are secure.

After upload, `python3 wordpress/qa/live-check.py wordpress/qa/redirect-map.csv` checks the live site without changing it. The production record is in `docs/operations/MIGRATION_20261213_PRODUCTION.md` and the editor manual in `docs/PRIRUCNIK-BS-EN.md`.

## Redirects and hardening

`wordpress/qa/redirect-map.csv` records every known legacy URL with its decision; the plugin ships the 301 and 410 rules in `data/redirects.json`. The plugin also hides user names from the public (sitemap, author pages, REST users list) and turns XML-RPC publishing off.

## Check email delivery after the move

The local tests only prove that the form hands a correct message to `wp_mail`. Before launch, use an existing approved Microsoft 365 authenticated SMTP transport (OAuth and TLS, typically port 587) or an existing approved mail relay on the hosting account. Confirm that the transport accepts the configured sender and can deliver to external recipients. Microsoft 365 MX records alone do not provide this capability. Direct Send does not support the external test mailbox. Keep authentication material outside these packages. See the [Microsoft 365 mail flow guide](https://learn.microsoft.com/en-us/exchange/mail-flow-best-practices/how-to-set-up-a-multifunction-device-or-application-to-send-email-using-office-3).

On the live host, after the approved transport is configured:

1. Define `HC_ENQUIRY_FROM` (sender the transport may use) and `HC_ENQUIRY_RECIPIENT` set to the approved **test** address in `wp-config.php`.
2. Submit the enquiry form on the English and the Bosnian conference page with obviously fictitious data and “TEST” in the message.
3. In the received messages check: arrival within 5 minutes, not in spam, correct From and Reply-To, correct language, and `spf=pass`, `dkim=pass` and `dmarc` in the message headers.
4. Change `HC_ENQUIRY_RECIPIENT` to the official hotel address only after that, with the hotel’s approval.
5. If nothing arrives or a check fails, treat the form as not working: fix the transport before opening the site, or keep the old one.
