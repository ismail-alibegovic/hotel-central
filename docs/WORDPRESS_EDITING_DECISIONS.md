# WordPress: decisions for the hotel's editing requirements (plugin 2.2.0)

No paid or third-party plugin is added. All of it is in `hotel-central-setup`.

## Editor without publishing: review copies
WordPress lets anyone who may edit a published page change it live, so removing `publish_pages` is not enough.
The role `hc_editor` has no `edit_published_pages`. It works on a draft copy (`_hc_review_of`), sends it for review,
and an administrator writes the copy into the live page. The page keeps its ID, address, language and menu entries;
the previous version stays as a revision. If the live page changed after the copy was made, publishing stops and asks.

Limits: one open copy per page; menus, footers, shared contacts and translation links stay with administrators; the
editor cannot replace or delete existing library photos.

## Page markup under a role without `unfiltered_html`
Elementor filters everything such a user saves, which removes the SVG icons and island markup of the imported pages
(found by the tests on a fresh import: 33 of 38 pages). Granting `unfiltered_html` would let an editor place a script
that runs in the reviewing administrator's session. Instead, text already in the page is kept byte for byte and only new
text goes through `wp_kses_post` (`hc_protect_markup`). New iframes or scripts added by an editor are removed.

## Café menu: an Elementor widget, not a post type
It follows the same preparation and approval as the rest of the page. One repeater of category and item rows.
English and Bosnian are entered separately, like the spa price list. The widget is added to the café page by dragging
it in once; an empty menu draws nothing, so deploying the code does not change the design.

## SEO and alt texts
One screen per page. Alt text belongs to the photo, so on a review copy the new alt texts wait until publishing.

## Analytics consent
Off until a GA4 measurement ID is entered. Google's script is requested only after "Accept"; refusing and withdrawing
are one click, and withdrawing deletes the `_ga` cookies. The privacy policy needs a paragraph about Analytics before
an ID is entered (the hotel's text to approve).

## Backups
The hosting account shows no backups and no cron jobs (13 Dec). `wordpress/cutover/backup.sh` is a free nightly
backup to a folder outside the web root. It protects against mistakes and a damaged site, not against loss of the
server: copies must also be downloaded elsewhere. The account has a 10 GB quota shared with e-mail (7.2 GB free on
13 Dec), so the number of copies is chosen after the first one is measured.

The script keeps a fixed number of copies and writes nothing unless 4 GB of the quota would stay free for e-mail
(`wordpress/qa/backup.test.sh` covers both).
