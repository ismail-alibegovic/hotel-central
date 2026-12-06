<?php
/**
 * 301 redirects from the addresses of the old hotelcentral.ba site (docs/audit/legacy-urls.csv) to their new pages,
 * so search rankings and bookmarks survive the switch. Only pages that do not exist on the new site are redirected
 * (is_404()), so a path that is also a real page here (/rooms/, /about/…) is never touched.
 * Targets are page keys from the import; "booking" is the room booking engine. Pages with no equivalent go to the
 * closest section. The map can be changed with the 'hc_legacy_redirects' filter.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function hc_legacy_redirects(): array {
	$map = array(
		'club-spa'                                  => 'club',
		'club-spa/gym'                              => 'club',
		'club-spa/pool-spa'                         => 'club',
		'club-spa/results'                          => 'club',
		'club-spa/staff'                            => 'club',
		'club-spa/classes'                          => 'club-timetable',
		'club-spa/membership'                       => 'club-membership',
		'facilities'                                => 'home',
		'facilities/fitness-club'                   => 'club',
		'facilities/wellness-day-spa'               => 'dayspa',
		'facilities/restaurant-central'             => 'cafe',
		'facilities/meetings-and-events'            => 'conference',
		'our-location'                              => 'location',
		'our-location-2'                            => 'location',
		'galerija-slika'                            => 'about',
		'book-now'                                  => 'booking',
		'rooms/deluxe-superior-double-twin'         => 'room-superior-double-room',
		'rooms/family-room-2-double-twin-with-connecting-door' => 'room-family-room',
		'rooms/business-room-double-twin-single-use' => 'rooms',
		'rooms/presidental-suite'                   => 'room-presidential-suite',
		'covid-19-travel-info-and-safety-at-hotel-central-sarajevo' => 'home',
		'category/news'                             => 'home',
		'dflip_category/katalog'                    => 'home',
		'element_category/elements'                 => 'home',
		'restaurant'                                => 'cafe',
		'cafe'                                      => 'cafe',
		'spa'                                       => 'club',
		'day-spa'                                   => 'dayspa',
	);
	return apply_filters( 'hc_legacy_redirects', $map );
}

add_action(
	'template_redirect',
	function () {
		if ( is_admin() || is_feed() || is_robots() || is_search() || get_query_var( 'sitemap' ) || ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) ) {
			return;
		}
		$path = isset( $_SERVER['REQUEST_URI'] ) ? wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ), PHP_URL_PATH ) : '';
		$path = trim( rawurldecode( (string) $path ), '/' );
		$home = trim( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ), '/' );
		if ( $home && 0 === strpos( $path, $home ) ) {
			$path = trim( substr( $path, strlen( $home ) ), '/' );
		}
		$path = strtolower( $path );
		// The Bosnian pages live under /bs/; the legacy site was English only.
		$page_path = ( 'bs' === $path ) ? '' : preg_replace( '#^bs/#', '', $path );
		if ( '' === $page_path || false !== strpos( $path, '.' ) || isset( $_GET['p'] ) || isset( $_GET['page_id'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification -- read-only check of the address.
			return; // the home page, a file, or an address by id
		}
		// A page of the new site answers as usual. (Polylang resolves unknown addresses to the front page, so
		// is_404() cannot be trusted here: look the page up by its path.)
		if ( get_page_by_path( $page_path, OBJECT, array( 'page' ) ) ) {
			return;
		}

		// The theme demo content of the old site (lorem-ipsum "portfolio") never held real content: gone for good.
		if ( 0 === strpos( $path, 'portfolio-items/' ) || 0 === strpos( $path, 'portfolio_category/' ) ) {
			status_header( 410 );
			nocache_headers();
			wp_die( esc_html( hc_t( 'This page no longer exists.', 'Ova stranica više ne postoji.' ) ), '', array( 'response' => 410 ) );
		}
		// Old news posts go to the home page (there is no news section on the new site).
		if ( 0 === strpos( $path, 'news/' ) || 0 === strpos( $path, 'uncategorized/' ) ) {
			wp_safe_redirect( home_url( '/' ), 301 );
			exit;
		}
		$map = hc_legacy_redirects();
		if ( isset( $map[ $path ] ) ) {
			$key = $map[ $path ];
			if ( 'booking' === $key ) {
				$url = hc_setting( 'booking_url' );
				$url = $url ? $url : home_url( '/' );
			} elseif ( 'home' === $key ) {
				$url = home_url( '/' );
			} else {
				$pages = get_option( 'hc_page_map', array() );
				$id    = isset( $pages[ $key ]['en'] ) ? (int) $pages[ $key ]['en'] : 0;
				$url   = $id ? get_permalink( $id ) : home_url( '/' );
			}
			wp_redirect( $url, 301 ); // phpcs:ignore WordPress.Security.SafeRedirect -- the booking engine is an external, admin-configured address.
			exit;
		}
		// Anything else does not exist: a real 404, not a redirect to the home page.
		global $wp_query;
		$wp_query->set_404();
		status_header( 404 );
		nocache_headers();
	},
	1 // before WordPress\' and Polylang\'s own canonical redirects
);

/*
 * Polylang sends every address that does not exist to the home page (301). That hides broken links from visitors and
 * search engines (soft 404), so unknown addresses answer a real 404 instead; the legacy map above runs first.
 */
add_filter(
	'redirect_canonical',
	function ( $url ) {
		return is_404() ? false : $url;
	},
	20
);
