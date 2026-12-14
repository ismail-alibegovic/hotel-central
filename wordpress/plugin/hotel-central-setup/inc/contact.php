<?php
/**
 * The meetings & events enquiry form (the same React form as on Next.js) posts here: POST /wp-json/hc/v1/contact.
 * Same checks as the Next.js API route (src/app/api/contact/route.ts); the message goes to the address set in Appearance →
 * Customize, or else to the hotel's email address (explicit delivery configuration), with wp_mail, with Reply-To set to the visitor.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'hc/v1',
			'/contact',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true',
				'callback'            => 'hc_contact_submit',
			)
		);
	}
);

function hc_contact_submit( WP_REST_Request $req ) {
	$p = $req->get_json_params();
	if ( ! is_array( $p ) || strlen( $req->get_body() ) > 16 * 1024 ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'validation' ), 422 );
	}
	foreach ( array( 'name', 'email', 'phone', 'subject', 'message', 'company', 'locale' ) as $field ) {
		if ( isset( $p[ $field ] ) && ! is_string( $p[ $field ] ) ) {
			return new WP_REST_Response( array( 'ok' => false, 'error' => 'validation' ), 422 );
		}
	}
	if ( ! empty( $p['company'] ) ) { // Bots fill the hidden field; accept silently without sending.
		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}
	$name    = trim( (string) ( $p['name'] ?? '' ) );
	$email   = trim( (string) ( $p['email'] ?? '' ) );
	$message = trim( (string) ( $p['message'] ?? '' ) );
	$errors  = array();
	if ( strlen( $name ) < 2 || strlen( $name ) > 120 ) {
		$errors['name'] = true;
	}
	if ( ! is_email( $email ) || strlen( $email ) > 200 ) {
		$errors['email'] = true;
	}
	if ( strlen( $message ) < 10 || strlen( $message ) > 5000 ) {
		$errors['message'] = true;
	}
	if ( true !== ( $p['consent'] ?? false ) ) {
		$errors['consent'] = true;
	}
	if ( $errors ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'validation', 'errors' => $errors ), 422 );
	}

	// At most 5 messages per visitor in 10 minutes.
	$ip_key = 'hc_contact_' . md5( (string) ( $_SERVER['REMOTE_ADDR'] ?? 'local' ) );
	$count  = (int) get_transient( $ip_key );
	if ( $count >= 5 ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'rate' ), 429 );
	}
	set_transient( $ip_key, $count + 1, 10 * MINUTE_IN_SECONDS );

	$to = sanitize_email( hc_setting( 'enquiry_email' ) );
	if ( ! is_email( $to ) ) {
		$to = defined( 'HC_ENQUIRY_RECIPIENT' ) ? sanitize_email( HC_ENQUIRY_RECIPIENT ) : '';
	}
	if ( ! is_email( $to ) ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'unavailable' ), 503 );
	}
	$subject = sanitize_text_field( (string) ( $p['subject'] ?? 'Enquiry' ) );
	$body    = sprintf(
		"Name: %s\nEmail: %s\nPhone: %s\nSubject: %s\nLanguage: %s\n\n%s",
		sanitize_text_field( $name ),
		sanitize_email( $email ),
		sanitize_text_field( (string) ( $p['phone'] ?? '' ) ) ?: '—',
		$subject,
		sanitize_text_field( (string) ( $p['locale'] ?? '' ) ),
		sanitize_textarea_field( $message )
	);
	$headers = array( 'Reply-To: ' . sanitize_email( $email ) );
	$from = defined( 'HC_ENQUIRY_FROM' ) ? sanitize_email( HC_ENQUIRY_FROM ) : '';
	if ( is_email( $from ) ) {
		$headers[] = 'From: Hotel Central Website <' . $from . '>';
	} elseif ( 'production' === wp_get_environment_type() ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'unavailable' ), 503 );
	}
	$sent = wp_mail( $to, '[hotelcentral.ba] ' . $subject . ' — ' . sanitize_text_field( $name ), $body, $headers );
	if ( ! $sent ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'unavailable' ), 503 );
	}
	return new WP_REST_Response( array( 'ok' => true ), 200 );
}
