<?php
/**
 * The site has no blog and no public accounts, so nothing public should name the people who sign in,
 * and the old remote-publishing interface stays off.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// No user list in the sitemap.
add_filter( 'wp_sitemaps_add_provider', static fn( $provider, $name ) => 'users' === $name ? false : $provider, 10, 2 );

// No author archives, and /?author=1 does not lead to one.
add_action(
	'template_redirect',
	static function (): void {
		global $wp_query;
		if ( is_author() || isset( $_GET['author'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
			$wp_query->set_404();
			status_header( 404 );
			remove_action( 'template_redirect', 'redirect_canonical' );
		}
	},
	0
);

// The users endpoints of the REST API are for signed-in staff only.
add_filter(
	'rest_endpoints',
	static function ( array $endpoints ): array {
		if ( ! is_user_logged_in() ) {
			foreach ( array_keys( $endpoints ) as $route ) {
				if ( str_starts_with( $route, '/wp/v2/users' ) ) {
					unset( $endpoints[ $route ] );
				}
			}
		}
		return $endpoints;
	}
);
add_filter(
	'oembed_response_data',
	static function ( array $data ): array {
		unset( $data['author_name'], $data['author_url'] );
		return $data;
	}
);

add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'xmlrpc_methods', '__return_empty_array' );
remove_action( 'wp_head', 'wp_generator' );
