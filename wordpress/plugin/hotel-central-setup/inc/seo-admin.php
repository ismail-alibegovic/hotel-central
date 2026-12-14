<?php
/**
 * One screen per page for the search title, the description and the alt texts of its photos ("SEO i alt tekstovi" under
 * the page in Pages). On a prepared copy the alt texts wait until the copy is published, because a photo's alt text is
 * shared by every page that shows it.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** The library photos a page shows: in its Elementor content and as its share image. */
function hc_page_image_ids( int $page ): array {
	$ids  = array();
	$walk = static function ( $node ) use ( &$walk, &$ids ): void {
		if ( ! is_array( $node ) ) {
			return;
		}
		if ( ! empty( $node['id'] ) && is_numeric( $node['id'] ) && isset( $node['url'] ) ) {
			$ids[] = (int) $node['id'];
		}
		array_map( $walk, $node );
	};
	$walk( json_decode( (string) get_post_meta( $page, '_elementor_data', true ), true ) );
	$ids[] = (int) get_post_meta( $page, 'hc_og_image', true );
	return array_values( array_filter( array_unique( $ids ), static fn( int $id ): bool => $id && wp_attachment_is_image( $id ) ) );
}

/** @param array{title?:string,description?:string,alts?:array<int,string>,alts_bs?:array<int,string>} $input Unslashed values. */
function hc_seo_save( int $page, array $input ) {
	if ( 'page' !== get_post_type( $page ) || ! current_user_can( 'edit_post', $page ) ) {
		return new WP_Error( 'hc_forbidden', 'Na objavljenoj stranici prvo izaberite „Pripremi izmjene“.' );
	}
	update_post_meta( $page, 'hc_seo_title', wp_slash( sanitize_text_field( $input['title'] ?? '' ) ) );
	update_post_meta( $page, 'hc_description', wp_slash( sanitize_text_field( $input['description'] ?? '' ) ) );
	$is_copy = (bool) hc_review_original( $page );
	$shown   = array_flip( hc_page_image_ids( $page ) );
	foreach ( array( 'alts' => array( '_wp_attachment_image_alt', '_hc_alt_changes' ), 'alts_bs' => array( 'hc_alt_bs', '_hc_alt_bs_changes' ) ) as $group => list( $field, $held ) ) {
		$pending = array();
		foreach ( (array) ( $input[ $group ] ?? array() ) as $photo => $alt ) {
			$photo = (int) $photo;
			$alt   = sanitize_text_field( $alt );
			$now   = 'hc_alt_bs' === $field ? hc_alt_for( $photo, 'bs' ) : (string) get_post_meta( $photo, $field, true );
			if ( ! isset( $shown[ $photo ] ) || $now === $alt ) {
				continue;
			}
			if ( $is_copy ) {
				$pending[ $photo ] = $alt;
			} elseif ( current_user_can( 'edit_post', $photo ) ) {
				update_post_meta( $photo, $field, wp_slash( $alt ) );
			}
		}
		if ( $is_copy ) {
			update_post_meta( $page, $held, wp_slash( $pending ) );
		}
	}
	return true;
}

add_filter(
	'page_row_actions',
	static function ( array $actions, WP_Post $post ): array {
		if ( current_user_can( 'edit_post', $post->ID ) ) {
			$actions['hc_seo'] = '<a href="' . esc_url( admin_url( 'edit.php?post_type=page&page=hc-seo&post=' . $post->ID ) ) . '">SEO i alt tekstovi</a>';
		}
		return $actions;
	},
	21,
	2
);

add_action(
	'admin_menu',
	static function (): void {
		add_submenu_page( 'edit.php?post_type=page', 'SEO i alt tekstovi', 'SEO i alt tekstovi', 'edit_pages', 'hc-seo', 'hc_seo_screen' );
	}
);

function hc_seo_screen(): void {
	$id = absint( $_GET['post'] ?? 0 ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
	echo '<div class="wrap"><h1>SEO i alt tekstovi</h1>';
	if ( ! $id || 'page' !== get_post_type( $id ) ) {
		echo '<p>Otvorite <a href="' . esc_url( admin_url( 'edit.php?post_type=page' ) ) . '">Pages</a> i pod nazivom stranice izaberite „SEO i alt tekstovi“.</p></div>';
		return;
	}
	if ( ! current_user_can( 'edit_post', $id ) ) {
		echo '<p>Objavljenu stranicu ne možete mijenjati direktno. U <a href="' . esc_url( admin_url( 'edit.php?post_type=page' ) ) . '">Pages</a> izaberite „Pripremi izmjene“.</p></div>';
		return;
	}
	if ( isset( $_GET['saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
		echo '<div class="notice notice-success"><p>Sačuvano.</p></div>';
	}
	$pending    = (array) get_post_meta( $id, '_hc_alt_changes', true );
	$pending_bs = (array) get_post_meta( $id, '_hc_alt_bs_changes', true );
	printf( '<h2>%s</h2><p><a href="%s" target="_blank" rel="noopener">Pogledaj stranicu</a></p>', esc_html( get_the_title( $id ) ), esc_url( 'publish' === get_post_status( $id ) ? get_permalink( $id ) : get_preview_post_link( $id ) ) );
	echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
	wp_nonce_field( "hc_seo_$id" );
	echo '<input type="hidden" name="action" value="hc_seo"><input type="hidden" name="post" value="' . (int) $id . '"><table class="form-table">';
	printf( '<tr><th><label for="hc-title">Naslov za Google i karticu preglednika</label></th><td><input id="hc-title" name="title" class="large-text" value="%s"><p class="description">Preporuka: do 60 znakova. Prazno polje koristi naziv stranice.</p></td></tr>', esc_attr( get_post_meta( $id, 'hc_seo_title', true ) ) );
	printf( '<tr><th><label for="hc-description">Meta opis</label></th><td><textarea id="hc-description" name="description" class="large-text" rows="3">%s</textarea><p class="description">Preporuka: do 155 znakova.</p></td></tr>', esc_textarea( get_post_meta( $id, 'hc_description', true ) ) );
	echo '</table><h2>Alt tekstovi fotografija na ovoj stranici</h2><p>Kratko opišite šta je na slici: engleski za engleske stranice, bosanski za bosanske. Isti tekst vrijedi svuda gdje se ta fotografija koristi.</p><table class="widefat striped"><tbody>';
	foreach ( hc_page_image_ids( $id ) as $photo ) {
		printf(
			'<tr><td style="width:110px">%1$s</td><td><strong>%2$s</strong><br><label for="hc-alt-%3$d">Alt tekst (engleski)</label><input id="hc-alt-%3$d" name="alts[%3$d]" class="large-text" value="%4$s"><br><label for="hc-alt-bs-%3$d">Alt tekst (bosanski)</label><input id="hc-alt-bs-%3$d" name="alts_bs[%3$d]" class="large-text" lang="bs" value="%5$s"></td></tr>',
			wp_get_attachment_image( $photo, array( 90, 90 ), false, array( 'style' => 'width:90px;height:90px;object-fit:cover' ) ),
			esc_html( wp_basename( (string) get_attached_file( $photo ) ) ),
			(int) $photo,
			esc_attr( $pending[ $photo ] ?? get_post_meta( $photo, '_wp_attachment_image_alt', true ) ),
			esc_attr( $pending_bs[ $photo ] ?? hc_alt_for( $photo, 'bs' ) )
		);
	}
	echo '</tbody></table>';
	submit_button( 'Sačuvaj' );
	echo '</form></div>';
}

add_action(
	'admin_post_hc_seo',
	static function (): void {
		$id = absint( $_POST['post'] ?? 0 );
		check_admin_referer( "hc_seo_$id" );
		$result = hc_seo_save( $id, wp_unslash( array( 'title' => $_POST['title'] ?? '', 'description' => $_POST['description'] ?? '', 'alts' => (array) ( $_POST['alts'] ?? array() ), 'alts_bs' => (array) ( $_POST['alts_bs'] ?? array() ) ) ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- sanitised in hc_seo_save.
		if ( is_wp_error( $result ) ) {
			wp_die( esc_html( $result->get_error_message() ), 'Hotel Central', array( 'response' => 403, 'back_link' => true ) );
		}
		wp_safe_redirect( admin_url( "edit.php?post_type=page&page=hc-seo&post=$id&saved=1" ) );
		exit;
	}
);
