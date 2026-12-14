<?php
/**
 * Appearance → Customize → Boje i fontovi: the main colours and fonts of each brand, for the whole site at once.
 * The design takes them from CSS variables, so an empty field prints nothing and leaves the design as it is.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** brand => title, colours (key => label, CSS variables, value in the design) and font variables. */
function hc_design_brands(): array {
	return array(
		'hotel' => array(
			'title'  => 'Hotel Central',
			'colors' => array(
				'deep'   => array( 'Tamna zelena (zaglavlje, meni, footer)', '--deep', '#001f03' ),
				'olive'  => array( 'Zelena (sekcije i dugmad)', '--olive', '#1d5a2e' ),
				'sage'   => array( 'Svijetla zelena', '--sage', '#a4c992' ),
				'ivory'  => array( 'Pozadina stranice', '--ivory', '#f4f0ec' ),
				'ink'    => array( 'Tekst', '--ink', '#020d10' ),
				'accent' => array( 'Zlatno dugme za rezervaciju', '', '#b49a6a' ),
			),
			'fonts'  => array( 'display' => '--font-gilda', 'body' => '--font-sans' ),
		),
		'spa'   => array(
			'title'  => 'Central Day Spa',
			'colors' => array(
				'wine'  => array( 'Bordo (glavna boja)', '--ds-wine', '#401014' ),
				'lilac' => array( 'Lila', '--ds-lilac', '#cab2cd' ),
				'sage'  => array( 'Zelena', '--ds-sage', '#92b261' ),
				'cream' => array( 'Pozadina stranice', '--ds-cream', '#fbf5ef' ),
				'ink'   => array( 'Tekst', '--ds-ink', '#221315' ),
			),
			'fonts'  => array( 'display' => '--ds-display', 'body' => '--ds-body' ),
		),
		'club'  => array(
			'title'  => 'Central Fitness Club',
			'colors' => array(
				'green' => array( 'Zelena (glavna boja)', '--cfc-green', '#1d5338' ),
				'volt'  => array( 'Istaknuta boja (dugmad)', '--cfc-volt', '#e2f163' ),
				'night' => array( 'Tamna pozadina', '--cfc-night', '#0e1712' ),
				'cream' => array( 'Svijetla pozadina', '--cfc-cream', '#f4f2ec' ),
				'ink'   => array( 'Tekst', '--cfc-ink', '#121a15' ),
			),
			'fonts'  => array( 'display' => '--cfc-display', 'body' => '--cfc-body' ),
		),
	);
}

/** Fonts that come with the design and ones every computer has. */
const HC_DESIGN_FONTS = array( 'Gilda Display', 'Inter', 'Cormorant Garamond', 'DM Sans', 'Archivo', 'Georgia', 'Arial', 'Times New Roman' );

function hc_design_value( string $key ): string {
	return trim( (string) ( get_option( 'hc_design', array() )[ $key ] ?? '' ) );
}

/** The chosen font's name, only if it is one of those offered. */
function hc_design_font( string $key ): string {
	$font = hc_design_value( $key );
	return in_array( $font, HC_DESIGN_FONTS, true ) ? $font : '';
}

function hc_design_css(): string {
	$scopes = array( 'hotel' => 'html:root', 'spa' => 'html body .ds', 'club' => 'html body .cfc' );
	$css    = '';
	foreach ( hc_design_brands() as $brand => $spec ) {
		$vars = '';
		foreach ( $spec['colors'] as $key => list( , $variable ) ) {
			$color = sanitize_hex_color( hc_design_value( "{$brand}_color_{$key}" ) );
			if ( ! $color ) {
				continue;
			}
			if ( 'accent' === $key ) {
				$css .= "html body [data-hc=\"book\"] a[class*=\"b49a6a\"]{background-color:$color}";
			} else {
				$vars .= "$variable:$color;";
				if ( '--cfc-green' === $variable ) {
					$vars .= "--cfc-green-deep:color-mix(in oklab, $color 62%, black);";
				}
				// The darker and softer shades of the Day Spa colour follow it.
				if ( '--ds-wine' === $variable ) {
					$vars .= "--ds-wine-deep:color-mix(in oklab, $color 68%, black);--ds-wine-soft:color-mix(in oklab, $color 82%, white);";
				}
			}
		}
		foreach ( $spec['fonts'] as $role => $variable ) {
			$font = hc_design_font( "{$brand}_font_{$role}" );
			if ( $font ) {
				$stack = "\"$font\", " . ( 'display' === $role ? 'serif' : 'sans-serif' );
				$vars .= "$variable:$stack;";
				if ( '--font-sans' === $variable ) {
					$css .= "html body.brand-hotel, html body.brand-hotel .font-sans{font-family:$stack}";
				}
			}
		}
		if ( $vars ) {
			$css .= "{$scopes[ $brand ]}{{$vars}}";
		}
	}
	return $css;
}

add_action(
	'wp_head',
	static function (): void {
		$css = hc_design_css();
		if ( $css ) {
			echo '<style id="hc-design">' . $css . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- hex colours and font names from fixed lists.
		}
	},
	30
);

add_action(
	'customize_register',
	static function ( WP_Customize_Manager $c ): void {
		$c->add_panel( 'hc_design', array( 'title' => 'Boje i fontovi', 'priority' => 28, 'capability' => 'manage_options', 'description' => 'Glavne boje i fontovi po brendu, za cijelu stranicu. Prazno polje = kako je sada. Pojedinačni element mijenja se u Elementoru, kartica Stil.' ) );
		$choices = array( '' => 'Kao u dizajnu' ) + array_combine( HC_DESIGN_FONTS, HC_DESIGN_FONTS );
		foreach ( hc_design_brands() as $brand => $spec ) {
			$section = "hc_design_$brand";
			$c->add_section( $section, array( 'title' => $spec['title'], 'panel' => 'hc_design', 'capability' => 'manage_options' ) );
			foreach ( $spec['colors'] as $key => list( $label, , $original ) ) {
				$id = "hc_design[{$brand}_color_{$key}]";
				$c->add_setting( $id, array( 'type' => 'option', 'capability' => 'manage_options', 'sanitize_callback' => 'sanitize_hex_color' ) );
				$c->add_control( new WP_Customize_Color_Control( $c, $id, array( 'section' => $section, 'label' => $label, 'description' => "U dizajnu: $original" ) ) );
			}
			foreach ( array( 'display' => 'Font naslova', 'body' => 'Font teksta' ) as $role => $label ) {
				$id = "hc_design[{$brand}_font_{$role}]";
				$c->add_setting( $id, array( 'type' => 'option', 'capability' => 'manage_options', 'sanitize_callback' => 'sanitize_text_field' ) );
				$c->add_control( $id, array( 'section' => $section, 'label' => $label, 'type' => 'select', 'choices' => $choices ) );
			}
		}
	}
);
