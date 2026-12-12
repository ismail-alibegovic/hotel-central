<?php
/** Exact redirects for reviewed paths. The data lists page keys, so URLs follow WordPress and Polylang. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'template_redirect',
	static function (): void {
		if ( ! in_array( $_SERVER['REQUEST_METHOD'] ?? '', array( 'GET', 'HEAD' ), true ) || is_preview() ) {
			return;
		}
		$path = wp_parse_url( $_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH );
		if ( ! is_string( $path ) || '' === $path ) {
			return;
		}
		$source = '/' . trim( $path, '/' );
		$routes = json_decode( (string) file_get_contents( HC_SETUP_DIR . '/data/redirects.json' ), true );
		if ( ! isset( $routes[ $source ] ) ) {
			return;
		}
		list( $action, $key, $lang ) = $routes[ $source ];
		if ( '410' === $action && is_404() ) {
			status_header( 410 );
			nocache_headers();
			// Use the theme's existing not-found page without WordPress guessing a redirect.
			remove_action( 'template_redirect', 'redirect_canonical' );
			return;
		}
		$id = get_option( 'hc_page_map', array() )[ $key ][ $lang ] ?? 0;
		if ( '301' !== $action || ! $id || 'publish' !== get_post_status( $id ) ) {
			return;
		}
		$target = hc_page_link( (int) $id, $lang );
		if ( '/' . trim( (string) wp_parse_url( $target, PHP_URL_PATH ), '/' ) === $source ) {
			return;
		}
		if ( wp_safe_redirect( $target, 301, 'Hotel Central' ) ) {
			exit;
		}
	},
	1
);
