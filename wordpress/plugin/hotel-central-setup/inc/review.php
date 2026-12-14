<?php
/**
 * "Hotel Editor" prepares changes; an administrator publishes them.
 *
 * WordPress has no such role of its own: anyone who may edit a published page changes it live. So the Hotel Editor may not
 * edit published pages at all. Instead they work on a draft copy of the page, send it for review, and an administrator
 * puts the copy's content into the live page (same address, language and menu entries), keeping the old version as a
 * revision.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const HC_EDITOR_ROLE   = 'hc_editor';
const HC_ROLE_VERSION  = '1';
/** What a copy takes from the live page and gives back when it is published. */
const HC_REVIEW_META = array( '_elementor_data', '_elementor_page_settings', '_elementor_edit_mode', '_elementor_template_type', '_elementor_version', '_wp_page_template', '_thumbnail_id', 'hc_brand', 'hc_layout', 'hc_next_path', 'hc_description', 'hc_seo_title', 'hc_og_image', 'hc_noindex' );

/** The plugin is updated by replacing its files, so the role is set up on the first request rather than on activation. */
add_action(
	'init',
	static function (): void {
		if ( get_option( 'hc_role_version' ) === HC_ROLE_VERSION && get_role( HC_EDITOR_ROLE ) ) {
			return;
		}
		remove_role( HC_EDITOR_ROLE );
		add_role(
			HC_EDITOR_ROLE,
			'Hotel Editor (bez objavljivanja)',
			array_fill_keys( array( 'read', 'upload_files', 'edit_posts', 'delete_posts', 'edit_pages', 'edit_others_pages', 'delete_pages' ), true )
		);
		update_option( 'hc_role_version', HC_ROLE_VERSION );
	}
);

function hc_review_original( int $id ): int {
	return (int) get_post_meta( $id, '_hc_review_of', true );
}

/** Everything a visitor sees of a page, to notice that it changed while a copy was being prepared. */
function hc_review_fingerprint( int $id ): string {
	$post = get_post( $id );
	$meta = array();
	foreach ( HC_REVIEW_META as $key ) {
		// Elementor rewrites its version number on its own.
		if ( '_elementor_version' !== $key ) {
			$meta[ $key ] = (string) maybe_serialize( get_post_meta( $id, $key, true ) );
		}
	}
	return md5( wp_json_encode( array( $post->post_title, $post->post_content, $meta ) ) );
}

/* ---- Keeping published markup intact when an editor saves ---- */

/*
 * The pages carry SVG icons and other markup that WordPress removes from anything saved by a user without
 * "unfiltered_html". Giving editors that right would let them put scripts into a page an administrator then opens and
 * publishes. Instead, text that is already part of the page is kept exactly as it is, and only new text is filtered.
 */

function hc_collect_strings( $node, array &$known ): void {
	if ( is_array( $node ) ) {
		foreach ( $node as $value ) {
			hc_collect_strings( $value, $known );
		}
	} elseif ( is_string( $node ) ) {
		$known[ $node ] = true;
	}
}

function hc_protect_markup( $node, array $known ) {
	if ( is_array( $node ) ) {
		return array_map( static fn( $value ) => hc_protect_markup( $value, $known ), $node );
	}
	if ( ! is_string( $node ) || isset( $known[ $node ] ) ) {
		return $node;
	}
	// A link written as a bare address is not markup, so the HTML filter does not see it.
	return hc_is_script_address( $node ) ? '' : hc_kses( $node );
}

/** A value a browser would run when used as a link, however it is disguised with entities, tabs or line breaks. */
function hc_is_script_address( string $value ): bool {
	$bare = preg_replace( '/[\t\r\n\x00]+/', '', html_entity_decode( $value, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	return (bool) preg_match( '/^(javascript:|vbscript:|data:[\w.+\/-]*[;,])/i', ltrim( (string) $bare, "\x00..\x20" ) );
}

function hc_drop_script_addresses( $node ) {
	if ( is_array( $node ) ) {
		return array_map( 'hc_drop_script_addresses', $node );
	}
	return is_string( $node ) && hc_is_script_address( $node ) ? '' : $node;
}

/** Writes post meta without content filters; only for values that are already published or filtered here. */
function hc_store_meta_raw( int $id, string $key, string $value ): void {
	global $wpdb;
	$found = $wpdb->get_var( $wpdb->prepare( "SELECT meta_id FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s LIMIT 1", $id, $key ) );
	if ( $found ) {
		$wpdb->update( $wpdb->postmeta, array( 'meta_value' => $value ), array( 'meta_id' => $found ) );
	} else {
		$wpdb->insert( $wpdb->postmeta, array( 'post_id' => $id, 'meta_key' => $key, 'meta_value' => $value ) );
	}
	wp_cache_delete( $id, 'post_meta' );
}

/** The page and the texts that were in it before this save. */
function hc_known_strings( int $id ): array {
	$known  = array();
	$parent = wp_is_post_revision( $id ) ? (int) wp_is_post_revision( $id ) : $id;
	foreach ( array_filter( array_unique( array( $id, $parent, hc_review_original( $parent ) ) ) ) as $source ) {
		hc_collect_strings( json_decode( (string) get_metadata( 'post', $source, '_elementor_data', true ), true ), $known );
	}
	return $known;
}

add_action(
	'elementor/document/before_save',
	static function ( $document, $data ): void {
		if ( current_user_can( 'unfiltered_html' ) || ! isset( $data['elements'] ) ) {
			return;
		}
		$id = (int) $document->get_post()->ID;
		$GLOBALS['hc_protected_save'][ $id ] = hc_protect_markup( $data['elements'], hc_known_strings( $id ) );
	},
	10,
	2
);

add_action(
	'elementor/document/after_save',
	static function ( $document ): void {
		$id = (int) $document->get_post()->ID;
		if ( ! isset( $GLOBALS['hc_protected_save'][ $id ] ) ) {
			return;
		}
		$json = wp_json_encode( $GLOBALS['hc_protected_save'][ $id ] );
		unset( $GLOBALS['hc_protected_save'][ $id ] );
		hc_store_meta_raw( $id, '_elementor_data', $json );
		delete_post_meta( $id, '_elementor_element_cache' );
		delete_post_meta( $id, '_elementor_css' );
	},
	20
);

/** The draft copy of a published page: the existing one, or a new one. */
function hc_review_create( int $page ) {
	$post = get_post( $page );
	if ( ! $post || 'page' !== $post->post_type || 'publish' !== $post->post_status ) {
		return new WP_Error( 'hc_not_live', 'Priprema izmjena je za objavljene stranice.' );
	}
	if ( ! current_user_can( 'edit_pages' ) ) {
		return new WP_Error( 'hc_forbidden', 'Nemate pravo na pripremu izmjena.' );
	}
	$existing = get_posts( array( 'post_type' => 'page', 'post_status' => array( 'draft', 'pending' ), 'meta_key' => '_hc_review_of', 'meta_value' => $page, 'fields' => 'ids', 'numberposts' => 1, 'lang' => '' ) );
	if ( $existing ) {
		return (int) $existing[0];
	}
	$copy = wp_insert_post(
		wp_slash(
			array(
				'post_type'      => 'page',
				'post_status'    => 'draft',
				'post_title'     => $post->post_title,
				'post_content'   => $post->post_content,
				'post_parent'    => $post->post_parent,
				'menu_order'     => $post->menu_order,
				'comment_status' => 'closed',
			)
		),
		true
	);
	if ( is_wp_error( $copy ) ) {
		return $copy;
	}
	// The markup is copied as it is: it is the site's own, already published.
	wp_update_post_content_raw( $copy, $post->post_content );
	foreach ( HC_REVIEW_META as $key ) {
		if ( metadata_exists( 'post', $page, $key ) ) {
			$value = get_post_meta( $page, $key, true );
			if ( is_string( $value ) ) {
				hc_store_meta_raw( $copy, $key, $value );
			} else {
				update_post_meta( $copy, $key, wp_slash( $value ) );
			}
		}
	}
	update_post_meta( $copy, '_hc_review_of', $page );
	update_post_meta( $copy, '_hc_review_base', hc_review_fingerprint( $page ) );
	if ( function_exists( 'pll_set_post_language' ) && pll_get_post_language( $page ) ) {
		pll_set_post_language( $copy, pll_get_post_language( $page ) );
	}
	return (int) $copy;
}

/** Writes post_content without the HTML filter that applies to what a restricted user types. */
function wp_update_post_content_raw( int $id, string $content ): void {
	global $wpdb;
	$wpdb->update( $wpdb->posts, array( 'post_content' => $content ), array( 'ID' => $id ) );
	clean_post_cache( $id );
}

function hc_review_submit( int $copy ) {
	if ( ! hc_review_original( $copy ) || ! current_user_can( 'edit_post', $copy ) ) {
		return new WP_Error( 'hc_forbidden', 'Ovu pripremu ne možete poslati.' );
	}
	$result = wp_update_post( array( 'ID' => $copy, 'post_status' => 'pending' ), true );
	if ( is_wp_error( $result ) ) {
		return $result;
	}
	wp_mail(
		get_option( 'admin_email' ),
		'Izmjene čekaju odobrenje: ' . get_the_title( $copy ),
		'Pripremljene su izmjene za stranicu „' . get_the_title( hc_review_original( $copy ) ) . "“.\n\n" . admin_url( 'edit.php?post_type=page&post_status=pending' )
	);
	return true;
}

/** Puts the copy into the live page. $force publishes even if the live page changed after the copy was made. */
function hc_review_publish( int $copy, bool $force = false ) {
	$page = hc_review_original( $copy );
	if ( ! $page || ! get_post( $page ) || ! in_array( get_post_status( $copy ), array( 'draft', 'pending' ), true ) ) {
		return new WP_Error( 'hc_missing', 'Priprema ili stranica više ne postoji.' );
	}
	if ( ! current_user_can( 'publish_pages' ) || ! current_user_can( 'edit_post', $page ) ) {
		return new WP_Error( 'hc_forbidden', 'Izmjene objavljuje administrator.' );
	}
	if ( ! $force && hc_review_fingerprint( $page ) !== get_post_meta( $copy, '_hc_review_base', true ) ) {
		return new WP_Error( 'hc_conflict', 'Stranica je promijenjena nakon što je priprema napravljena.' );
	}

	// Keep what is live now, Elementor content included (Elementor copies its meta onto revisions).
	_wp_put_post_revision( $page );

	$source = get_post( $copy );
	wp_update_post( wp_slash( array( 'ID' => $page, 'post_title' => $source->post_title ) ) );
	wp_update_post_content_raw( $page, $source->post_content );
	foreach ( HC_REVIEW_META as $key ) {
		if ( metadata_exists( 'post', $copy, $key ) ) {
			update_post_meta( $page, $key, wp_slash( get_post_meta( $copy, $key, true ) ) );
		} else {
			delete_post_meta( $page, $key );
		}
	}
	foreach ( array( '_hc_alt_changes' => '_wp_attachment_image_alt', '_hc_alt_bs_changes' => 'hc_alt_bs' ) as $pending => $field ) {
		foreach ( (array) get_post_meta( $copy, $pending, true ) as $photo => $alt ) {
			if ( $photo && current_user_can( 'edit_post', $photo ) ) {
				update_post_meta( $photo, $field, wp_slash( $alt ) );
			}
		}
	}
	// The copy can be written by other routes than the Elementor save above.
	$elements = json_decode( (string) get_post_meta( $page, '_elementor_data', true ), true );
	if ( is_array( $elements ) ) {
		$safe = hc_drop_script_addresses( $elements );
		if ( $safe !== $elements ) {
			hc_store_meta_raw( $page, '_elementor_data', wp_json_encode( $safe ) );
		}
	}
	// Elementor rebuilds the page's styles and cached output from the new content.
	delete_post_meta( $page, '_elementor_css' );
	delete_post_meta( $page, '_elementor_element_cache' );
	if ( class_exists( '\Elementor\Plugin' ) ) {
		\Elementor\Plugin::$instance->files_manager->clear_cache();
	}
	clean_post_cache( $page );
	wp_trash_post( $copy );
	return true;
}

/** A copy never becomes a page of its own: not by the Publish button, Quick Edit, scheduling or REST. */
add_filter(
	'wp_insert_post_data',
	static function ( array $data, array $post ): array {
		if ( ! empty( $post['ID'] ) && in_array( $data['post_status'], array( 'publish', 'future', 'private' ), true ) && hc_review_original( (int) $post['ID'] ) ) {
			$data['post_status'] = 'pending';
		}
		return $data;
	},
	20,
	2
);

/** Linking a page to its translation changes the live page's language switch, so it is left to administrators. */
add_action(
	'admin_init',
	static function (): void {
		if ( ! current_user_can( 'publish_pages' ) ) {
			unset( $_POST['post_tr_lang'], $_GET['post_tr_lang'], $_REQUEST['post_tr_lang'] ); // phpcs:ignore WordPress.Security.NonceVerification
		}
	},
	0
);

/* ---- Admin screens ---- */

function hc_review_url( string $action, int $id ): string {
	return wp_nonce_url( admin_url( "admin-post.php?action=hc_review_$action&post=$id" ), "hc_review_{$action}_$id" );
}

add_filter(
	'page_row_actions',
	static function ( array $actions, WP_Post $post ): array {
		if ( hc_review_original( $post->ID ) ) {
			if ( current_user_can( 'publish_pages' ) ) {
				$actions['hc_publish'] = '<a href="' . esc_url( hc_review_url( 'publish', $post->ID ) ) . '"><strong>Objavi izmjene</strong></a>';
			} elseif ( 'draft' === $post->post_status && current_user_can( 'edit_post', $post->ID ) ) {
				$actions['hc_submit'] = '<a href="' . esc_url( hc_review_url( 'submit', $post->ID ) ) . '"><strong>Pošalji na odobrenje</strong></a>';
			}
		} elseif ( 'publish' === $post->post_status && current_user_can( 'edit_pages' ) ) {
			$actions['hc_prepare'] = '<a href="' . esc_url( hc_review_url( 'create', $post->ID ) ) . '">Pripremi izmjene</a>';
		}
		return $actions;
	},
	20,
	2
);

add_filter(
	'display_post_states',
	static function ( array $states, WP_Post $post ): array {
		if ( hc_review_original( $post->ID ) ) {
			$states['hc_review'] = 'priprema izmjena';
		}
		return $states;
	},
	10,
	2
);

/** The same actions on the admin bar while looking at the copy (preview) or editing it. */
add_action(
	'admin_bar_menu',
	static function ( WP_Admin_Bar $bar ): void {
		$id = is_admin() ? absint( $_GET['post'] ?? 0 ) : get_queried_object_id(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
		if ( ! $id || ! hc_review_original( $id ) || ! current_user_can( 'edit_post', $id ) ) {
			return;
		}
		$action = current_user_can( 'publish_pages' ) ? array( 'publish', 'Objavi izmjene' ) : array( 'submit', 'Pošalji na odobrenje' );
		$bar->add_node( array( 'id' => 'hc-review', 'title' => $action[1], 'href' => hc_review_url( $action[0], $id ) ) );
	},
	90
);

foreach ( array( 'create', 'submit', 'publish' ) as $hc_action ) {
	add_action(
		"admin_post_hc_review_$hc_action",
		static function () use ( $hc_action ): void {
			$id = absint( $_REQUEST['post'] ?? 0 );
			check_admin_referer( "hc_review_{$hc_action}_$id" );
			$force  = ! empty( $_GET['force'] );
			$result = match ( $hc_action ) {
				'create'  => hc_review_create( $id ),
				'submit'  => hc_review_submit( $id ),
				'publish' => hc_review_publish( $id, $force ),
			};
			if ( is_wp_error( $result ) ) {
				$message = esc_html( $result->get_error_message() );
				if ( 'hc_conflict' === $result->get_error_code() ) {
					$message .= ' Uporedite obje verzije. <a href="' . esc_url( add_query_arg( 'force', '1', hc_review_url( 'publish', $id ) ) ) . '">Ipak objavi pripremu</a> (trenutna verzija ostaje u revizijama).';
				}
				wp_die( wp_kses_post( $message ), 'Hotel Central', array( 'response' => 403, 'back_link' => true ) );
			}
			$target = 'create' === $hc_action
				? admin_url( 'edit.php?post_type=page&post_status=draft&hc_notice=create' )
				: admin_url( 'edit.php?post_type=page&hc_notice=' . $hc_action );
			wp_safe_redirect( $target );
			exit;
		}
	);
}

add_action(
	'admin_notices',
	static function (): void {
		$messages = array(
			'create'  => 'Priprema je napravljena. Uredite je (Edit with Elementor), pa izaberite „Pošalji na odobrenje“. Javna stranica se ne mijenja.',
			'submit'  => 'Poslano na odobrenje. Javna stranica se mijenja tek kad administrator objavi.',
			'publish' => 'Izmjene su objavljene. Prethodna verzija je u revizijama.',
		);
		$key = sanitize_key( $_GET['hc_notice'] ?? '' ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read only.
		if ( isset( $messages[ $key ] ) ) {
			echo '<div class="notice notice-success"><p>' . esc_html( $messages[ $key ] ) . '</p></div>';
		}
		$screen = get_current_screen();
		if ( $screen && in_array( $screen->id, array( 'dashboard', 'edit-page' ), true ) && current_user_can( 'publish_pages' ) ) {
			$waiting = count( get_posts( array( 'post_type' => 'page', 'post_status' => 'pending', 'meta_key' => '_hc_review_of', 'fields' => 'ids', 'numberposts' => -1, 'lang' => '' ) ) );
			if ( $waiting ) {
				echo '<div class="notice notice-warning"><p><a href="' . esc_url( admin_url( 'edit.php?post_type=page&post_status=pending' ) ) . '">Izmjene koje čekaju odobrenje: ' . (int) $waiting . '</a></p></div>';
			}
		}
	}
);
