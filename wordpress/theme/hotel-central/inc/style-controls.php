<?php
/**
 * What makes Elementor's Style and Advanced tabs work on top of the site's design.
 *
 * Elementor's stylesheets sit in the lowest CSS layer, so the design (Tailwind) wins over them. The one thing that
 * beats every later layer is an !important declaration in that lowest layer, so every declaration a person sets in the
 * editor gets one. The imported pages set none of these, so nothing changes until somebody changes it.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** CSS properties a person sets by hand; layout switches Elementor writes itself (--display…) are left alone. */
const HC_STYLE_PROPERTIES = '/^(color|fill|stroke|opacity|background(-[a-z-]+)?|font(-[a-z-]+)?|line-height|letter-spacing|word-spacing|text-[a-z-]+|margin(-[a-z-]+)?|padding(-[a-z-]+)?|gap|row-gap|column-gap|border(-[a-z-]+)?|box-shadow|width|max-width|min-height|height|object-fit|object-position|aspect-ratio)$/';

/** Set on a widget, these have to reach the text inside it, which carries the design's own classes. */
const HC_INHERITED_PROPERTIES = '/^(color|font-family|font-size|font-weight|font-style|line-height|letter-spacing|word-spacing|text-transform|text-decoration|text-align|text-shadow)$/';

/** Set on a widget that has no box of its own (.hc-c, .hc-img), these need the box back. */
const HC_BOX_PROPERTIES = '/^(margin|padding|background|border|box-shadow|width|max-width|min-height|height|opacity)/';

/**
 * A control's selectors with the declarations made strong enough to show.
 *
 * @param array<string,string> $selectors Elementor's selector => declarations templates.
 * @return array<string,string>
 */
function hc_style_selectors( array $selectors, bool $is_widget ): array {
	$out = array();
	$add = static function ( string $selector, string $declaration ) use ( &$out ): void {
		$out[ $selector ] = ( $out[ $selector ] ?? '' ) . $declaration;
	};
	foreach ( $selectors as $selector => $css ) {
		foreach ( array_filter( array_map( 'trim', explode( ';', (string) $css ) ), 'strlen' ) as $declaration ) {
			if ( ! preg_match( '/^(-{0,2}[a-zA-Z][\w-]*)\s*:\s*(.+)$/s', $declaration, $m ) ) {
				$add( $selector, $declaration . ';' );
				continue;
			}
			list( , $property, $value ) = $m;
			// Containers take spacing and size through variables that the design's classes never read.
			$real = str_starts_with( $property, '--' ) ? substr( $property, 2 ) : $property;
			if ( ! preg_match( HC_STYLE_PROPERTIES, $real ) ) {
				$add( $selector, "$property: $value;" );
				continue;
			}
			$value = preg_replace( '/\s*!important\s*$/', '', $value );
			if ( $real !== $property ) {
				$add( $selector, "$property: $value;" );
			}
			$add( $selector, "$real: $value !important;" );
			if ( ! $is_widget ) {
				continue;
			}
			if ( preg_match( HC_INHERITED_PROPERTIES, $real ) && ! str_contains( $selector, '*' ) ) {
				$inside = implode( ', ', array_map( static fn( $part ) => trim( $part ) . ' *', explode( ',', $selector ) ) );
				$add( $inside, "$real: inherit !important;" );
			}
			// The rule carries the person's value in an unused variable: Elementor leaves a rule out while its value is
			// empty, but the editor writes a rule with no value in it for every widget, which boxed them all.
			if ( preg_match( HC_BOX_PROPERTIES, $real ) && str_contains( $selector, '{{WRAPPER}}' ) && str_contains( $value, '{{' ) ) {
				$add( '{{WRAPPER}}.hc-c, {{WRAPPER}}.hc-img', "--hc-box: $value; display: block !important;" );
			}
		}
	}
	return $out;
}

add_action(
	'elementor/element/after_section_end',
	static function ( $element, $section_id ): void {
		if ( ! $element instanceof \Elementor\Element_Base ) {
			return;
		}
		$is_widget = $element instanceof \Elementor\Widget_Base;
		foreach ( (array) $element->get_controls() as $id => $control ) {
			if ( ( $control['section'] ?? '' ) !== $section_id || empty( $control['selectors'] ) || ! is_array( $control['selectors'] ) ) {
				continue;
			}
			$selectors = hc_style_selectors( $control['selectors'], $is_widget );
			if ( $selectors !== $control['selectors'] ) {
				$element->update_control( $id, array( 'selectors' => $selectors ) );
			}
		}
	},
	10,
	2
);

/**
 * A section added in WordPress (no classes of its own, none of the design's widgets directly inside) keeps Elementor's
 * layout. The same rule runs in the editor, in the islands script.
 */
add_action(
	'elementor/frontend/container/before_render',
	static function ( $container ): void {
		if ( '' !== trim( (string) $container->get_settings( 'css_classes' ) ) ) {
			return;
		}
		foreach ( (array) $container->get_data( 'elements' ) as $child ) {
			if ( preg_match( '/\bhc-(c|img)\b/', (string) ( $child['settings']['_css_classes'] ?? '' ) ) ) {
				return;
			}
		}
		$container->add_render_attribute( '_wrapper', 'class', 'hc-new' );
	}
);

/*
 * Fonts offered in the Style tab: the five that come with the design and the ones every computer has. Google Fonts stay
 * off, as before: fetching one while a page is being drawn can stall the page, and loading it from Google would send
 * every visitor's address there.
 */
add_filter( 'pre_option_elementor_google_font', static fn() => '0' );
add_filter(
	'elementor/fonts/additional_fonts',
	static fn( $fonts ) => array_merge( (array) $fonts, array_fill_keys( array( 'Gilda Display', 'Inter', 'Cormorant Garamond', 'DM Sans', 'Archivo' ), 'system' ) )
);

/** Elementor keeps the generated stylesheets; after a theme update they have to be written again. */
add_action(
	'init',
	static function (): void {
		if ( get_option( 'hc_css_version' ) === HC_THEME_VERSION || ! class_exists( '\Elementor\Plugin' ) ) {
			return;
		}
		\Elementor\Plugin::$instance->files_manager->clear_cache();
		update_option( 'hc_css_version', HC_THEME_VERSION );
	},
	20
);
