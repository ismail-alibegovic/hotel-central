<?php
/**
 * Integration tests for the hotel's editing requirements, run inside a disposable local WordPress
 * (wordpress/qa/run-requirements.sh). They create their own users and pages and remove them afterwards.
 */

if ( ! defined( 'WP_CLI' ) || ! str_contains( home_url(), '127.0.0.1' ) ) {
	exit( "Local test sites only.\n" );
}

$GLOBALS['hc_fail'] = 0;
$GLOBALS['hc_pass'] = 0;
function check( string $name, $ok ): void {
	$GLOBALS[ $ok ? 'hc_pass' : 'hc_fail' ]++;
	if ( ! $ok ) {
		WP_CLI::log( "FAIL $name" );
	}
}
function section( string $name, callable $test ): void {
	try {
		$test();
	} catch ( Throwable $e ) {
		check( "$name: " . $e->getMessage() . ' @' . basename( $e->getFile() ) . ':' . $e->getLine(), false );
	}
	wp_set_current_user( $GLOBALS['admin'] );
}

require_once ABSPATH . 'wp-admin/includes/user.php';
$admin            = (int) get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) )[0];
$GLOBALS['admin'] = $admin;
wp_set_current_user( $admin );
// Elementor registers its content filter with the REST API, which normal admin requests may load too.
rest_get_server();

$old = get_user_by( 'login', 'qa-hotel-editor' );
if ( $old ) {
	wp_delete_user( $old->ID, $admin );
}
$editor = wp_insert_user( array( 'user_login' => 'qa-hotel-editor', 'user_pass' => wp_generate_password( 32 ), 'user_email' => 'qa-editor@example.invalid', 'role' => 'hc_editor' ) );

$map  = get_option( 'hc_page_map' );
$live = (int) $map['dayspa']['en'];
$bs   = (int) $map['dayspa']['bs'];

/** Everything a visitor can see of a page, to prove it did not change. */
function state( int $id ): string {
	$p = get_post( $id );
	return md5( wp_json_encode( array( $p->post_title, $p->post_content, $p->post_status, $p->post_name, get_post_meta( $id, '_elementor_data', true ), get_post_meta( $id, 'hc_seo_title', true ), get_post_meta( $id, 'hc_description', true ) ) ) );
}
$before = state( $live );

section( 'role', function () use ( $editor, $live ) {
	check( 'editor user created with the Hotel Editor role', is_int( $editor ) && in_array( 'hc_editor', get_userdata( $editor )->roles, true ) );
	wp_set_current_user( $editor );
	foreach ( array( 'publish_pages', 'publish_posts', 'edit_published_pages', 'delete_published_pages', 'delete_others_pages', 'manage_options', 'edit_theme_options', 'activate_plugins', 'edit_users', 'create_users', 'unfiltered_html', 'edit_others_posts', 'update_core' ) as $cap ) {
		check( "editor lacks $cap", ! current_user_can( $cap ) );
	}
	foreach ( array( 'edit_pages', 'edit_others_pages', 'upload_files', 'read' ) as $cap ) {
		check( "editor has $cap", current_user_can( $cap ) );
	}
	check( 'editor cannot edit a live page', ! current_user_can( 'edit_post', $live ) );
	check( 'editor cannot delete a live page', ! current_user_can( 'delete_post', $live ) );
	$r = new WP_REST_Request( 'POST', "/wp/v2/pages/$live" );
	$r->set_param( 'title', 'Hacked' );
	check( 'REST refuses an editor changing a live page', 403 === rest_do_request( $r )->get_status() );
	$r = new WP_REST_Request( 'POST', '/wp/v2/pages' );
	$r->set_param( 'title', 'New page' );
	$r->set_param( 'status', 'publish' );
	$res = rest_do_request( $r );
	check( 'REST refuses an editor publishing a new page', 403 === $res->get_status() );
	$id = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'qa direct publish', 'post_status' => 'publish' ) );
	$doc = \Elementor\Plugin::$instance->documents->get( $live );
	check( 'Elementor refuses an editor on a live page', ! $doc->is_editable_by_current_user() );
	wp_delete_post( $id, true );
	$media = get_posts( array( 'post_type' => 'attachment', 'numberposts' => 1, 'fields' => 'ids' ) )[0];
	check( 'editor cannot edit or delete the library’s existing photos', ! current_user_can( 'edit_post', $media ) && ! current_user_can( 'delete_post', $media ) );
	// Footers, the design kit and other templates are published entries of their own.
	$templates = get_posts( array( 'post_type' => 'elementor_library', 'post_status' => 'publish', 'numberposts' => -1, 'fields' => 'ids', 'lang' => '' ) );
	check( 'there are templates to protect', count( $templates ) > 1 );
	check( 'editor cannot edit or delete footers and design settings', ! array_filter( $templates, static fn( int $t ): bool => current_user_can( 'edit_post', $t ) || current_user_can( 'delete_post', $t ) ) );
} );
check( 'live page unchanged after the role tests', state( $live ) === $before );

section( 'review copy', function () use ( $editor, $admin, $live, $before ) {
	wp_set_current_user( $editor );
	$copy = hc_review_create( $live );
	check( 'editor can prepare changes', is_int( $copy ) );
	check( 'copy is a draft', 'draft' === get_post_status( $copy ) );
	check( 'copy has the same Elementor content', get_post_meta( $copy, '_elementor_data', true ) === get_post_meta( $live, '_elementor_data', true ) );
	check( 'copy keeps brand and language', get_post_meta( $copy, 'hc_brand', true ) === get_post_meta( $live, 'hc_brand', true ) && pll_get_post_language( $copy ) === pll_get_post_language( $live ) );
	check( 'copy is not registered as a site page', '' === get_post_meta( $copy, 'hc_key', true ) );
	check( 'the live page keeps its translation', (int) pll_get_post( $live, 'bs' ) > 0 && (int) pll_get_post( $copy, 'bs' ) === 0 );
	check( 'asking again returns the same copy', hc_review_create( $live ) === $copy );
	$doc = \Elementor\Plugin::$instance->documents->get( $copy );
	check( 'editor can open the copy in Elementor', $doc->is_editable_by_current_user() );

	// Saving in Elementor as the editor must not damage the page's markup.
	$elements = json_decode( get_post_meta( $copy, '_elementor_data', true ), true );
	$original = $elements;
	$doc->save( array( 'elements' => $elements ) );
	$saved = json_decode( get_post_meta( $copy, '_elementor_data', true ), true );
	check( 'an Elementor save by the editor keeps every element and setting intact', hc_test_flat( $saved ) === hc_test_flat( $original ) );

	// A real text change.
	hc_test_set_first_text( $elements, '<p>QA changed text</p>' );
	$doc->save( array( 'elements' => $elements ) );
	check( 'the change is in the copy', str_contains( get_post_meta( $copy, '_elementor_data', true ), 'QA changed text' ) );
	check( 'the live page did not change', state( $live ) === $before );

	check( 'editor cannot publish the changes', is_wp_error( hc_review_publish( $copy ) ) );
	wp_update_post( array( 'ID' => $copy, 'post_status' => 'publish' ) );
	check( 'publishing the copy directly is turned into a review request', 'pending' === get_post_status( $copy ) );
	check( 'editor can send for review', true === hc_review_submit( $copy ) && 'pending' === get_post_status( $copy ) );

	wp_set_current_user( $admin );
	wp_update_post( array( 'ID' => $copy, 'post_status' => 'publish' ) );
	check( 'even an administrator cannot turn the copy into a second public page', 'pending' === get_post_status( $copy ) );
	$slug = get_post_field( 'post_name', $live );
	check( 'administrator publishes the changes', true === hc_review_publish( $copy ) );
	check( 'the live page has the change', str_contains( get_post_meta( $live, '_elementor_data', true ), 'QA changed text' ) );
	check( 'the live page keeps address, status and key', get_post_field( 'post_name', $live ) === $slug && 'publish' === get_post_status( $live ) && 'dayspa' === get_post_meta( $live, 'hc_key', true ) );
	check( 'the copy is gone from the list', in_array( get_post_status( $copy ), array( 'trash', false ), true ) );
	$revisions = wp_get_post_revisions( $live );
	$previous  = false;
	foreach ( $revisions as $rev ) {
		$data = get_metadata( 'post', $rev->ID, '_elementor_data', true );
		$previous = $previous || ( $data && ! str_contains( $data, 'QA changed text' ) );
	}
	check( 'the version before publishing is kept as a revision', $previous );
} );

section( 'conflict', function () use ( $editor, $admin, $bs ) {
	wp_set_current_user( $editor );
	$copy = hc_review_create( $bs );
	wp_set_current_user( $admin );
	$title = get_post_field( 'post_title', $bs );
	wp_update_post( array( 'ID' => $bs, 'post_title' => $title . ' x' ) );
	$r = hc_review_publish( $copy );
	check( 'changes made on the live page since the copy are not silently overwritten', is_wp_error( $r ) && 'hc_conflict' === $r->get_error_code() );
	wp_update_post( array( 'ID' => $bs, 'post_title' => $title ) );
	wp_delete_post( $copy, true );
} );

section( 'seo', function () use ( $editor, $admin, $map ) {
	$page = (int) $map['about']['en'];
	$ids  = hc_page_image_ids( $page );
	check( 'the page’s photos are listed for alt text', count( $ids ) > 0 );
	$photo = $ids[0];
	$alt   = (string) get_post_meta( $photo, '_wp_attachment_image_alt', true );
	$old   = array( get_post_meta( $page, 'hc_seo_title', true ), get_post_meta( $page, 'hc_description', true ) );

	wp_set_current_user( $editor );
	check( 'editor cannot change SEO of a live page', is_wp_error( hc_seo_save( $page, array( 'title' => 'x', 'description' => 'y' ) ) ) );
	$copy = hc_review_create( $page );
	check( 'editor saves SEO on a copy', true === hc_seo_save( $copy, array( 'title' => 'QA title <b>', 'description' => "QA \"description\"\n<script>x</script>", 'alts' => array( $photo => 'QA alt', 999999 => 'no' ) ) ) );
	check( 'proposed alt text does not touch the live photo', (string) get_post_meta( $photo, '_wp_attachment_image_alt', true ) === $alt );
	check( 'live SEO untouched', get_post_meta( $page, 'hc_seo_title', true ) === $old[0] );
	wp_set_current_user( $admin );
	hc_review_publish( $copy );
	check( 'title is published without markup', 'QA title' === get_post_meta( $page, 'hc_seo_title', true ) );
	check( 'description is published without markup', 'QA "description"' === get_post_meta( $page, 'hc_description', true ) );
	check( 'alt text is applied on publishing', 'QA alt' === get_post_meta( $photo, '_wp_attachment_image_alt', true ) );
	check( 'administrator edits SEO of a live page directly', true === hc_seo_save( $page, array( 'title' => (string) $old[0], 'description' => (string) $old[1], 'alts' => array( $photo => $alt ) ) ) && get_post_meta( $photo, '_wp_attachment_image_alt', true ) === $alt );
} );

section( 'prepared SEO texts', function () use ( $map ) {
	$recommended = json_decode( file_get_contents( HC_SETUP_DIR . '/data/seo-recommended.json' ), true );
	$titles      = array();
	foreach ( $map as $key => $langs ) {
		foreach ( $langs as $lang => $id ) {
			$new = $recommended[ $key ][ $lang ] ?? array( 'title' => '', 'description' => '' );
			check( "$key/$lang has a title of at most 60 and a description of at most 155 characters", $new['title'] && $new['description'] && mb_strlen( $new['title'] ) <= 60 && mb_strlen( $new['description'] ) <= 155 );
			$titles[] = $new['title'];
		}
	}
	check( 'every title is different', count( $titles ) === count( array_unique( $titles ) ) );

	$meta   = static function () use ( $map ): array {
		$out = array();
		foreach ( $map as $langs ) {
			foreach ( $langs as $id ) {
				$out[ $id ] = array( get_post_meta( $id, 'hc_seo_title', true ), get_post_meta( $id, 'hc_description', true ) );
			}
		}
		return $out;
	};
	$kept_backup = get_option( HC_SEO_BACKUP );
	delete_option( HC_SEO_BACKUP );
	// Start from the imported texts, whatever the site holds now; the site's own values come back at the end.
	$found = $meta();
	foreach ( $map as $key => $langs ) {
		foreach ( $langs as $lang => $id ) {
			update_post_meta( $id, 'hc_seo_title', wp_slash( $recommended[ $key ][ $lang ]['old_title'] ) );
			update_post_meta( $id, 'hc_description', wp_slash( $recommended[ $key ][ $lang ]['old_description'] ) );
		}
	}
	$before = $meta();
	$staff  = (int) $map['location']['en'];
	update_post_meta( $staff, 'hc_seo_title', 'Written by staff' );
	$changed = hc_seo_apply();
	check( 'prepared texts are applied', $changed > 0 && get_post_meta( (int) $map['home']['en'], 'hc_seo_title', true ) === $recommended['home']['en']['title'] );
	check( 'a title staff wrote is kept', 'Written by staff' === get_post_meta( $staff, 'hc_seo_title', true ) );
	check( 'applying twice changes nothing', 0 === hc_seo_apply() );
	update_post_meta( $staff, 'hc_seo_title', wp_slash( (string) $before[ $staff ][0] ) );
	check( 'they can be put back', hc_seo_rollback() === $changed );
	check( 'putting back gives exactly the old values', $meta() === $before );

	// What staff change after the texts were applied stays, even when it looks like the imported value again.
	foreach ( hc_alt_library() as $photo ) {
		if ( hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $photo ) ) ]['en'] ?? '' ) {
			break;
		}
	}
	$kept_alt = (string) get_post_meta( $photo, '_wp_attachment_image_alt', true );
	update_post_meta( $photo, '_wp_attachment_image_alt', '' );
	hc_seo_apply();
	$home = (int) $map['home']['en'];
	update_post_meta( $home, 'hc_seo_title', wp_slash( (string) $before[ $home ][0] ) );
	update_post_meta( $photo, '_wp_attachment_image_alt', '' );
	hc_seo_apply();
	check( 'a title staff put back to the old one is kept', get_post_meta( $home, 'hc_seo_title', true ) === $before[ $home ][0] );
	check( 'a photo description staff emptied stays empty', '' === get_post_meta( $photo, '_wp_attachment_image_alt', true ) );
	hc_seo_rollback();
	update_post_meta( $photo, '_wp_attachment_image_alt', wp_slash( $kept_alt ) );
	foreach ( $found as $id => list( $title, $description ) ) {
		update_post_meta( $id, 'hc_seo_title', wp_slash( $title ) );
		update_post_meta( $id, 'hc_description', wp_slash( $description ) );
	}
	delete_option( HC_SEO_BACKUP );
	if ( false !== $kept_backup ) {
		update_option( HC_SEO_BACKUP, $kept_backup, false );
	}
} );

section( 'photo descriptions', function () {
	$missing = array();
	foreach ( get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image', 'numberposts' => -1, 'lang' => '' ) ) as $photo ) {
		$file = (string) get_attached_file( $photo->ID );
		if ( ! str_contains( $file, 'site-icon' ) && str_starts_with( wp_basename( $file ), 'images-' ) && ! isset( hc_alt_defaults()[ hc_alt_key( $file ) ] ) ) {
			$missing[] = wp_basename( $file );
		}
	}
	check( 'every delivered photo has a description in both languages: ' . implode( ' ', $missing ), ! $missing );
	foreach ( hc_alt_library() as $name => $id ) {
		if ( isset( hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $id ) ) ] ) ) {
			break;
		}
	}
	$en   = hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $id ) ) ]['en'];
	$img  = '<img src="' . esc_url( wp_get_attachment_url( $id ) ) . '" alt="' . esc_attr( $en ) . '">';
	$own  = '<img src="' . esc_url( wp_get_attachment_url( $id ) ) . '" alt="Napisano na stranici">';
	$none = '<img src="' . esc_url( wp_get_attachment_url( $id ) ) . '" alt="">';
	check( 'an English description on a Bosnian page is replaced', str_contains( hc_alt_translate( $img ), esc_attr( hc_alt_for( $id, 'bs' ) ) ) );
	check( 'a description written on the page is kept', hc_alt_translate( $own ) === $own );
	check( 'a decorative photo stays without one', hc_alt_translate( $none ) === $none );
} );

section( 'structured data', function () use ( $map ) {
	$hours = hc_schema_hours( "Monday – Friday: 06:00 – 22:00\nSaturday – Sunday: 8:00 – 22:00\nPublic holidays: ask us" );
	check( 'opening hours are read, other lines left out', 2 === count( $hours ) && 5 === count( $hours[0]['dayOfWeek'] ) && '08:00' === $hours[1]['opens'] );
	// Star category and hours are published only once the hotel has confirmed them.
	$settings = get_option( 'hc_settings', array() );
	$all      = static fn(): string => wp_json_encode( array_map( static fn( $l ) => hc_schema_graph( (int) $l['en'] ), array_values( $map ) ) );
	update_option( 'hc_settings', array_merge( $settings, array( 'stars' => '', 'confirm_hours' => '' ) ) );
	$json = $all();
	check( 'unconfirmed: no star category and no hours', ! preg_match( '/starRating|openingHoursSpecification|checkinTime|checkoutTime/', $json ) );
	update_option( 'hc_settings', array_merge( $settings, array( 'stars' => '4', 'confirm_hours' => 'yes' ) ) );
	$json = $all();
	check( 'confirmed: star category and hours are stated', (bool) preg_match( '/starRating/', $json ) && str_contains( $json, 'openingHoursSpecification' ) && str_contains( $json, 'checkinTime' ) );
	update_option( 'hc_settings', $settings );
	$expected = array( 'dayspa' => 'DaySpa', 'cafe' => 'CafeOrCoffeeShop', 'room-single-room' => 'HotelRoom' );
	foreach ( $map as $key => $langs ) {
		foreach ( $langs as $lang => $id ) {
			$graph = hc_schema_graph( (int) $id );
			$types = array_column( $graph, '@type' );
			$json  = wp_json_encode( $graph );
			check( "$key/$lang describes the hotel and the page", in_array( 'Hotel', $types, true ) && in_array( 'WebPage', $types, true ) );
			check( "$key/$lang has breadcrumbs unless it is the home page", in_array( 'BreadcrumbList', $types, true ) === ( 'home' !== $key ) );
			check( "$key/$lang states no ratings or prices", ! str_contains( $json, 'aggregateRating' ) && ! str_contains( $json, '"price' ) );
			if ( isset( $expected[ $key ] ) ) {
				check( "$key/$lang has $expected[$key]", in_array( $expected[ $key ], $types, true ) );
			}
			if ( str_starts_with( $key, 'room-' ) ) {
				check( "$key/$lang states the room size", str_contains( $json, '"floorSize"' ) );
			}
		}
	}
} );

section( 'internal links', function () use ( $map ) {
	$addresses = hc_link_addresses();
	$rooms     = hc_page_link( (int) $map['rooms']['en'], 'en' );
	$html      = hc_clean_links( '<a class="x" href="' . home_url( '/rooms' ) . '">a</a><a href="/rooms#top">b</a><a href="https://example.com/rooms">c</a><link href="/rooms">', $addresses );
	check( 'links to a page point straight at its address', 2 === substr_count( $html, $rooms ) );
	check( 'the anchor stays', str_contains( $html, $rooms . '#top' ) );
	check( 'other sites and other tags are left alone', str_contains( $html, 'https://example.com/rooms"' ) && str_contains( $html, '<link href="/rooms">' ) );
} );

section( 'cafe menu', function () {
	$rows = array(
		array( 'kind' => 'category', 'name' => 'Coffee' ),
		array( 'kind' => 'item', 'name' => 'Espresso', 'price' => '2,50', 'description' => '' ),
		array( 'kind' => 'item', 'name' => '<script>x</script>Latte', 'price' => '4', 'description' => 'Milk & foam' ),
		array( 'kind' => 'category', 'name' => 'Empty category' ),
		array( 'kind' => 'category', 'name' => 'Cakes' ),
		array( 'kind' => 'item', 'name' => 'Baklava', 'price' => 'po upitu' ),
		array( 'kind' => 'item', 'name' => '', 'price' => '9' ),
	);
	$html = hc_cafe_menu_html( $rows );
	check( 'categories and items in order', strpos( $html, 'Coffee' ) < strpos( $html, 'Espresso' ) && strpos( $html, 'Cakes' ) < strpos( $html, 'Baklava' ) );
	check( 'a category without items is not shown', ! str_contains( $html, 'Empty category' ) );
	check( 'numeric prices get the currency', str_contains( $html, '2,50 KM' ) && str_contains( $html, '4 KM' ) && ! str_contains( $html, 'po upitu KM' ) );
	check( 'text is escaped', ! str_contains( $html, '<script>' ) && str_contains( $html, 'Milk &amp; foam' ) );
	check( 'an empty menu draws nothing', '' === hc_cafe_menu_html( array() ) );
	$types = \Elementor\Plugin::$instance->widgets_manager->get_widget_types();
	check( 'the Elementor widget is registered', isset( $types['hc_cafe_menu'] ) );
} );

section( 'consent', function () {
	delete_option( 'hc_ga4_id' );
	ob_start();
	hc_consent_output();
	check( 'without a measurement ID nothing is added to the pages', '' === ob_get_clean() );
	check( 'a valid ID is accepted', 'G-ABC123DEF4' === hc_sanitize_ga4( ' g-abc123def4 ' ) );
	check( 'anything else is refused', '' === hc_sanitize_ga4( '"><script>' ) && '' === hc_sanitize_ga4( 'UA-1' ) );
	update_option( 'hc_ga4_id', 'G-ABC123DEF4' );
	ob_start();
	hc_consent_output();
	$out = ob_get_clean();
	check( 'with an ID the consent banner is printed', str_contains( $out, 'id="hc-consent"' ) );
	check( 'Google is not loaded by the server-side markup', ! str_contains( $out, 'src="https://www.googletagmanager.com' ) );
	delete_option( 'hc_ga4_id' );
} );

section( 'editor markup safety', function () use ( $editor, $map ) {
	wp_set_current_user( $editor );
	$copy     = hc_review_create( (int) $map['contact']['bs'] );
	$doc      = \Elementor\Plugin::$instance->documents->get( $copy );
	$elements = json_decode( get_post_meta( $copy, '_elementor_data', true ), true );
	hc_test_set_first_text( $elements, '<p>Safe <a href="javascript:alert(1)">link</a></p><script>alert("qa-xss")</script><img src=x onerror=alert(2)>' );
	$doc->save( array( 'elements' => $elements ) );
	$data = (string) get_post_meta( $copy, '_elementor_data', true );
	check( 'new script and event handlers are removed', ! str_contains( $data, '<script>alert' ) && ! str_contains( $data, 'onerror' ) && ! str_contains( $data, 'javascript:' ) );
	check( 'the harmless part of the new text stays', str_contains( $data, 'Safe ' ) );
	check( 'the script is not in the plain copy either', ! str_contains( (string) get_post_field( 'post_content', $copy ), '<script' ) );
	// Script addresses written so that a simple filter misses them; ordinary text that only looks similar stays.
	$bad  = array( "java\tscript:alert(1)", 'javascript&#58;alert(1)', ' &#106;avascript:alert(1)', 'data:text/html,<b>x</b>', "vb\nscript:x" );
	$good = array( 'Data: your privacy', 'https://example.com/a?b=data:1', 'JavaScript is not needed' );
	$out  = hc_protect_markup( array_merge( $bad, $good ), array() );
	check( 'disguised script addresses are removed', array( '', '', '', '', '' ) === array_slice( $out, 0, 5 ) );
	check( 'ordinary text is left alone', array_slice( $out, 5 ) === $good );

	// A script address stored through another route (REST) must not reach the live page either.
	$copy = hc_review_create( (int) $map['contact']['bs'] );
	$data = json_decode( get_post_meta( $copy, '_elementor_data', true ), true );
	$data[0]['settings']['qa_link'] = array( 'url' => 'javascript:alert(3)' );
	hc_store_meta_raw( $copy, '_elementor_data', wp_json_encode( $data ) );
	$live = (int) $map['contact']['bs'];
	$keep = (string) get_post_meta( $live, '_elementor_data', true );
	wp_set_current_user( $GLOBALS['admin'] );
	hc_review_publish( $copy, true );
	check( 'publishing drops script addresses', ! str_contains( (string) get_post_meta( $live, '_elementor_data', true ), 'javascript:' ) );
	hc_store_meta_raw( $live, '_elementor_data', $keep );
} );

section( 'every page survives an editor', function () use ( $editor, $map ) {
	wp_set_current_user( $editor );
	$copy_differs = array();
	$save_differs = array();
	foreach ( $map as $key => $langs ) {
		foreach ( $langs as $lang => $id ) {
			$copy = hc_review_create( (int) $id );
			$data = (string) get_post_meta( $id, '_elementor_data', true );
			if ( (string) get_post_meta( $copy, '_elementor_data', true ) !== $data ) {
				$copy_differs[] = "$key/$lang";
			}
			$doc = \Elementor\Plugin::$instance->documents->get( $copy );
			$doc->save( array( 'elements' => json_decode( $data, true ) ) );
			if ( hc_test_flat( json_decode( get_post_meta( $copy, '_elementor_data', true ), true ) ) !== hc_test_flat( json_decode( $data, true ) ) ) {
				$save_differs[] = "$key/$lang";
			}
			wp_delete_post( $copy, true );
		}
	}
	check( 'copies are exact on all pages: ' . implode( ' ', $copy_differs ), ! $copy_differs );
	check( 'an editor save keeps all pages intact: ' . implode( ' ', $save_differs ), ! $save_differs );
} );

function hc_test_flat( array $elements ): array {
	$out = array();
	foreach ( $elements as $e ) {
		$settings = $e['settings'] ?? array();
		ksort( $settings );
		$out[] = array( $e['id'], $e['widgetType'] ?? $e['elType'], md5( wp_json_encode( $settings ) ) );
		$out   = array_merge( $out, hc_test_flat( $e['elements'] ?? array() ) );
	}
	return $out;
}
function hc_test_set_first_text( array &$elements, string $html ): bool {
	foreach ( $elements as &$e ) {
		if ( 'text-editor' === ( $e['widgetType'] ?? '' ) ) {
			$e['settings']['editor'] = $html;
			return true;
		}
		if ( ! empty( $e['elements'] ) && hc_test_set_first_text( $e['elements'], $html ) ) {
			return true;
		}
	}
	return false;
}

require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( (int) $editor, $admin );
WP_CLI::log( "passed {$GLOBALS['hc_pass']}, failed {$GLOBALS['hc_fail']}" );
if ( $GLOBALS['hc_fail'] ) {
	WP_CLI::halt( 1 );
}
