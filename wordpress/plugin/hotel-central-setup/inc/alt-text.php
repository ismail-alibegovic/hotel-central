<?php
/**
 * Photo descriptions in both languages. The Media Library's own alt text is the English one; the Bosnian one is kept
 * beside it (edited in "SEO i alt tekstovi"), with a prepared translation for the photos that came with the site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** A photo's file name without the upload's number and extension: "images-junior02-32.jpg" → "junior02". */
function hc_alt_key( string $file ): string {
	$name = preg_replace( '/(-hc\d+)?\.[A-Za-z0-9]+$/', '', wp_basename( $file ) );
	$name = preg_replace( '/^images-/', '', $name );
	$all  = hc_alt_defaults();
	return isset( $all[ $name ] ) ? $name : (string) preg_replace( '/-\d+$/', '', $name );
}

/** @return array<string,array{en:string,bs:string}> */
function hc_alt_defaults(): array {
	static $all = null;
	if ( null === $all ) {
		$all = (array) json_decode( (string) file_get_contents( HC_SETUP_DIR . '/data/alt-texts.json' ), true );
	}
	return $all;
}

/** The description of a library photo in one language; falls back to the English one. */
function hc_alt_for( int $id, string $lang ): string {
	$english = (string) get_post_meta( $id, '_wp_attachment_image_alt', true );
	if ( 'bs' !== $lang ) {
		return $english;
	}
	if ( metadata_exists( 'post', $id, 'hc_alt_bs' ) ) {
		$saved = (string) get_post_meta( $id, 'hc_alt_bs', true );
		return '' !== $saved ? $saved : $english;
	}
	return hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $id ) ) ]['bs'] ?? $english;
}

/** English descriptions of library photos, as written on the pages, by photo: key → [library id, its alt]. */
function hc_alt_library(): array {
	static $map = null;
	if ( null === $map ) {
		$map = array();
		$ids = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image', 'fields' => 'ids', 'numberposts' => -1, 'lang' => '' ) );
		// File names and descriptions in one query instead of one for each photo.
		update_meta_cache( 'post', $ids );
		foreach ( $ids as $id ) {
			$file = (string) get_attached_file( $id );
			$map[ preg_replace( '/\.[A-Za-z0-9]+$/', '', wp_basename( $file ) ) ] = (int) $id;
		}
	}
	return $map;
}

/**
 * On Bosnian pages, a photo that still carries its English description gets the Bosnian one. A description staff wrote
 * in the page itself is kept, and so is an empty one (decorative photos).
 */
function hc_alt_translate( string $html ): string {
	return (string) preg_replace_callback(
		'/<img\b[^>]*>/',
		static function ( array $m ): string {
			if ( ! preg_match( '/\salt="([^"]+)"/', $m[0], $alt ) || ! preg_match( '/\ssrc="[^"]*\/uploads\/[^"]*?([^\/"]+?)\.[A-Za-z0-9]+"/', $m[0], $src ) ) {
				return $m[0];
			}
			$id = hc_alt_library()[ $src[1] ] ?? 0;
			if ( ! $id ) {
				return $m[0];
			}
			$written = html_entity_decode( $alt[1], ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			$english = array( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ), (string) ( hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $id ) ) ]['en'] ?? '' ) );
			if ( ! in_array( $written, $english, true ) ) {
				return $m[0];
			}
			return str_replace( $alt[0], ' alt="' . esc_attr( hc_alt_for( $id, 'bs' ) ) . '"', $m[0] );
		},
		$html
	);
}

add_action(
	'template_redirect',
	static function (): void {
		if ( isset( $_GET['elementor-preview'] ) || ! function_exists( 'pll_current_language' ) || 'bs' !== pll_current_language() ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
			return;
		}
		ob_start( 'hc_alt_translate' );
	},
	0
);
