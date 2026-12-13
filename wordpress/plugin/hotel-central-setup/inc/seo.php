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
		$properties = array(
			'og:type'        => 'website',
			'og:site_name'   => get_bloginfo( 'name' ),
			'og:title'       => (string) ( get_post_meta( $id, 'hc_seo_title', true ) ?: get_the_title( $id ) ),
			'og:description' => $description,
			'og:url'         => wp_get_canonical_url( $id ),
			'og:locale'      => get_locale(),
			'og:image'       => wp_get_attachment_url( (int) get_post_meta( $id, 'hc_og_image', true ) ),
		);
		foreach ( array_filter( $properties ) as $name => $content ) {
			printf( "<meta property=\"%s\" content=\"%s\">\n", esc_attr( $name ), esc_attr( $content ) );
		}
	},
	1
);
