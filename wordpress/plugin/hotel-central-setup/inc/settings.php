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
		'address'         => array( 'Address (one line)', false ),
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

add_action(
	'template_redirect',
	static function (): void {
		if ( isset( $_GET['elementor-preview'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
			return;
		}
		$replace = hc_contact_replacements();
		if ( $replace ) {
			ob_start( static fn( string $html ): string => strtr( $html, $replace ) );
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
				'description' => 'Manage shared contacts, booking links and selected labels. If the club shares reception’s phone number, use the main phone field. Edit page-specific opening hours on the relevant page or footer in Elementor.',
				'priority'    => 30,
			)
		);
		foreach ( hc_setting_fields() as $key => list( $label, $translated ) ) {
			if ( 'club_phone' === $key && hc_club_phone_is_shared( get_option( 'hc_settings_imported', array() ) ) ) {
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
