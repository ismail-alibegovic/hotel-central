<?php
/**
 * [hc_event_form] — the enquiry form of the Meetings & Events page (type, date, guests, set-up, extras, details).
 * It posts to a REST route of this plugin, which validates exactly like the Next.js site (name, e-mail, message,
 * consent, honeypot, 5 requests per 10 minutes per visitor) and delivers the enquiry with wp_mail() to the hotel's
 * main e-mail (Customize → Hotel Central). Install an SMTP plugin (e.g. WP Mail SMTP) for reliable delivery.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function hc_event_form_copy( string $lang ): array {
	if ( 'bs' === $lang ) {
		return array(
			'subject'  => 'Sastanci i događaji', 'details' => 'Vaš događaj', 'contactTitle' => 'Vaši podaci',
			'type'     => 'Vrsta događaja', 'types' => array( 'Sastanak ili konferencija', 'Seminar ili radionica', 'Prezentacija', 'Slavlje', 'Poslovni ručak ili večera', 'Ostalo' ),
			'date'     => 'Željeni datum', 'guests' => 'Broj gostiju', 'setup' => 'Postavka sale', 'setups' => array( 'Još nisam siguran/na', 'Teatarska', 'Učionička', 'U-oblik', 'Za sastanke (boardroom)', 'Banket' ),
			'services' => 'Šta vam još treba?', 'servicesList' => array( 'Pauze za kafu', 'Ručak ili večera', 'Sobe za goste', 'Tehnička podrška' ),
			'notes'    => 'Još nešto što bismo trebali znati (nije obavezno)',
			'name'     => 'Ime i prezime', 'email' => 'Email adresa', 'phone' => 'Telefon (opcionalno)',
			'consent'  => 'Slažem se da Hotel Central koristi ove podatke kako bi odgovorio na moj upit.',
			'submit'   => 'Zatražite ponudu', 'sending' => 'Slanje…',
			'success'  => 'Hvala. Vaša poruka je dostavljena hotelu — odgovorit ćemo Vam putem emaila.',
			'errors'   => array( 'name' => 'Molimo unesite ime.', 'email' => 'Molimo unesite ispravnu email adresu.', 'message' => 'Molimo napišite poruku od najmanje 10 znakova.', 'consent' => 'Molimo potvrdite saglasnost.' ),
			'unavailable' => 'Slanje putem sajta trenutno nije dostupno. Pišite nam na %1$s ili nazovite %2$s.',
			'generic'  => 'Došlo je do greške. Pokušajte ponovo ili pišite na %1$s.',
		);
	}
	return array(
		'subject'  => 'Meetings & events', 'details' => 'Your event', 'contactTitle' => 'Your details',
		'type'     => 'Type of event', 'types' => array( 'Meeting or conference', 'Seminar or workshop', 'Presentation', 'Celebration', 'Business lunch or dinner', 'Other' ),
		'date'     => 'Preferred date', 'guests' => 'Number of guests', 'setup' => 'Room set-up', 'setups' => array( 'Not sure yet', 'Theatre', 'Classroom', 'U-shape', 'Boardroom', 'Banquet' ),
		'services' => 'What else do you need?', 'servicesList' => array( 'Coffee breaks', 'Lunch or dinner', 'Rooms for guests', 'Technical support' ),
		'notes'    => 'Anything else we should know (optional)',
		'name'     => 'Full name', 'email' => 'Email address', 'phone' => 'Phone (optional)',
		'consent'  => 'I agree that Hotel Central may use these details to answer my enquiry.',
		'submit'   => 'Request a proposal', 'sending' => 'Sending…',
		'success'  => 'Thank you. Your message has been delivered to the hotel — we will reply by email.',
		'errors'   => array( 'name' => 'Please enter your name.', 'email' => 'Please enter a valid email address.', 'message' => 'Please write a message of at least 10 characters.', 'consent' => 'Please confirm your consent.' ),
		'unavailable' => 'Online delivery is not available right now. Please email us directly at %1$s or call %2$s.',
		'generic'  => 'Something went wrong. Please try again, or email %1$s.',
	);
}

add_shortcode(
	'hc_event_form',
	function () {
		$lang = hc_lang();
		$c    = hc_event_form_copy( $lang );
		$mail = hc_setting( 'email' );
		$tel  = hc_setting( 'phone' );
		$cfg  = array(
			'endpoint' => esc_url_raw( rest_url( 'hotel-central/v1/enquiry' ) ),
			'locale'   => $lang,
			'subject'  => $c['subject'],
			'labels'   => array( 'type' => $c['type'], 'date' => $c['date'], 'guests' => $c['guests'], 'setup' => $c['setup'], 'services' => $c['services'] ),
			'errors'   => $c['errors'],
			'sending'  => $c['sending'],
			'submit'   => $c['submit'],
			'success'  => $c['success'],
			'unavailable' => sprintf( $c['unavailable'], $mail, $tel ),
			'generic'  => sprintf( $c['generic'], $mail ),
		);
		$field = function ( $id, $label, $input, $cls = '' ) {
			return sprintf( '<div class="hc-ef__field %s"><label for="hc-ef-%s">%s</label>%s</div>', esc_attr( $cls ), esc_attr( $id ), esc_html( $label ), $input );
		};
		$select = function ( $id, $items ) {
			$o = '';
			foreach ( $items as $i ) {
				$o .= sprintf( '<option>%s</option>', esc_html( $i ) );
			}
			return sprintf( '<select id="hc-ef-%1$s" name="%1$s">%2$s</select>', esc_attr( $id ), $o );
		};
		$h  = sprintf( '<form class="hc-ef" data-hc-eventform novalidate data-config="%s">', esc_attr( wp_json_encode( $cfg ) ) );
		$h .= '<p class="hc-ef__legend">' . esc_html( $c['details'] ) . '</p>';
		$h .= $field( 'type', $c['type'], $select( 'type', $c['types'] ), 'is-wide' );
		$h .= $field( 'date', $c['date'], '<input id="hc-ef-date" name="date" type="date">' );
		$h .= $field( 'guests', $c['guests'], '<input id="hc-ef-guests" name="guests" type="number" inputmode="numeric" min="1" max="500">' );
		$h .= $field( 'setup', $c['setup'], $select( 'setup', $c['setups'] ), 'is-wide' );
		$h .= '<fieldset class="hc-ef__field is-wide"><legend>' . esc_html( $c['services'] ) . '</legend><div class="hc-ef__checks">';
		foreach ( $c['servicesList'] as $s ) {
			$h .= sprintf( '<label><input type="checkbox" name="services" value="%1$s"> %1$s</label>', esc_attr( $s ) );
		}
		$h .= '</div></fieldset>';
		$h .= '<p class="hc-ef__legend">' . esc_html( $c['contactTitle'] ) . '</p>';
		$h .= $field( 'name', $c['name'], '<input id="hc-ef-name" name="name" autocomplete="name" required><p class="hc-ef__err" data-err="name" role="alert" hidden>' . esc_html( $c['errors']['name'] ) . '</p>' );
		$h .= $field( 'email', $c['email'], '<input id="hc-ef-email" name="email" type="email" autocomplete="email" required><p class="hc-ef__err" data-err="email" role="alert" hidden>' . esc_html( $c['errors']['email'] ) . '</p>' );
		$h .= $field( 'phone', $c['phone'], '<input id="hc-ef-phone" name="phone" type="tel" autocomplete="tel">', 'is-wide' );
		$h .= $field( 'notes', $c['notes'], '<textarea id="hc-ef-notes" name="notes" rows="4"></textarea>', 'is-wide' );
		$h .= '<div class="hc-ef__hp" aria-hidden="true"><input tabindex="-1" name="company" autocomplete="off"></div>';
		$h .= '<div class="hc-ef__field is-wide"><label class="hc-ef__consent"><input type="checkbox" name="consent"><span>' . esc_html( $c['consent'] ) . '</span></label><p class="hc-ef__err" data-err="consent" role="alert" hidden>' . esc_html( $c['errors']['consent'] ) . '</p></div>';
		$h .= '<div class="hc-ef__field is-wide"><button type="submit" class="hc-ef__submit">' . esc_html( $c['submit'] ) . '</button><div class="hc-ef__status" aria-live="polite" data-status></div></div>';
		return $h . '</form>';
	}
);

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'hotel-central/v1',
			'/enquiry',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true',
				'callback'            => 'hc_event_form_submit',
			)
		);
	}
);

function hc_event_form_submit( WP_REST_Request $req ) {
	$b = $req->get_json_params();
	if ( ! is_array( $b ) ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'invalid' ), 400 );
	}
	// Bots fill the hidden field: accept silently, send nothing.
	if ( ! empty( $b['company'] ) ) {
		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}
	$s = function ( $k, $max ) use ( $b ) {
		return isset( $b[ $k ] ) && is_string( $b[ $k ] ) ? mb_substr( trim( wp_strip_all_tags( $b[ $k ] ) ), 0, $max ) : '';
	};
	$name    = $s( 'name', 120 );
	$email   = $s( 'email', 200 );
	$phone   = $s( 'phone', 60 );
	$subject = $s( 'subject', 120 );
	$message = isset( $b['message'] ) && is_string( $b['message'] ) ? mb_substr( trim( $b['message'] ), 0, 5000 ) : '';
	$locale  = 'bs' === ( $b['locale'] ?? '' ) ? 'bs' : 'en';
	$errors  = array();
	if ( mb_strlen( $name ) < 2 ) {
		$errors['name'] = true;
	}
	if ( ! is_email( $email ) ) {
		$errors['email'] = true;
	}
	if ( mb_strlen( $message ) < 10 ) {
		$errors['message'] = true;
	}
	if ( empty( $b['consent'] ) ) {
		$errors['consent'] = true;
	}
	if ( $errors ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'validation', 'errors' => $errors ), 422 );
	}
	$key  = 'hc_enq_' . md5( isset( $_SERVER['REMOTE_ADDR'] ) ? (string) $_SERVER['REMOTE_ADDR'] : 'local' );
	$hits = (int) get_transient( $key );
	if ( $hits >= 5 ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'rate' ), 429 );
	}
	set_transient( $key, $hits + 1, 10 * MINUTE_IN_SECONDS );

	$to = apply_filters( 'hc_enquiry_to', hc_setting( 'email' ) );
	if ( ! is_email( $to ) ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'unavailable' ), 503 );
	}
	$body = "Name: $name\nEmail: $email\nPhone: " . ( $phone ? $phone : '—' ) . "\nSubject: $subject\nLanguage: $locale\n\n$message\n";
	$sent = wp_mail(
		$to,
		sprintf( '[hotelcentral.ba] %s — %s', $subject ? $subject : 'Enquiry', $name ),
		$body,
		array( 'Reply-To: ' . $name . ' <' . $email . '>', 'Content-Type: text/plain; charset=UTF-8' )
	);
	if ( ! $sent ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'delivery' ), 502 );
	}
	return new WP_REST_Response( array( 'ok' => true ), 200 );
}
