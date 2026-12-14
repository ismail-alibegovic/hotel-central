<?php
/**
 * Editing a text must not throw away what decorates it. Buttons and small labels carry arrows (inline SVG) and lines
 * (empty spans): the classic editor in Elementor's panel removes both unless told they are wanted, and the HTML filter
 * for people without "unfiltered_html" removes SVG.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const HC_SVG_SHAPES = array( 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'g' );

add_filter(
	'tiny_mce_before_init',
	static function ( array $init ): array {
		$join = static fn( string $key, string $add ) => empty( $init[ $key ] ) ? $add : $init[ $key ] . ',' . $add;
		$tags = array_merge( array( 'svg' ), HC_SVG_SHAPES );
		$init['extended_valid_elements'] = $join( 'extended_valid_elements', 'span[*],i[*],a[*],div[*],' . implode( ',', array_map( static fn( $t ) => $t . '[*]', $tags ) ) );
		$init['custom_elements']         = $join( 'custom_elements', implode( ',', array_map( static fn( $t ) => '~' . $t, $tags ) ) );
		$init['valid_children']          = $join( 'valid_children', '+a[svg|span],+span[svg|span],+div[svg|span],+p[svg|span],+body[svg|span],+svg[' . implode( '|', HC_SVG_SHAPES ) . '],+g[' . implode( '|', HC_SVG_SHAPES ) . ']' );
		return $init;
	}
);

/**
 * The HTML filter for post content, plus the shapes of a drawing: no scripts, links, animation or embedded content, and
 * no event attributes (they are not on the list, so they are removed).
 */
function hc_kses( string $html ): string {
	$attributes = array_fill_keys( array( 'class', 'style', 'aria-hidden', 'role', 'focusable', 'viewbox', 'preserveaspectratio', 'xmlns', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'transform', 'fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'vector-effect' ), true );
	$allowed    = wp_kses_allowed_html( 'post' );
	foreach ( array_merge( array( 'svg' ), HC_SVG_SHAPES ) as $tag ) {
		$allowed[ $tag ] = $attributes;
	}
	$allowed['span'] = ( $allowed['span'] ?? array() ) + array( 'aria-hidden' => true );
	return wp_kses( $html, $allowed );
}

// "+ Stavka" / "− Stavka" in the editor: add or remove a question, a timetable row, a menu or membership line.
// Priority 11: Elementor removes the priority 10 filters before it sets up its own editor.
add_filter(
	'mce_external_plugins',
	static function ( $plugins ): array {
		return (array) $plugins + array( 'hc_blocks' => plugins_url( 'js/blocks.js', __DIR__ ) );
	},
	11
);
add_filter(
	'mce_buttons',
	static function ( $buttons ): array {
		return array_merge( (array) $buttons, array( 'hc_copy', 'hc_delete' ) );
	},
	11
);
