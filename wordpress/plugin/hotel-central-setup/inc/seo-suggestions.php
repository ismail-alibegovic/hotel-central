<?php
/**
 * The prepared search titles, descriptions and missing photo descriptions, applied to a site that already has content
 * (Pages → "SEO prijedlozi", administrators only). A value is replaced only while it still is the one the site was
 * imported with, so anything staff have written stays; what was replaced is kept and can be put back.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const HC_SEO_BACKUP = 'hc_seo_backup';

/** @return list<array{id:int,field:string,now:string,new:string,state:string}> state: apply, done, edited or waiting. */
function hc_seo_plan(): array {
	$recommended = (array) json_decode( (string) file_get_contents( HC_SETUP_DIR . '/data/seo-recommended.json' ), true );
	$plan        = array();
	// A field that was applied once is the staff's from then on, whatever they set it to.
	$applied     = (array) get_option( HC_SEO_BACKUP, array() );
	$pages       = get_posts( array( 'post_type' => 'page', 'post_status' => 'publish', 'meta_key' => 'hc_key', 'numberposts' => -1, 'lang' => '' ) );
	foreach ( $pages as $page ) {
		$lang = function_exists( 'pll_get_post_language' ) ? (string) pll_get_post_language( $page->ID ) : 'en';
		$new  = $recommended[ get_post_meta( $page->ID, 'hc_key', true ) ][ $lang ] ?? null;
		if ( ! $new ) {
			continue;
		}
		// Changing a page that has a prepared copy would block publishing that copy.
		$waiting = (bool) get_posts( array( 'post_type' => 'page', 'post_status' => array( 'draft', 'pending' ), 'meta_key' => '_hc_review_of', 'meta_value' => $page->ID, 'fields' => 'ids', 'numberposts' => 1, 'lang' => '' ) );
		foreach ( array( 'hc_seo_title' => 'title', 'hc_description' => 'description' ) as $field => $name ) {
			$now    = (string) get_post_meta( $page->ID, $field, true );
			$edited = isset( $applied[ $page->ID ][ $field ] ) || $now !== $new[ "old_$name" ];
			$state  = $now === $new[ $name ] ? 'done' : ( $edited ? 'edited' : ( $waiting ? 'waiting' : 'apply' ) );
			$plan[] = array( 'id' => $page->ID, 'field' => $field, 'now' => $now, 'new' => $new[ $name ], 'state' => $state );
		}
	}
	foreach ( get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image', 'numberposts' => -1, 'lang' => '' ) ) as $photo ) {
		$english = hc_alt_defaults()[ hc_alt_key( (string) get_attached_file( $photo->ID ) ) ]['en'] ?? '';
		if ( $english && ! isset( $applied[ $photo->ID ]['_wp_attachment_image_alt'] ) && '' === (string) get_post_meta( $photo->ID, '_wp_attachment_image_alt', true ) ) {
			$plan[] = array( 'id' => $photo->ID, 'field' => '_wp_attachment_image_alt', 'now' => '', 'new' => $english, 'state' => 'apply' );
		}
	}
	return $plan;
}

/** Applies every "apply" row and returns how many were changed. */
function hc_seo_apply(): int {
	$backup  = (array) get_option( HC_SEO_BACKUP, array() );
	$changed = 0;
	foreach ( hc_seo_plan() as $row ) {
		if ( 'apply' !== $row['state'] ) {
			continue;
		}
		$backup[ $row['id'] ][ $row['field'] ] = array( 'old' => $row['now'], 'new' => $row['new'] );
		update_post_meta( $row['id'], $row['field'], wp_slash( $row['new'] ) );
		++$changed;
	}
	update_option( HC_SEO_BACKUP, $backup, false );
	return $changed;
}

/** Puts back what hc_seo_apply() replaced, except where someone has changed the value since. */
function hc_seo_rollback(): int {
	$restored = 0;
	$kept     = array();
	foreach ( (array) get_option( HC_SEO_BACKUP, array() ) as $id => $fields ) {
		foreach ( (array) $fields as $field => $value ) {
			if ( (string) get_post_meta( (int) $id, $field, true ) === $value['new'] ) {
				update_post_meta( (int) $id, $field, wp_slash( $value['old'] ) );
				++$restored;
			} else {
				// Changed since by staff: stays remembered, so applying again cannot replace it.
				$kept[ $id ][ $field ] = $value;
			}
		}
	}
	if ( $kept ) {
		update_option( HC_SEO_BACKUP, $kept, false );
	} else {
		delete_option( HC_SEO_BACKUP );
	}
	return $restored;
}

add_action(
	'admin_menu',
	static function (): void {
		add_submenu_page( 'edit.php?post_type=page', 'SEO prijedlozi', 'SEO prijedlozi', 'manage_options', 'hc-seo-suggestions', 'hc_seo_suggestions_screen' );
	}
);

function hc_seo_suggestions_screen(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$labels = array(
		'apply'   => 'Bit će primijenjeno',
		'done'    => 'Već primijenjeno',
		'edited'  => 'Ručno izmijenjeno, ostaje',
		'waiting' => 'Stranica ima pripremljene izmjene, preskače se',
	);
	$fields = array( 'hc_seo_title' => 'Naslov', 'hc_description' => 'Meta opis', '_wp_attachment_image_alt' => 'Alt tekst (engleski)' );
	$plan   = hc_seo_plan();
	echo '<div class="wrap"><h1>SEO prijedlozi</h1><p>Pripremljeni naslovi, opisi i alt tekstovi. Zamjenjuju samo tekst koji niko nije mijenjao, a prethodne vrijednosti se čuvaju.</p>';
	if ( isset( $_GET['changed'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
		printf( '<div class="notice notice-success"><p>Izmijenjeno polja: %d.</p></div>', absint( $_GET['changed'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}
	echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="hc_seo_suggestions">';
	wp_nonce_field( 'hc_seo_suggestions' );
	submit_button( 'Primijeni prijedloge', 'primary', 'apply', false );
	echo ' ';
	if ( get_option( HC_SEO_BACKUP ) ) {
		submit_button( 'Vrati prethodne vrijednosti', 'secondary', 'rollback', false );
	}
	echo '</form><table class="widefat striped"><thead><tr><th>Stranica / fotografija</th><th>Polje</th><th>Sada</th><th>Prijedlog</th><th>Stanje</th></tr></thead><tbody>';
	foreach ( $plan as $row ) {
		printf(
			'<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>',
			esc_html( '_wp_attachment_image_alt' === $row['field'] ? wp_basename( (string) get_attached_file( $row['id'] ) ) : get_the_title( $row['id'] ) ),
			esc_html( $fields[ $row['field'] ] ),
			esc_html( $row['now'] ),
			esc_html( $row['new'] ),
			esc_html( $labels[ $row['state'] ] )
		);
	}
	echo '</tbody></table></div>';
}

add_action(
	'admin_post_hc_seo_suggestions',
	static function (): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( 'Ovo može samo administrator.', 'Hotel Central', array( 'response' => 403 ) );
		}
		check_admin_referer( 'hc_seo_suggestions' );
		$changed = isset( $_POST['rollback'] ) ? hc_seo_rollback() : hc_seo_apply();
		wp_safe_redirect( admin_url( "edit.php?post_type=page&page=hc-seo-suggestions&changed=$changed" ) );
		exit;
	}
);
