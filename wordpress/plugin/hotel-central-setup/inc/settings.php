<?php
/**
 * Site-wide details edited by hotel staff in Appearance → Customize → Hotel Central.
 * Pages, headers and footers read them through hc_setting(), so a phone number or opening hours change in one place.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Fields: key => [label, translated per language?]. */
function hc_setting_fields(): array {
	return array(
		'phone'           => array( 'Main phone (reception)', false ),
		'email'           => array( 'Main e-mail', false ),
		'spa_phone'       => array( 'Central Day Spa phone', false ),
		'spa_email'       => array( 'Central Day Spa e-mail', false ),
		'club_phone'      => array( 'Central Fitness Club phone', false ),
		'address'         => array( 'Address (street, postal code city)', false ),
		'geo'             => array( 'Map coordinates for search engines (latitude, longitude)', false ),
		'stars'           => array( 'Official star category for search engines (1–5, only once confirmed)', false ),
		'confirm_hours'   => array( 'Send opening and check-in hours to search engines (write yes, only once confirmed)', false ),
		'booking_url'     => array( 'Room booking address (eZee)', false ),
		'spa_booking_url' => array( 'Spa booking address (Lime Booking)', false ),
		'club_booking_url' => array( 'Club class booking address (Lime Booking)', false ),
		'facebook'        => array( 'Facebook', false ),
		'instagram_hotel' => array( 'Instagram — Hotel Central', false ),
		'instagram_club'  => array( 'Instagram — Central Fitness Club', false ),
		'instagram_spa'   => array( 'Instagram — Central Day Spa', false ),
		'hotel_book_label' => array( 'Hotel header — book button', true ),
		'hotel_rooms_label' => array( 'Hotel header — rooms link', true ),
		'spa_book_label'  => array( 'Spa header — book button', true ),
		'club_join_label' => array( 'Fitness Club header — join button', true ),
		'club_join_url'   => array( 'Fitness Club header — join button link', true ),
		'enquiry_email'   => array( 'E-mail that receives the meetings & events form (empty = as set up on the server)', false ),
		'hours_spa'       => array( 'Opening hours — Day Spa', true ),
		'hours_club'      => array( 'Opening hours — Fitness Club', true ),
		'hours_cafe'      => array( 'Opening hours — Central Café', true ),
		'hours_breakfast' => array( 'Breakfast hours', true ),
		'hours_checkin'   => array( 'Check-in / check-out', true ),
	);
}

function hc_lang(): string {
	$lang = function_exists( 'pll_current_language' ) ? pll_current_language() : '';
	return $lang ? $lang : 'en';
}

/** A setting in the current language (translated fields are stored as key_en / key_bs). */
function hc_setting( string $key, string $lang = '' ): string {
	$all    = get_option( 'hc_settings', array() );
	$fields = hc_setting_fields();
	if ( 'club_phone' === $key && hc_club_phone_is_shared( get_option( 'hc_settings_imported', array() ) ) ) {
		$key = 'phone';
	}
	if ( ! empty( $fields[ $key ][1] ) ) {
		$key = $key . '_' . ( $lang ? $lang : hc_lang() );
	}
	return isset( $all[ $key ] ) ? trim( (string) $all[ $key ] ) : '';
}

function hc_tel( string $phone ): string {
	return 'tel:' . preg_replace( '/[^0-9+]/', '', $phone );
}

/** An imported number shared by reception and the club has one global control. */
function hc_club_phone_is_shared( array $imported ): bool {
	$phone      = trim( (string) ( $imported['phone'] ?? '' ) );
	$club_phone = trim( (string) ( $imported['club_phone'] ?? '' ) );
	return '' !== $phone && '' !== $club_phone && hc_tel( $phone ) === hc_tel( $club_phone );
}

/**
 * The imported pages and footers carry the phone numbers and e-mails as ordinary text, so staff can see and edit them in
 * place. When one is changed in the Customizer, the old value is replaced in every public page, including its tel: and
 * mailto: links.
 *
 * @return array<string,string> old => new
 */
function hc_contact_replacements(): array {
	$old = get_option( 'hc_settings_imported', array() );
	$new = get_option( 'hc_settings', array() );
	$out = array();
	$keys = array( 'phone', 'spa_phone', 'email', 'spa_email' );
	if ( ! hc_club_phone_is_shared( $old ) ) {
		$keys[] = 'club_phone';
	}
	foreach ( $keys as $key ) {
		$from = trim( (string) ( $old[ $key ] ?? '' ) );
		$to   = trim( (string) ( $new[ $key ] ?? '' ) );
		if ( '' === $from || '' === $to || $from === $to ) {
			continue;
		}
		if ( str_ends_with( $key, 'email' ) ) {
			if ( is_email( $to ) ) {
				$out[ $from ] = $to;
			}
		} elseif ( preg_match( '~^\+?[0-9 ()/.-]{6,30}$~D', $to ) ) {
			$out[ $from ]                          = $to;
			$out[ substr( hc_tel( $from ), 4 ) ] = substr( hc_tel( $to ), 4 );
		}
	}
	return $out;
}

/**
 * The booking and social links, changed in the Customizer, also replace the imported ones wherever they stand as a link.
 *
 * @return array<string,string> pattern => new address
 */
function hc_link_replacements(): array {
	$old  = (array) get_option( 'hc_settings_imported', array() );
	$new  = (array) get_option( 'hc_settings', array() );
	$keys = array( 'booking_url', 'spa_booking_url', 'club_booking_url', 'facebook', 'instagram_hotel', 'instagram_club', 'instagram_spa' );
	$out  = array();
	foreach ( $keys as $key ) {
		$from = trim( (string) ( $old[ $key ] ?? '' ) );
		$to   = str_replace( array( '"', "'", '<', '>', '\\' ), '', trim( (string) ( $new[ $key ] ?? '' ) ) );
		if ( '' === $from || '' === $to || $from === $to || ! wp_http_validate_url( $to ) ) {
			continue;
		}
		// A link with a room or search added to it keeps that part only while it still goes to the same booking site.
		$query = wp_parse_url( $from, PHP_URL_HOST ) === wp_parse_url( $to, PHP_URL_HOST ) ? '' : '(?:\?[^"\'<>\s\\\\]*)?';
		$out[ '~' . preg_quote( $from, '~' ) . $query . '(?=["\'<>\s?#&\\\\]|$)~' ] = str_replace( array( '\\', '$' ), array( '\\\\', '\\$' ), $to );
	}
	return $out;
}

/**
 * The address, written "street, postal code city" in the Customizer, replaces the imported one in the forms the pages use.
 *
 * @return array<string,string> old => new
 */
function hc_address_replacements(): array {
	$from = trim( (string) ( get_option( 'hc_settings_imported', array() )['address'] ?? '' ) );
	$to   = str_replace( array( '"', '<', '>', '\\' ), '', trim( (string) ( get_option( 'hc_settings', array() )['address'] ?? '' ) ) );
	if ( '' === $from || $from === $to || ! str_contains( $from, ',' ) || ! str_contains( $to, ',' ) ) {
		return array();
	}
	list( $street, $town )         = array_map( 'trim', explode( ',', $from, 2 ) );
	list( $new_street, $new_town ) = array_map( 'trim', explode( ',', $to, 2 ) );
	$out = array(
		$from                  => $to,
		rawurlencode( $from )  => rawurlencode( $to ),
		$street                => $new_street,
		$town                  => $new_town,
		// The map frame spells spaces "+".
		urlencode( $street )   => urlencode( $new_street ),
		rawurlencode( $street ) => rawurlencode( $new_street ),
	);
	if ( preg_match( '/^(\d{4,6})\s+(.+)$/u', $town, $old_town ) && preg_match( '/^(\d{4,6})\s+(.+)$/u', $new_town, $next ) ) {
		$joined = '<!-- --> <!-- -->';
		$out[ $old_town[1] . $joined . $old_town[2] ]                                  = $next[1] . $joined . $next[2];
		$out[ $street . '<!-- -->, <!-- -->' . $old_town[1] . $joined . $old_town[2] ] = $to;
		$out[ '"postalCode":"' . $old_town[1] . '"' ]                                  = '"postalCode":"' . $next[1] . '"';
		$out[ '"city":"' . $old_town[2] . '"' ]                                        = '"city":"' . $next[2] . '"';
		$out[ '"addressLocality":"' . $old_town[2] . '"' ]                             = '"addressLocality":"' . $next[2] . '"';
		$out[ urlencode( "$street, {$old_town[2]}" ) ]                                 = urlencode( "$new_street, {$next[2]}" ); // The map frame has no postal code.
	}
	return $out;
}

/**
 * The footers print the Day Spa and Fitness Club hours as imported, one "Days: time" line each. Changed hours replace the
 * whole block, with any number of lines.
 *
 * @return array<string,string> pattern => block
 */
function hc_hours_replacements(): array {
	$imported = get_option( 'hc_settings_imported', array() );
	$set      = get_option( 'hc_settings', array() );
	$out      = array();
	$lines    = static fn( string $text ): array => array_values( array_filter( array_map( 'trim', explode( "\n", str_replace( "\r", '', $text ) ) ), 'strlen' ) );
	foreach ( array( 'hours_spa', 'hours_club' ) as $field ) {
		foreach ( array( 'en', 'bs' ) as $lang ) {
			$key  = "{$field}_{$lang}";
			$from = $lines( (string) ( $imported[ $key ] ?? '' ) );
			if ( ! $from || ! isset( $set[ $key ] ) || $lines( (string) $set[ $key ] ) === $from ) {
				continue;
			}
			$find  = array();
			$block = '';
			foreach ( $from as $line ) {
				$find[] = '<p class="hc-p">' . implode( '<!-- -->: <!-- -->', array_map( static fn( $part ) => preg_quote( esc_html( $part ), '~' ), explode( ': ', $line, 2 ) ) ) . '</p>';
			}
			foreach ( $lines( (string) $set[ $key ] ) as $line ) {
				$block .= '<p class="hc-p">' . esc_html( $line ) . '</p>';
			}
			$out[ '~' . implode( '\s*', $find ) . '~u' ] = addcslashes( $block, '\\$' );
		}
	}
	return $out;
}

/** Everything changed in the Customizer, put into a finished public page. */
function hc_apply_settings( string $html, array $text, array $links ): string {
	if ( $links ) {
		$html = (string) preg_replace( array_keys( $links ), array_values( $links ), $html );
	}
	return $text ? strtr( $html, $text ) : $html;
}

add_action(
	'template_redirect',
	static function (): void {
		if ( isset( $_GET['elementor-preview'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
			return;
		}
		$text  = hc_contact_replacements() + hc_address_replacements();
		$links = hc_link_replacements() + hc_hours_replacements();
		if ( $text || $links ) {
			ob_start( static fn( string $html ): string => hc_apply_settings( $html, $text, $links ) );
		}
	},
	0
);

add_action(
	'customize_register',
	function ( WP_Customize_Manager $c ) {
		$c->add_section(
			'hotel_central',
			array(
				'title'       => 'Hotel Central',
				'description' => 'Shared contacts, social and class booking links. Header texts and buttons are under Zaglavlje. If the club shares reception’s phone number, use the main phone field. Edit page-specific opening hours on the relevant page or footer in Elementor.',
				'priority'    => 30,
			)
		);
		foreach ( hc_setting_fields() as $key => list( $label, $translated ) ) {
			if ( in_array( $key, hc_header_setting_keys(), true ) || ( 'club_phone' === $key && hc_club_phone_is_shared( get_option( 'hc_settings_imported', array() ) ) ) ) {
				continue;
			}
			foreach ( $translated ? array( 'en', 'bs' ) : array( '' ) as $lang ) {
				$id = $lang ? "{$key}_{$lang}" : $key;
				$c->add_setting( "hc_settings[$id]", array( 'type' => 'option', 'sanitize_callback' => match ( true ) { str_contains( $key, 'url' ), str_starts_with( $key, 'instagram' ), 'facebook' === $key => 'esc_url_raw', str_starts_with( $key, 'hours_' ) => 'sanitize_textarea_field', str_ends_with( $key, 'email' ) => 'sanitize_email', default => 'sanitize_text_field' } ) );
				$c->add_control( "hc_settings[$id]", array( 'section' => 'hotel_central', 'label' => $label . ( $lang ? ' (' . strtoupper( $lang ) . ')' : '' ), 'type' => str_starts_with( $key, 'hours_' ) ? 'textarea' : 'text' ) );
			}
		}
	}
);
