<?php
/** Metadata for imported pages. Defer to a dedicated SEO plugin if one is active. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function hc_has_seo_plugin(): bool {
	return defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' );
}

add_filter(
	'pre_get_document_title',
	static function ( string $title ): string {
		if ( ! is_singular( 'page' ) || hc_has_seo_plugin() ) {
			return $title;
		}
		return (string) ( get_post_meta( get_queried_object_id(), 'hc_seo_title', true ) ?: $title );
	}
);

add_filter(
	'pll_rel_hreflang_attributes',
	static function ( array $links ): array {
		foreach ( $links as $lang => $url ) {
			if ( 'en' === $lang || str_starts_with( $lang, 'en-' ) ) {
				$links['x-default'] = $url;
				break;
			}
		}
		return $links;
	}
);

add_action(
	'wp_head',
	static function (): void {
		if ( ! is_singular( 'page' ) || hc_has_seo_plugin() ) {
			return;
		}
		$id = get_queried_object_id();
		$description = (string) get_post_meta( $id, 'hc_description', true );
		if ( '' === $description ) {
			return;
		}
		printf( "<meta name=\"description\" content=\"%s\">\n", esc_attr( $description ) );
		$image      = (int) get_post_meta( $id, 'hc_og_image', true );
		$size       = $image ? (array) wp_get_attachment_image_src( $image, 'full' ) : array();
		$lang       = function_exists( 'pll_get_post_language' ) ? (string) pll_get_post_language( $id ) : '';
		$properties = array(
			'og:type'        => 'website',
			'og:site_name'   => get_bloginfo( 'name' ),
			'og:title'       => (string) ( get_post_meta( $id, 'hc_seo_title', true ) ?: get_the_title( $id ) ),
			'og:description' => $description,
			'og:url'         => wp_get_canonical_url( $id ),
			'og:locale'      => get_locale(),
			'og:image'       => $image ? wp_get_attachment_url( $image ) : '',
			'og:image:width'  => (string) ( $size[1] ?? '' ),
			'og:image:height' => (string) ( $size[2] ?? '' ),
			'og:image:alt'    => $image ? hc_alt_for( $image, $lang ) : '',
		);
		if ( $lang && function_exists( 'pll_get_post_translations' ) && count( pll_get_post_translations( $id ) ) > 1 ) {
			$properties['og:locale:alternate'] = 'bs' === $lang ? 'en_GB' : 'bs_BA';
		}
		foreach ( array_filter( $properties ) as $name => $content ) {
			printf( "<meta property=\"%s\" content=\"%s\">\n", esc_attr( $name ), esc_attr( $content ) );
		}
		// X/Twitter reads the Open Graph values; only the card shape is its own.
		echo '<meta name="twitter:card" content="' . ( $image ? 'summary_large_image' : 'summary' ) . "\">\n";
	},
	1
);

/** The site has no blog, so category, tag, date and feed addresses hold nothing and are not offered to search engines. */
add_action(
	'template_redirect',
	static function (): void {
		global $wp_query;
		if ( is_category() || is_tag() || is_date() ) {
			$wp_query->set_404();
			status_header( 404 );
			remove_action( 'template_redirect', 'redirect_canonical' );
		}
	},
	0
);

/**
 * Internal links as the pages were built ("/en/rooms", "/rooms") answer with a redirect; this points them straight at the
 * page's address. Only the href of links to the site's own pages changes.
 */
function hc_clean_links( string $html, array $addresses ): string {
	return (string) preg_replace_callback(
		'/(<a\b[^>]*?\shref=")([^"#?]+)/',
		static function ( array $m ) use ( $addresses ): string {
			$home = untrailingslashit( home_url() );
			$path = str_starts_with( $m[2], $home . '/' ) ? substr( $m[2], strlen( $home ) ) : $m[2];
			$path = '/' === $path ? $path : untrailingslashit( $path );
			return isset( $addresses[ $path ] ) ? $m[1] . esc_url( $addresses[ $path ] ) : $m[0];
		},
		$html
	);
}

/** Every way a page of this site is written in a link → its address. */
function hc_link_addresses(): array {
	$home = untrailingslashit( home_url() );
	$out  = array();
	$map  = (array) get_option( 'hc_page_map', array() );
	// The pages with their languages and addresses in a few queries instead of several for each page.
	_prime_post_caches( array_merge( array(), ...array_values( array_map( static fn( $langs ) => array_map( 'intval', array_values( (array) $langs ) ), $map ) ) ) );
	foreach ( $map as $langs ) {
		foreach ( (array) $langs as $lang => $id ) {
			$url = hc_page_link( (int) $id, (string) $lang );
			$out[ untrailingslashit( substr( $url, strlen( $home ) ) ) ?: '/' ] = $url;
		}
	}
	// The theme also knows the paths the site was built with.
	return $out + ( function_exists( 'hc_routes' ) ? hc_routes() : array() );
}

add_action(
	'template_redirect',
	static function (): void {
		if ( is_feed() || isset( $_GET['elementor-preview'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
			return;
		}
		ob_start( static fn( string $html ): string => hc_clean_links( $html, hc_link_addresses() ) );
	},
	1
);
