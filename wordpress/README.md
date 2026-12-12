# Hotel Central in WordPress

The child theme preserves the design and interactive components of the Hotel Central Next.js site. The import creates 19 English and 19 Bosnian pages linked by Polylang Free. Elementor Free edits page content and footer templates. The Hotel Central setup plugin provides the import, four interactive widgets, contact settings, enquiry handling, metadata and redirect rules.

## Install on a clean WordPress site

1. Use a clean WordPress install, its own database and database user, and a PHP version tested with the installed releases. The local candidate used PHP 8.5, WordPress 7.2, Elementor 4.4.3, Hello Elementor 3.5.2 and Polylang 3.9.3.
2. Install Hello Elementor, Elementor Free and Polylang Free from WordPress.org. Activate both plugins.
3. Upload and activate `dist/hotel-central-theme.zip` as a theme and `dist/hotel-central-setup.zip` as a plugin.
4. Place the media from the same build in a readable directory outside the web root. Preserve its `images/` hierarchy. In **Tools → Hotel Central import**, supply the absolute path to the media directory. Use a clean database. A failed media import stops before pages are created and can be retried after correcting media access.
5. Save **Settings → Permalinks** with the post-name structure. Confirm the Hotel Central child theme is active in **Appearance → Themes**. Open both homepages after the first web request.
6. Configure the approved mail transport and recipient before enabling delivery. Set `HC_ENQUIRY_FROM` to a sender authorized by the transport and `HC_ENQUIRY_RECIPIENT` to the official recipient. The form sends through `wp_mail` with the visitor’s address as Reply-To. Non-production requires an explicit recipient. Use a mail sink for automated tests. The privacy copy must identify the actual transport used at launch.

The importer updates site configuration and removes three stock-content slugs. Use a fresh install for a full import and take a database snapshot before a replacement import.

## What staff edit

- Open **Pages → Edit with Elementor** and use the widget Content tab for text, photos and links. Use Elementor’s Structure panel to reorder containers and duplicate styled sections.
- The **Hotel Central** widgets expose reservation labels, room slides, SPA treatment prices and conference form copy.
- Use **Appearance → Customize → Hotel Central** for shared contact values, selected header labels and booking links. Edit page-specific contact or hours copy in that page’s Elementor widgets.
- Use **Appearance → Menus** for brand menus and **Templates → Saved Templates** for translated footers.

## Build and verify

Run `bash wordpress/build/package.sh` from the checked-out commit. It builds the Next.js pages, generates the Elementor import and updates the theme and plugin ZIPs. The setup plugin’s `data/site.json` lists the required media relative to `public/`.

The Playwright scripts under `wordpress/qa/` expect the local WordPress install to be running. Run `editor.mjs` first so its temporary content change is reversed before screenshots. Pass `HC_EDITOR_USER` and `HC_EDITOR_PASSWORD_FILE` through the local environment and keep that password file out of Git. `functional.mjs` also requires an isolated loopback instance and local mail sink. Run `visual.mjs` to capture the 38 pages at three widths. Set `HC_QA_OUTPUT` to write reports and screenshots to a chosen directory.

The CSV in `wordpress/qa/redirect-map.csv` records legacy URLs, reference aliases, current canonical paths and items awaiting a content decision. The plugin ships exact rules in `data/redirects.json`. Review the CSV before cutover.
