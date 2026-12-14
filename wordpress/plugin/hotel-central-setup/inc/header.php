<?php
/**
 * Appearance → Customize → Zaglavlje: logos, texts, buttons and links of the three headers, in both languages.
 * Every field is empty until somebody fills it, and an empty field means "as it is now". Menu entries and their
 * submenus are edited in Appearance → Menus.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Per brand: logo files of the design, translated texts (prop path => label), labels that already had a setting, and
 * the buttons that can be hidden.
 */
function hc_header_brands(): array {
	return array(
		'hotel' => array(
			'title'    => 'Hotel Central',
			'logos'    => array(
				'hotel-central-logo-white.png' => 'Logotip na vrhu stranice (svijetli)',
				'hotel-central-text-white.png' => 'Logotip nakon pomjeranja stranice (svijetli)',
			),
			'texts'    => array(
				'menu'    => array( 'dict.nav.menu', 'Natpis dugmeta menija' ),
				'close'   => array( 'dict.nav.close', 'Natpis za zatvaranje menija' ),
				'skip'    => array( 'dict.nav.skip', 'Link „preskoči na sadržaj“' ),
				'address' => array( 'dict.footer.address', 'Naslov adrese u meniju' ),
				'contact' => array( 'dict.footer.contact', 'Naslov kontakta u meniju' ),
			),
			'settings' => array(
				'hotel_rooms_label' => array( 'Link za sobe — natpis', 'dict.nav.rooms' ),
				'hotel_book_label'  => array( 'Dugme za rezervaciju — natpis', 'dict.nav.book' ),
			),
			'urls'     => array( 'rooms_url' => array( 'roomsUrl', 'Link za sobe — adresa' ) ),
			'shared'   => array( 'booking_url' => 'Dugme za rezervaciju — adresa (ista na cijeloj stranici)' ),
			'buttons'  => array( 'rooms' => 'Link za sobe', 'book' => 'Dugme za rezervaciju' ),
		),
		'spa'   => array(
			'title'    => 'Central Day Spa',
			'logos'    => array(
				'dayspa-on-dark.png'           => 'Logotip na vrhu stranice (svijetli)',
				'dayspa-on-light-wordmark.png' => 'Logotip nakon pomjeranja stranice (tamni)',
			),
			'texts'    => array(
				'menu'  => array( 'c.menu', 'Natpis dugmeta menija (mobitel)' ),
				'close' => array( 'c.close', 'Natpis za zatvaranje menija' ),
				'back'  => array( 'c.hotel', 'Natpis linka nazad na hotel' ),
			),
			'settings' => array( 'spa_book_label' => array( 'Dugme za rezervaciju — natpis', 'c.book' ) ),
			'urls'     => array(),
			'shared'   => array( 'spa_booking_url' => 'Dugme za rezervaciju — adresa' ),
			'buttons'  => array( 'back' => 'Link nazad na hotel', 'book' => 'Dugme za rezervaciju' ),
		),
		'club'  => array(
			'title'    => 'Central Fitness Club',
			'logos'    => array(
				'cfc-white.png'          => 'Logotip na vrhu stranice (svijetli)',
				'cfc-white-wordmark.png' => 'Logotip nakon pomjeranja stranice (svijetli)',
			),
			'texts'    => array(
				'menu'  => array( 'c.menu', 'Natpis dugmeta menija' ),
				'close' => array( 'c.close', 'Natpis za zatvaranje menija' ),
				'back'  => array( 'c.hotel', 'Natpis linka nazad na hotel' ),
			),
			'settings' => array(
				'club_join_label' => array( 'Dugme za učlanjenje — natpis', 'c.join' ),
				'club_join_url'   => array( 'Dugme za učlanjenje — adresa', '' ),
			),
			'urls'     => array(),
			'shared'   => array(),
			'buttons'  => array( 'back' => 'Link nazad na hotel', 'join' => 'Dugme za učlanjenje' ),
		),
	);
}

/** Labels that are edited in the header sections rather than with the contact details. */
function hc_header_setting_keys(): array {
	$keys = array();
	foreach ( hc_header_brands() as $brand ) {
		$keys = array_merge( $keys, array_keys( $brand['settings'] ), array_keys( $brand['shared'] ) );
	}
	return $keys;
}

function hc_header_value( string $key ): string {
	return trim( (string) ( get_option( 'hc_header', array() )[ $key ] ?? '' ) );
}

/** Uploaded logos, under the path the header knows them by ("brand/cfc-white.png"). */
function hc_header_media(): array {
	$out = array();
	foreach ( hc_header_brands() as $brand => $spec ) {
		foreach ( array_keys( $spec['logos'] ) as $file ) {
			$url = hc_header_value( $brand . '_logo_' . sanitize_key( $file ) );
			if ( $url ) {
				$out[ 'brand/' . $file ] = esc_url_raw( $url );
			}
		}
	}
	return $out;
}

/** Puts the chosen values into a header's data and into the markup shown until the header starts. */
function hc_header_apply( string $brand, string $lang, array &$props, string &$html ): void {
	$spec = hc_header_brands()[ $brand ] ?? null;
	if ( ! $spec ) {
		return;
	}
	foreach ( hc_header_media() as $path => $url ) {
		$html = str_replace( 'hc-media://' . $path, $url, $html );
	}
	foreach ( $spec['texts'] as $key => list( $path ) ) {
		$value = hc_header_value( "{$brand}_{$key}_{$lang}" );
		if ( '' === $value ) {
			continue;
		}
		$node = &$props;
		foreach ( explode( '.', $path ) as $step ) {
			$node = &$node[ $step ];
		}
		if ( is_string( $node ) && '' !== $node ) {
			$html = str_replace( '>' . esc_html( $node ) . '<', '>' . esc_html( $value ) . '<', $html );
		}
		$node = $value;
		unset( $node );
	}
	foreach ( $spec['settings'] as list( , $path ) ) {
		$before = $path ? hc_header_default( $brand, $lang, $path ) : '';
		$node   = $props;
		foreach ( $path ? explode( '.', $path ) : array() as $step ) {
			$node = $node[ $step ] ?? '';
		}
		if ( $before && is_string( $node ) && $node !== $before ) {
			$html = str_replace( '>' . esc_html( $before ) . '<', '>' . esc_html( $node ) . '<', $html );
		}
	}
	foreach ( $spec['urls'] as $key => list( $prop ) ) {
		$value = hc_header_value( "{$brand}_{$key}_{$lang}" );
		if ( '' !== $value ) {
			$props[ $prop ] = esc_url_raw( $value );
		}
	}
	$icon = hc_header_value( $brand . '_menu_icon' );
	if ( $icon ) {
		$props['menuIcon'] = esc_url_raw( $icon );
	}
}

/** Hidden buttons and logo sizes. Nothing is printed while the fields are empty. */
function hc_header_css( string $brand ): string {
	$spec = hc_header_brands()[ $brand ] ?? null;
	if ( ! $spec ) {
		return '';
	}
	$css = '';
	foreach ( array_keys( $spec['buttons'] ) as $button ) {
		$rule = "[data-hc=\"$button\"]{display:none!important}";
		switch ( hc_header_value( "{$brand}_show_{$button}" ) ) {
			case 'hide':
				$css .= $rule;
				break;
			case 'desktop':
				$css .= "@media (max-width:63.99rem){{$rule}}";
				break;
			case 'mobile':
				$css .= "@media (min-width:64rem){{$rule}}";
				break;
		}
	}
	foreach ( array( 'mobile' => '(max-width:63.99rem)', 'desktop' => '(min-width:64rem)' ) as $size => $query ) {
		$height = (int) hc_header_value( "{$brand}_logo_height_{$size}" );
		if ( $height > 0 ) {
			$css .= "@media $query{[data-hc=\"logo\"] img{max-height:{$height}px!important}[data-hc=\"logo\"][data-hc-box]{height:{$height}px!important;width:" . ( $height * 3 ) . 'px!important}}';
		}
	}
	return $css;
}

add_action(
	'wp_head',
	static function (): void {
		$css = function_exists( 'hc_brand' ) ? hc_header_css( hc_brand() ) : '';
		if ( $css ) {
			echo '<style id="hc-header">' . $css . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- built from fixed rules and integers.
		}
	},
	20
);

/** What the design shows now, offered as the hint inside an empty field. */
function hc_header_default( string $brand, string $lang, string $path ): string {
	$node = get_option( 'hc_chrome', array() )[ $brand ][ $lang ]['header']['props'] ?? array();
	foreach ( explode( '.', $path ) as $step ) {
		$node = is_array( $node ) ? ( $node[ $step ] ?? '' ) : '';
	}
	return is_string( $node ) ? $node : '';
}

add_action(
	'customize_register',
	static function ( WP_Customize_Manager $c ): void {
		$c->add_panel( 'hc_header', array( 'title' => 'Zaglavlje', 'priority' => 29, 'capability' => 'manage_options', 'description' => 'Logotipi, natpisi, dugmad i linkovi zaglavlja. Prazno polje = kako je sada. Stavke menija i podmeniji uređuju se u Izgled → Meniji (uvučena stavka je podmeni).' ) );
		$languages = array( 'en' => 'EN', 'bs' => 'BS' );
		foreach ( hc_header_brands() as $brand => $spec ) {
			$section = "hc_header_$brand";
			$c->add_section( $section, array( 'title' => $spec['title'], 'panel' => 'hc_header', 'capability' => 'manage_options' ) );
			$add = static function ( string $id, string $label, string $type, string $sanitize, array $extra = array() ) use ( $c, $section ): void {
				$c->add_setting( $id, array( 'type' => 'option', 'capability' => 'manage_options', 'sanitize_callback' => $sanitize ) );
				$args = array( 'section' => $section, 'label' => $label ) + $extra;
				if ( 'image' === $type ) {
					$c->add_control( new WP_Customize_Image_Control( $c, $id, $args ) );
				} else {
					$c->add_control( $id, $args + array( 'type' => $type ) );
				}
			};
			foreach ( $spec['logos'] as $file => $label ) {
				$add( 'hc_header[' . $brand . '_logo_' . sanitize_key( $file ) . ']', $label, 'image', 'esc_url_raw' );
			}
			$add( "hc_header[{$brand}_logo_height_desktop]", 'Visina logotipa na desktopu (px)', 'number', 'absint' );
			$add( "hc_header[{$brand}_logo_height_mobile]", 'Visina logotipa na mobitelu (px)', 'number', 'absint' );
			$add( "hc_header[{$brand}_menu_icon]", 'Ikonica menija (umjesto linija)', 'image', 'esc_url_raw' );
			foreach ( $spec['settings'] as $key => list( $label, $path ) ) {
				foreach ( $languages as $lang => $name ) {
					$url = str_ends_with( $key, '_url' );
					$add( "hc_settings[{$key}_{$lang}]", "$label ($name)", 'text', $url ? 'esc_url_raw' : 'sanitize_text_field', array( 'input_attrs' => array( 'placeholder' => $path ? hc_header_default( $brand, $lang, $path ) : '' ) ) );
				}
			}
			foreach ( $spec['urls'] as $key => list( , $label ) ) {
				foreach ( $languages as $lang => $name ) {
					$add( "hc_header[{$brand}_{$key}_{$lang}]", "$label ($name)", 'url', 'esc_url_raw' );
				}
			}
			foreach ( $spec['shared'] as $key => $label ) {
				$add( "hc_settings[$key]", $label, 'url', 'esc_url_raw' );
			}
			foreach ( $spec['texts'] as $key => list( $path, $label ) ) {
				foreach ( $languages as $lang => $name ) {
					$add( "hc_header[{$brand}_{$key}_{$lang}]", "$label ($name)", 'text', 'sanitize_text_field', array( 'input_attrs' => array( 'placeholder' => hc_header_default( $brand, $lang, $path ) ) ) );
				}
			}
			foreach ( $spec['buttons'] as $button => $label ) {
				$add( "hc_header[{$brand}_show_{$button}]", "$label — prikaz", 'select', 'sanitize_key', array( 'choices' => array( '' => 'Svugdje (kako je sada)', 'desktop' => 'Sakrij na mobitelu', 'mobile' => 'Sakrij na desktopu', 'hide' => 'Sakrij potpuno' ) ) );
			}
		}
	}
);
