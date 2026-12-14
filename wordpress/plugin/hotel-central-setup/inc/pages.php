<?php
/**
 * Pages made or copied in WordPress: which header and footer they take, whether the header lies over a top photo, and
 * "Dupliciraj" in the page list (also into the other language).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const HC_BRANDS  = array( 'hotel' => 'Hotel Central', 'spa' => 'Central Day Spa', 'club' => 'Central Fitness Club' );
const HC_LAYOUTS = array( '' => 'Automatski', 'plain' => 'Obična stranica (zaglavlje ima svoju pozadinu)', 'hero' => 'Zaglavlje preko velike fotografije na vrhu' );

/** A new page starts below the header; the design's pages, and copies of them, start under it. */
function hc_is_plain_page( int $id ): bool {
	$layout = (string) get_post_meta( $id, 'hc_layout', true );
	return 'plain' === $layout || ( 'hero' !== $layout && ! get_post_meta( $id, 'hc_next_path', true ) );
}

add_filter(
	'body_class',
	static function ( array $classes ): array {
		if ( is_page() && hc_is_plain_page( get_queried_object_id() ) ) {
			$classes[] = 'hc-plain';
		}
		return $classes;
	}
);

add_action(
	'add_meta_boxes_page',
	static function (): void {
		add_meta_box(
			'hc_page',
			'Hotel Central',
			static function ( WP_Post $post ): void {
				wp_nonce_field( 'hc_page', 'hc_page_nonce' );
				foreach ( array( 'hc_brand' => array( 'Zaglavlje i footer', HC_BRANDS ), 'hc_layout' => array( 'Vrh stranice', HC_LAYOUTS ) ) as $key => list( $label, $choices ) ) {
					$value = (string) get_post_meta( $post->ID, $key, true );
					echo '<p><label for="' . esc_attr( $key ) . '"><strong>' . esc_html( $label ) . '</strong></label><br><select id="' . esc_attr( $key ) . '" name="' . esc_attr( $key ) . '" style="width:100%">';
					if ( 'hc_brand' === $key ) {
						echo '<option value="">Kao nadređena stranica</option>';
					}
					foreach ( $choices as $option => $name ) {
						echo '<option value="' . esc_attr( $option ) . '"' . selected( $value, (string) $option, false ) . '>' . esc_html( $name ) . '</option>';
					}
					echo '</select></p>';
				}
			},
			'page',
			'side'
		);
	}
);

add_action(
	'save_post_page',
	static function ( int $id ): void {
		if ( ! isset( $_POST['hc_page_nonce'] ) || ! wp_verify_nonce( sanitize_key( $_POST['hc_page_nonce'] ), 'hc_page' ) || ! current_user_can( 'edit_post', $id ) ) {
			return;
		}
		foreach ( array( 'hc_brand' => HC_BRANDS, 'hc_layout' => HC_LAYOUTS ) as $key => $choices ) {
			$value = isset( $_POST[ $key ] ) ? sanitize_key( $_POST[ $key ] ) : '';
			if ( '' !== $value && isset( $choices[ $value ] ) ) {
				update_post_meta( $id, $key, $value );
			} else {
				delete_post_meta( $id, $key );
			}
		}
	}
);

/** The language a page can still be copied into: the other one, while the page has no translation there. */
function hc_missing_language( int $id ): string {
	if ( ! function_exists( 'pll_get_post_language' ) || ! function_exists( 'pll_get_post' ) ) {
		return '';
	}
	$other = 'bs' === pll_get_post_language( $id ) ? 'en' : 'bs';
	$there = pll_get_post( $id, $other );
	return $there && 'trash' !== get_post_status( $there ) ? '' : $other;
}

/**
 * A draft copy of a page with all its content and settings, in the same language or, linked as its translation, in the
 * other one.
 *
 * @return int|WP_Error
 */
function hc_duplicate_page( int $source, string $language = '' ) {
	$post = get_post( $source );
	if ( ! $post || 'page' !== $post->post_type ) {
		return new WP_Error( 'hc_copy', 'Stranica ne postoji.' );
	}
	$parent = (int) $post->post_parent;
	if ( $language && $parent ) {
		$parent = (int) pll_get_post( $parent, $language );
	}
	$id = wp_insert_post(
		wp_slash(
			array(
				'post_type'    => 'page',
				'post_status'  => 'draft',
				'post_title'   => $language ? $post->post_title : $post->post_title . ' — kopija',
				'post_content' => $post->post_content,
				'post_excerpt' => $post->post_excerpt,
				'post_parent'  => $parent,
				'menu_order'   => $post->menu_order,
			)
		),
		true
	);
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	// What marks the original (its place in the menu, its import key, caches) stays with the original.
	$skip = array( '_edit_lock', '_edit_last', '_wp_old_slug', '_elementor_css', '_elementor_element_cache', 'hc_next_path', 'hc_key', '_hc_key', 'hc_brand', 'hc_layout', '_hc_review_of' );
	foreach ( (array) get_post_meta( $source ) as $key => $values ) {
		if ( ! in_array( $key, $skip, true ) ) {
			foreach ( $values as $value ) {
				add_post_meta( $id, $key, wp_slash( maybe_unserialize( $value ) ) );
			}
		}
	}
	$brand = '';
	for ( $at = $source; $at && ! $brand; $at = wp_get_post_parent_id( $at ) ) {
		$brand = (string) get_post_meta( $at, 'hc_brand', true );
	}
	update_post_meta( $id, 'hc_brand', $brand ? $brand : 'hotel' );
	update_post_meta( $id, 'hc_layout', hc_is_plain_page( $source ) ? 'plain' : 'hero' );
	if ( function_exists( 'pll_set_post_language' ) ) {
		$own = pll_get_post_language( $source );
		pll_set_post_language( $id, $language ? $language : $own );
		if ( $language ) {
			$group              = (array) pll_get_post_translations( $source );
			$group[ $own ]      = $source;
			$group[ $language ] = $id;
			pll_save_post_translations( $group );
		}
	}
	return $id;
}

add_filter(
	'page_row_actions',
	static function ( array $actions, WP_Post $post ): array {
		if ( 'page' !== $post->post_type || 'trash' === $post->post_status || ! current_user_can( 'manage_options' ) ) {
			return $actions;
		}
		$link = static fn( string $language ) => wp_nonce_url( admin_url( 'admin-post.php?action=hc_duplicate&post=' . $post->ID . ( $language ? "&to=$language" : '' ) ), 'hc_duplicate_' . $post->ID );
		$actions['hc_duplicate'] = '<a href="' . esc_url( $link( '' ) ) . '">Dupliciraj</a>';
		$language                = hc_missing_language( $post->ID );
		if ( $language ) {
			$actions['hc_translate'] = '<a href="' . esc_url( $link( $language ) ) . '">Napravi ' . ( 'bs' === $language ? 'bosansku' : 'englesku' ) . ' verziju</a>';
		}
		return $actions;
	},
	10,
	2
);

add_action(
	'admin_post_hc_duplicate',
	static function (): void {
		$source = isset( $_GET['post'] ) ? (int) $_GET['post'] : 0;
		check_admin_referer( 'hc_duplicate_' . $source );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( 'Samo administrator može duplicirati stranice.', 403 );
		}
		$to     = isset( $_GET['to'] ) ? sanitize_key( $_GET['to'] ) : '';
		$result = hc_duplicate_page( $source, $to && hc_missing_language( $source ) === $to ? $to : '' );
		if ( is_wp_error( $result ) ) {
			wp_die( esc_html( $result->get_error_message() ) );
		}
		wp_safe_redirect( admin_url( "post.php?post=$result&action=edit" ) );
		exit;
	}
);
