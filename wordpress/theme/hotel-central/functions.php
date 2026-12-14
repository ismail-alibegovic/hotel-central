<?php
/**
 * Hotel Central — child theme of Hello Elementor.
 *
 * The pages are the Next.js site (hotel-central-pi.vercel.app) rebuilt as Elementor (free) content with the same markup
 * and classes, so the site's own stylesheet (assets/css/next.css, built from the Next.js project) draws them exactly.
 * Elementor's styles are loaded into a lower CSS layer, so they never change the design. The interactive parts (menu,
 * booking bar, room carousel, event form, spa price list, language switch) are the same React components, started by
 * assets/js/islands.js.
 *
 * Three brands, chosen by the page's "hc_brand" field (child pages inherit it):
 *   hotel → Hotel Central, spa → Central Day Spa, club → Central Fitness Club.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'HC_THEME_VERSION', '2.3.1' );

add_action(
	'after_setup_theme',
	function () {
		// The hotel's side-panel menu reads its entries from here (Appearance → Menus), one menu per language.
		register_nav_menus(
			array(
				'hotel_menu' => 'Hotel Central — side-panel menu',
				'spa_menu'   => 'Central Day Spa — menu (reference)',
				'club_menu'  => 'Central Fitness Club — menu (reference)',
				'legal_menu' => 'Footer — small links (reference)',
			)
		);
		add_theme_support( 'title-tag' );
	}
);

/** Brand and language of the footer template being opened by itself (in Elementor's editor or its preview). */
function hc_footer_template(): ?array {
	if ( ! is_singular( 'elementor_library' ) ) {
		return null;
	}
	$id = get_queried_object_id();
	foreach ( (array) get_option( 'hc_footer_templates', array() ) as $brand => $languages ) {
		$lang = array_search( $id, array_map( 'intval', (array) $languages ), true );
		if ( false !== $lang ) {
			return array( (string) $brand, (string) $lang );
		}
	}
	return null;
}

/** The page's brand: its own field, or its parent's, or "hotel". */
function hc_brand(): string {
	$footer = hc_footer_template();
	if ( $footer ) {
		return $footer[0];
	}
	if ( ! is_singular() ) {
		return 'hotel';
	}
	$id = get_queried_object_id();
	while ( $id ) {
		$b = get_post_meta( $id, 'hc_brand', true );
		if ( in_array( $b, array( 'hotel', 'spa', 'club' ), true ) ) {
			return $b;
		}
		$id = wp_get_post_parent_id( $id );
	}
	return 'hotel';
}

function hc_current_lang(): string {
	$footer = did_action( 'wp' ) ? hc_footer_template() : null;
	if ( $footer ) {
		return $footer[1];
	}
	$l = function_exists( 'pll_current_language' ) ? pll_current_language() : '';
	return in_array( $l, array( 'en', 'bs' ), true ) ? $l : 'en';
}

/** Theme-safe access to the plugin's settings (the theme still renders if the plugin is off). */
function hc_opt( string $key ): string {
	return function_exists( 'hc_setting' ) ? hc_setting( $key ) : '';
}

function hc_tr( string $en, string $bs ): string {
	return 'bs' === hc_current_lang() ? $bs : $en;
}

/** Address of a page by its import key ("dayspa", "club-membership"…) in the current language. */
function hc_page_url( string $key, string $fallback = '/' ): string {
	$map  = get_option( 'hc_page_map', array() );
	$lang = hc_current_lang();
	$id   = $map[ $key ][ $lang ] ?? ( $map[ $key ]['en'] ?? 0 );
	return $id ? get_permalink( $id ) : home_url( $fallback );
}

function hc_home_url(): string {
	return function_exists( 'pll_home_url' ) ? pll_home_url() : home_url( '/' );
}

/** The header, skip link and wrapper of each brand and language, saved by the import (from the Next.js layouts). */
function hc_chrome(): array {
	$all   = get_option( 'hc_chrome', array() );
	$brand = hc_brand();
	$lang  = hc_current_lang();
	return $all[ $brand ][ $lang ] ?? ( $all[ $brand ]['en'] ?? array() );
}

/** The Next.js path of the page being shown ("/en/rooms"), which the menu and language switch use to mark where you are. */
function hc_next_path(): string {
	if ( is_singular() ) {
		$p = get_post_meta( get_queried_object_id(), 'hc_next_path', true );
		if ( $p ) {
			return $p;
		}
	}
	return '/' . hc_current_lang();
}

/** Next.js paths → this site's addresses, for the menu and other links inside the interactive parts. */
function hc_routes(): array {
	$cached = get_transient( 'hc_routes' );
	if ( is_array( $cached ) && $cached ) {
		return $cached;
	}
	$routes = get_option( 'hc_routes', array() );
	$map    = get_option( 'hc_page_map', array() );
	$out    = array();
	$link   = fn( $id, $lang ) => function_exists( 'hc_page_link' ) ? hc_page_link( (int) $id, (string) $lang ) : get_permalink( $id );
	foreach ( $routes as $key => $route ) {
		foreach ( (array) ( $map[ $key ] ?? array() ) as $lang => $id ) {
			$out[ '/' . $lang . ( '/' === $route ? '' : $route ) ] = $link( $id, $lang );
		}
	}
	// Short addresses the Next.js site redirects (/en/spa → the club, /en/restaurant → the café…).
	$aliases = array( '/spa' => 'club', '/club-spa' => 'club', '/day-spa' => 'dayspa', '/restaurant' => 'cafe', '/cafe' => 'cafe' );
	foreach ( $aliases as $path => $key ) {
		foreach ( (array) ( $map[ $key ] ?? array() ) as $lang => $id ) {
			$out[ '/' . $lang . $path ] = $link( $id, $lang );
		}
	}
	set_transient( 'hc_routes', $out, DAY_IN_SECONDS );
	return $out;
}
add_action( 'save_post_page', fn() => delete_transient( 'hc_routes' ) );

/** Photo paths of the Next.js project ("images/home/x.jpg") → media library addresses. */
function hc_media_urls(): array {
	$out = array();
	foreach ( (array) get_option( 'hc_media_map', array() ) as $path => $id ) {
		$url = wp_get_attachment_url( $id );
		if ( $url ) {
			$out[ $path ] = $url;
		}
	}
	return $out + ( function_exists( 'hc_header_media' ) ? hc_header_media() : array() );
}

/** This page in each language (Polylang), for the language switch; null where it has no translation. */
function hc_alternates(): ?array {
	if ( ! function_exists( 'pll_the_languages' ) ) {
		return null;
	}
	$out = array();
	foreach ( (array) pll_the_languages( array( 'raw' => 1, 'hide_if_no_translation' => 0 ) ) as $l ) {
		$out[ $l['slug'] ] = empty( $l['no_translation'] ) ? $l['url'] : null;
	}
	return $out ?: null;
}

require_once __DIR__ . '/inc/style-controls.php';

// The font variables of the Next.js site sit on <html>, exactly as there.
add_filter(
	'language_attributes',
	function ( $attrs ) {
		$class = trim( (string) get_option( 'hc_html_class', '' ) );
		return $class ? $attrs . ' class="' . esc_attr( $class ) . '"' : $attrs;
	}
);

add_filter(
	'body_class',
	function ( $classes ) {
		$classes[] = 'hc-site';
		$classes[] = 'brand-' . hc_brand();
		return $classes;
	}
);

/**
 * True while the page is drawn inside Elementor's editor (only for people who may edit it).
 * The browser cannot tell this early enough: Elementor adds the "elementor-editor-active" class after the page's
 * scripts have run, so the reveal animations have to be left out here, on the server.
 */
function hc_in_editor(): bool {
	return class_exists( '\Elementor\Plugin' ) && \Elementor\Plugin::$instance->preview->is_preview_mode();
}

// Layer order first, before any stylesheet: Elementor's CSS sits below the site's Tailwind layers.
add_action(
	'wp_head',
	function () {
		echo "<style id=\"hc-layers\">@layer elementor, hc-reset, theme, base, components, utilities;</style>\n";
		// Reveal animations start hidden only when JavaScript runs (reveal.js shows them).
		if ( ! hc_in_editor() ) {
			echo "<script>document.documentElement.classList.add('hc-anim')</script>\n";
		}
	},
	0
);

add_action(
	'wp_enqueue_scripts',
	function () {
		$dir = get_stylesheet_directory_uri() . '/assets';
		// WordPress' block styles and Hello Elementor's own styles would compete with the site's design.
		foreach ( array( 'wp-block-library', 'wp-block-library-theme', 'classic-theme-styles', 'global-styles', 'core-block-supports', 'hello-elementor', 'hello-elementor-theme-style', 'hello-elementor-header-footer' ) as $h ) {
			wp_dequeue_style( $h );
		}
		wp_enqueue_style( 'hc-next', $dir . '/css/next.css', array(), HC_THEME_VERSION );
		wp_enqueue_style( 'hc-generated', $dir . '/css/generated.css', array( 'hc-next' ), HC_THEME_VERSION );
		wp_enqueue_style( 'hc', $dir . '/css/hc.css', array( 'hc-generated' ), HC_THEME_VERSION );
		if ( ! hc_in_editor() ) {
			wp_enqueue_script( 'hc-reveal', $dir . '/js/reveal.js', array(), HC_THEME_VERSION, array( 'in_footer' => true ) );
		}
		wp_enqueue_script( 'hc-islands', $dir . '/js/islands.js', array(), HC_THEME_VERSION, array( 'in_footer' => true ) );
		// Only when the booking address was changed in WordPress; otherwise the interactive parts keep their own.
		$imported = (array) get_option( 'hc_settings_imported', array() );
		$booking  = hc_opt( 'booking_url' );
		$changed  = $booking && ( $imported['booking_url'] ?? '' ) !== $booking ? array( 'booking' => $booking ) : array();
		wp_add_inline_script(
			'hc-islands',
			'window.HC=' . wp_json_encode(
				$changed + array(
					'lang'     => hc_current_lang(),
					'nextPath' => hc_next_path(),
					'routes'   => hc_routes(),
					'media'    => hc_media_urls(),
					'variants' => function_exists( 'hc_variant_map' ) ? hc_variant_map() : array(),
					'brandUrl' => $dir . '/brand/',
					'restUrl'  => esc_url_raw( rest_url() ),
					'preview'  => hc_in_editor(),
					'alt'      => hc_alternates(),
				),
				JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
			) . ';',
			'before'
		);
	},
	100
);

// Elementor's stylesheets go into the "elementor" layer (an @import with layer() is the only way to layer a file).
add_filter(
	'style_loader_tag',
	function ( $tag, $handle, $href ) {
		if ( is_admin() || ! $href || ! preg_match( '/^(elementor|e-|widget-|swiper|font-awesome|eicons)/', $handle ) ) {
			return $tag;
		}
		return sprintf( "<style id=\"%s-css\">@import url(\"%s\") layer(elementor);</style>\n", esc_attr( $handle ), esc_url( $href ) );
	},
	10,
	3
);

// Curly quotes would change the text the Next.js site shows.
add_filter( 'run_wptexturize', '__return_false' );

// Hello Elementor's own header, footer and page title are replaced by ours.
add_filter( 'hello_elementor_page_title', '__return_false' );
add_filter( 'hello_elementor_header_footer', '__return_true' );

/** How the Next.js site offers each photo (its `sizes`, or a fixed width), written by the build. */
function hc_image_sizes( string $key ): ?array {
	static $all = null;
	if ( null === $all ) {
		$file = get_stylesheet_directory() . '/assets/image-sizes.json';
		$all  = is_readable( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array();
	}
	return $all[ $key ] ?? null;
}

/** ` srcset="…" sizes="…"` for a photo, as next/image writes them; empty when the plugin has no copies of it. */
function hc_srcset_attrs( string $url, string $key ): string {
	$entry = hc_image_sizes( $key );
	if ( ! $entry || ! function_exists( 'hc_srcset' ) ) {
		return '';
	}
	$set = hc_srcset( $url, (string) $entry['sizes'], (int) $entry['width'] );
	if ( ! $set ) {
		return '';
	}
	// sizes goes first: the browser must know it before it reads the candidates.
	return ( $entry['sizes'] ? ' sizes="' . esc_attr( $entry['sizes'] ) . '"' : '' ) . ' srcset="' . esc_attr( $set ) . '"';
}

/**
 * A heading drawn line by line is one block <span> per line with nothing between them, so search engines and screen
 * readers read "HotelCentral". A space between the blocks changes nothing on screen.
 */
function hc_space_lines( string $html ): string {
	return str_replace( '</span></span><span class="block', '</span></span> <span class="block', $html );
}
add_filter( 'elementor/widget/render_content', 'hc_space_lines', 9 );

/**
 * Image widgets: the classes set on the widget (Advanced → CSS Classes) go onto the photo itself, as on Next.js,
 * where the classes sit on the <img>. Elementor's size attributes and srcset make way for the site's own.
 */
add_filter(
	'elementor/widget/render_content',
	function ( $content, $widget ) {
		if ( 'image' !== $widget->get_name() ) {
			// Photos inside text and HTML widgets carry their key in data-hc-sizes.
			return preg_replace_callback(
				'/<img\b([^>]*?)\sdata-hc-sizes="([0-9a-f]{8})"([^>]*)>/',
				static function ( $m ) {
					$attrs = $m[1] . $m[3];
					$set   = preg_match( '/\ssrc="([^"]+)"/', $attrs, $src ) ? hc_srcset_attrs( $src[1], $m[2] ) : '';
					return '<img' . $set . $attrs . '>';
				},
				$content
			);
		}
		$classes = (string) $widget->get_settings( '_css_classes' );
		if ( ! str_contains( $classes, 'hc-img' ) ) {
			return $content;
		}
		$key   = preg_match( '/\bhcz-([0-9a-f]{8})\b/', $classes, $k ) ? $k[1] : '';
		$extra = esc_attr( trim( preg_replace( '/\bhc-img\b|\bhcz-[0-9a-f]{8}\b/', '', $classes ) ) );
		return preg_replace_callback(
			'/<img\b([^>]*)>/',
			function ( $m ) use ( $extra, $key ) {
				$attrs = preg_replace( '/\s(srcset|sizes|width|height)="[^"]*"/', '', $m[1] );
				if ( preg_match( '/\sclass="[^"]*"/', $attrs ) ) {
					$attrs = preg_replace( '/\sclass="([^"]*)"/', ' class="$1 ' . $extra . '"', $attrs, 1 );
				} else {
					$attrs .= ' class="' . $extra . '"';
				}
				$set = $key && preg_match( '/\ssrc="([^"]+)"/', $attrs, $src ) ? hc_srcset_attrs( $src[1], $key ) : '';
				return '<img' . $set . $attrs . '>';
			},
			$content,
			1
		);
	},
	10,
	2
);

/**
 * The hotel menu's entries as the Next.js header expects them ({href: "/about", label}), from Appearance → Menus.
 * A page from the import keeps its Next.js path (so the menu marks the current page); any other link keeps its address.
 */
function hc_menu_items( string $location, bool $with_locale = false ): array {
	$locations = get_nav_menu_locations();
	if ( empty( $locations[ $location ] ) ) {
		return array();
	}
	$items = wp_get_nav_menu_items( $locations[ $location ] );
	if ( ! $items ) {
		return array();
	}
	$lang = hc_current_lang();
	$out  = array();
	$top  = array();
	foreach ( $items as $item ) {
		$href = '';
		if ( 'post_type' === $item->type ) {
			$next = get_post_meta( (int) $item->object_id, 'hc_next_path', true );
			if ( $next ) {
				$href = $with_locale ? $next : preg_replace( '#^/' . $lang . '(?=/|$)#', '', $next );
				$href = '' === $href ? '/' : $href;
			} else {
				$path = wp_parse_url( get_permalink( (int) $item->object_id ), PHP_URL_PATH ) ?: '/';
				$href = untrailingslashit( preg_replace( '#^/' . $lang . '(?=/|$)#', '', $path ) ) ?: '/';
			}
		} else {
			$href = $item->url;
		}
		$entry = array(
			'href'  => $href,
			'label' => html_entity_decode( wp_strip_all_tags( $item->title ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
			'page'  => 'post_type' === $item->type,
		);
		// An indented entry (Appearance → Menus) is listed under the entry above it; the menu has two levels.
		$parent = (int) $item->menu_item_parent;
		if ( $parent && isset( $top[ $parent ] ) ) {
			$out[ $top[ $parent ] ]['children'][] = $entry;
			$top[ (int) $item->ID ]               = $top[ $parent ];
		} else {
			$top[ (int) $item->ID ] = count( $out );
			$out[]                  = $entry + array( 'children' => array() );
		}
	}
	return $out;
}

/** The header: the same React component as on Next.js, with its server HTML shown until it starts. */
function hc_render_header( array $chrome ): string {
	if ( empty( $chrome['header'] ) ) {
		return '';
	}
	$props = $chrome['header']['props'];
	$name = $chrome['header']['name'];
	$setting = static fn( $key ) => function_exists( 'hc_setting' ) ? hc_setting( $key ) : '';
	switch ( $name ) {
		case 'Header':
			$items = hc_menu_items( 'hotel_menu' );
			if ( $items ) {
				$props['dict']['nav']['items'] = $items;
			}
			foreach ( array( 'book' => 'hotel_book_label', 'rooms' => 'hotel_rooms_label' ) as $key => $option ) {
				$props['dict']['nav'][ $key ] = $setting( $option ) ?: $props['dict']['nav'][ $key ];
			}
			$props['bookingUrl'] = $setting( 'booking_url' ) ?: null;
			if ( $setting( 'phone' ) && isset( $props['contact'] ) ) {
				$props['contact']['phone'] = array( 'display' => $setting( 'phone' ), 'href' => hc_tel( $setting( 'phone' ) ) );
				$props['contact']['email'] = $setting( 'email' ) ?: $props['contact']['email'];
			}
			if ( null === $props['bookingUrl'] ) {
				unset( $props['bookingUrl'] );
			}
			break;
		case 'DaySpaHeader':
			$items = hc_menu_items( 'spa_menu', true );
			if ( $items ) {
				$props['navigationLinks'] = $items;
			}
			$props['bookingUrl'] = $setting( 'spa_booking_url' ) ?: $props['bookingUrl'];
			$props['c']['book'] = $setting( 'spa_book_label' ) ?: $props['c']['book'];
			if ( $setting( 'spa_phone' ) ) {
				$props['phone'] = array( 'display' => $setting( 'spa_phone' ), 'href' => hc_tel( $setting( 'spa_phone' ) ) );
			}
			if ( $setting( 'instagram_spa' ) ) {
				$props['instagramUrl'] = $setting( 'instagram_spa' );
			}
			break;
		case 'ClubHeader':
			$items = hc_menu_items( 'club_menu', true );
			if ( $items ) {
				$props['navigationLinks'] = $items;
			}
			$props['c']['join'] = $setting( 'club_join_label' ) ?: $props['c']['join'];
			if ( $setting( 'club_join_url' ) ) {
				$props['joinUrl'] = $setting( 'club_join_url' );
			}
			if ( $setting( 'instagram_club' ) ) {
				$props['instagramUrl'] = $setting( 'instagram_club' );
			}
			break;
	}
	$html = (string) ( $chrome['skip'] ?? '' ) . (string) ( $chrome['header_html'] ?? '' );
	if ( function_exists( 'hc_header_apply' ) ) {
		hc_header_apply( hc_brand(), hc_current_lang(), $props, $html );
	}
	$props = wp_json_encode( $props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
	return sprintf(
		'<div class="hc-island" data-island="%s"><script type="application/json">%s</script>%s</div>',
		esc_attr( $chrome['header']['name'] ),
		$props,
		hc_fix_urls( $html )
	);
}

/** The footer: an Elementor template per brand and language (Templates → Saved Templates), editable like any page. */
function hc_render_footer(): string {
	$ids = get_option( 'hc_footer_templates', array() );
	$id  = $ids[ hc_brand() ][ hc_current_lang() ] ?? ( $ids[ hc_brand() ]['en'] ?? 0 );
	if ( ! $id || ! class_exists( '\Elementor\Plugin' ) ) {
		return '';
	}
	return \Elementor\Plugin::$instance->frontend->get_builder_content_for_display( $id, false );
}

/** hc-media:// and hc-page:// placeholders in saved HTML (the header) → this site's addresses. */
function hc_fix_urls( string $html ): string {
	if ( ! function_exists( 'hc_resolve_string' ) ) {
		return $html;
	}
	return hc_resolve_string( $html, hc_current_lang(), (array) get_option( 'hc_page_map', array() ), (array) get_option( 'hc_media_map', array() ) );
}
