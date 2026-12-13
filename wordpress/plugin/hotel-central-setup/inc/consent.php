<?php
/**
 * Google Analytics with consent first. Nothing is added to the site until an administrator enters a GA4 measurement ID
 * (Appearance → Customize → Analitika i kolačići). With an ID, a banner asks; Google's script is requested only after
 * "Prihvatam", and the choice can be changed at any time.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function hc_sanitize_ga4( $value ): string {
	$value = strtoupper( trim( (string) $value ) );
	return preg_match( '/^G-[A-Z0-9]{6,16}$/D', $value ) ? $value : '';
}

add_action(
	'customize_register',
	static function ( WP_Customize_Manager $c ): void {
		$c->add_section( 'hc_analytics', array( 'title' => 'Analitika i kolačići', 'priority' => 31, 'capability' => 'manage_options', 'description' => 'Upišite GA4 Measurement ID (G-…). Dok je polje prazno, na stranici nema ni analitike ni obavijesti o kolačićima.' ) );
		$c->add_setting( 'hc_ga4_id', array( 'type' => 'option', 'capability' => 'manage_options', 'sanitize_callback' => 'hc_sanitize_ga4' ) );
		$c->add_control( 'hc_ga4_id', array( 'section' => 'hc_analytics', 'label' => 'GA4 Measurement ID', 'type' => 'text' ) );
	}
);

function hc_consent_texts(): array {
	$bs = function_exists( 'pll_current_language' ) && 'bs' === pll_current_language();
	return $bs
		? array( 'title' => 'Kolačići', 'text' => 'Uz vaš pristanak koristimo Google Analytics da bismo vidjeli kako se stranica koristi. Bez pristanka se ne učitava.', 'accept' => 'Prihvatam', 'reject' => 'Odbijam', 'privacy' => 'Politika privatnosti', 'settings' => 'Kolačići' )
		: array( 'title' => 'Cookies', 'text' => 'With your consent we use Google Analytics to see how the site is used. Without it, nothing is loaded.', 'accept' => 'Accept', 'reject' => 'Reject', 'privacy' => 'Privacy policy', 'settings' => 'Cookies' );
}

function hc_consent_privacy_url(): string {
	$page = (int) get_option( 'wp_page_for_privacy_policy' );
	if ( $page && function_exists( 'pll_get_post' ) ) {
		$page = (int) ( pll_get_post( $page ) ?: $page );
	}
	return $page ? (string) get_permalink( $page ) : '';
}

function hc_consent_output(): void {
	$id = hc_sanitize_ga4( get_option( 'hc_ga4_id' ) );
	if ( '' === $id ) {
		return;
	}
	$t       = hc_consent_texts();
	$privacy = hc_consent_privacy_url();
	?>
	<div id="hc-consent" class="hc-consent" role="dialog" aria-labelledby="hc-consent-title" data-ga="<?php echo esc_attr( $id ); ?>" hidden>
		<p id="hc-consent-title" class="hc-consent__title"><?php echo esc_html( $t['title'] ); ?></p>
		<p><?php echo esc_html( $t['text'] ); ?>
			<?php if ( $privacy ) : ?>
				<a href="<?php echo esc_url( $privacy ); ?>"><?php echo esc_html( $t['privacy'] ); ?></a>
			<?php endif; ?>
		</p>
		<div class="hc-consent__buttons">
			<button type="button" data-consent="denied"><?php echo esc_html( $t['reject'] ); ?></button>
			<button type="button" data-consent="granted"><?php echo esc_html( $t['accept'] ); ?></button>
		</div>
	</div>
	<button type="button" id="hc-consent-open" class="hc-consent-open" hidden><?php echo esc_html( $t['settings'] ); ?></button>
	<?php
}

// Before the footer scripts (priority 20), so consent.js finds the banner.
add_action( 'wp_footer', 'hc_consent_output', 5 );
add_action(
	'wp_enqueue_scripts',
	static function (): void {
		if ( '' === hc_sanitize_ga4( get_option( 'hc_ga4_id' ) ) ) {
			return;
		}
		$base = plugins_url( 'assets/', HC_SETUP_DIR . '/hotel-central-setup.php' );
		wp_enqueue_style( 'hc-consent', $base . 'consent.css', array(), '2.2.0' );
		wp_enqueue_script( 'hc-consent', $base . 'consent.js', array(), '2.2.0', true );
	}
);
