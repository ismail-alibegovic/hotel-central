<?php
/**
 * Responsive photos, the way the Next.js site serves them (next/image): each photo gets WebP copies at the same widths
 * and quality, and the pages offer them with the same `srcset` and `sizes`. The copies are made when a photo is
 * uploaded or imported, so photos that staff add in the Media Library work the same way.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** next/image's default widths (imageSizes + deviceSizes). */
const HC_IMAGE_WIDTHS = array( 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840 );
/** The ones worth storing; a request for a smaller width gets the next one up. */
const HC_VARIANT_WIDTHS = array( 96, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048 );
const HC_IMAGE_QUALITY  = 75;

function hc_variant_widths( int $original ): array {
	$widths   = array_values( array_filter( HC_VARIANT_WIDTHS, static fn( $w ) => $w < $original ) );
	$widths[] = $original;
	return $widths;
}

function hc_variant_name( string $file, int $width ): string {
	return preg_replace( '/\.[A-Za-z0-9]+$/', '', $file ) . "-hc{$width}.webp";
}

/** Makes the WebP copies of one attachment. Returns false when the server cannot (the original is then served). */
function hc_make_variants( int $id ): bool {
	$file = get_attached_file( $id );
	if ( ! $file || ! is_readable( $file ) || ! in_array( get_post_mime_type( $id ), array( 'image/jpeg', 'image/png', 'image/webp' ), true ) ) {
		return false;
	}
	$size = wp_getimagesize( $file );
	if ( ! $size || ! wp_image_editor_supports( array( 'mime_type' => 'image/webp' ) ) ) {
		return false;
	}
	foreach ( hc_variant_widths( (int) $size[0] ) as $width ) {
		$editor = wp_get_image_editor( $file );
		if ( is_wp_error( $editor ) ) {
			return false;
		}
		$editor->set_quality( HC_IMAGE_QUALITY );
		if ( $width < $size[0] && is_wp_error( $editor->resize( $width, null ) ) ) {
			return false;
		}
		if ( is_wp_error( $editor->save( hc_variant_name( $file, $width ), 'image/webp' ) ) ) {
			return false;
		}
	}
	update_post_meta( $id, '_hc_width', (int) $size[0] );
	delete_transient( 'hc_variants' );
	return true;
}

add_filter(
	'wp_generate_attachment_metadata',
	static function ( $metadata, $id ) {
		hc_make_variants( (int) $id );
		return $metadata;
	},
	10,
	2
);

add_action(
	'delete_attachment',
	static function ( $id ) {
		$width = (int) get_post_meta( $id, '_hc_width', true );
		$file  = get_attached_file( $id );
		if ( $width && $file ) {
			foreach ( hc_variant_widths( $width ) as $w ) {
				wp_delete_file( hc_variant_name( $file, $w ) );
			}
		}
		delete_transient( 'hc_variants' );
	}
);

/** Every photo that has copies: address → original width (for the theme's logos too). */
function hc_variant_map(): array {
	$map = get_transient( 'hc_variants' );
	if ( ! is_array( $map ) ) {
		$map = array();
		$ids = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'meta_key' => '_hc_width', 'fields' => 'ids', 'numberposts' => -1 ) );
		foreach ( $ids as $id ) {
			$map[ wp_get_attachment_url( $id ) ] = (int) get_post_meta( $id, '_hc_width', true );
		}
		set_transient( 'hc_variants', $map, DAY_IN_SECONDS );
	}
	$brand = get_stylesheet_directory() . '/assets/brand/variants.json';
	if ( is_readable( $brand ) ) {
		foreach ( (array) json_decode( (string) file_get_contents( $brand ), true ) as $name => $width ) {
			$map[ get_stylesheet_directory_uri() . '/assets/brand/' . $name ] = (int) $width;
		}
	}
	return $map;
}

/**
 * next/image's srcset for one photo: `w` descriptors when the page gives `sizes`, `1x`/`2x` when it gives a fixed width.
 * Empty when the photo has no copies.
 */
function hc_srcset( string $url, string $sizes, int $fixed_width = 0 ): string {
	static $map = null;
	$map      = $map ?? hc_variant_map();
	$original = $map[ $url ] ?? 0;
	if ( ! $original ) {
		return '';
	}
	$available = hc_variant_widths( $original );
	$copy      = static function ( int $width ) use ( $available, $url ): string {
		foreach ( $available as $w ) {
			if ( $w >= $width ) {
				return hc_variant_name( $url, $w );
			}
		}
		return hc_variant_name( $url, end( $available ) );
	};

	$out = array();
	if ( $fixed_width ) {
		$widths = array();
		foreach ( array( $fixed_width, 2 * $fixed_width ) as $wanted ) {
			$fit      = array_values( array_filter( HC_IMAGE_WIDTHS, static fn( $w ) => $w >= $wanted ) );
			$widths[] = $fit ? $fit[0] : 3840;
		}
		foreach ( array_values( array_unique( $widths ) ) as $i => $w ) {
			$out[] = $copy( $w ) . ' ' . ( $i + 1 ) . 'x';
		}
	} else {
		$widths = HC_IMAGE_WIDTHS;
		if ( preg_match_all( '/(^|\s)(1?\d?\d)vw/', $sizes, $m ) ) {
			$smallest = min( array_map( 'intval', $m[2] ) ) / 100;
			$widths   = array_filter( $widths, static fn( $w ) => $w >= 640 * $smallest );
		}
		foreach ( $widths as $w ) {
			$out[] = $copy( $w ) . " {$w}w";
		}
	}
	return implode( ', ', $out );
}
