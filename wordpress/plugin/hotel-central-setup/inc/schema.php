<?php
/**
 * schema.org data (JSON-LD) for the imported pages: the hotel, its Day Spa, Fitness Club and café, the rooms, and the
 * page's place in the site. Contacts, address, booking links, social profiles and opening hours come from
 * Appearance → Customize → Hotel Central, so staff keep them up to date in one place. Nothing is stated that the pages
 * themselves do not say: no ratings, prices or availability.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Hours are stated only after the hotel has confirmed them (Customize → Hotel Central). */
function hc_schema_hours_confirmed(): bool {
	return in_array( strtolower( hc_setting( 'confirm_hours' ) ), array( 'yes', 'da' ), true );
}

/** "Monday – Friday: 06:00 – 22:00" lines → OpeningHoursSpecification; a line it cannot read is left out. */
function hc_schema_hours( string $text ): array {
	$days = array( 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday' );
	$out  = array();
	foreach ( preg_split( '/\R/u', $text ) as $line ) {
		if ( ! preg_match( '/^\s*(every day|[a-z]+)(?:\s*[–—-]\s*([a-z]+))?\s*:\s*(\d{1,2}:\d{2})\s*[–—-]\s*(\d{1,2}:\d{2})\s*$/iu', $line, $m ) ) {
			continue;
		}
		if ( 0 === strcasecmp( $m[1], 'every day' ) ) {
			$set = $days;
		} else {
			$from = array_search( ucfirst( strtolower( $m[1] ) ), $days, true );
			$to   = '' === $m[2] ? $from : array_search( ucfirst( strtolower( $m[2] ) ), $days, true );
			if ( false === $from || false === $to || $to < $from ) {
				continue;
			}
			$set = array_slice( $days, $from, $to - $from + 1 );
		}
		$out[] = array( '@type' => 'OpeningHoursSpecification', 'dayOfWeek' => $set, 'opens' => str_pad( $m[3], 5, '0', STR_PAD_LEFT ), 'closes' => str_pad( $m[4], 5, '0', STR_PAD_LEFT ) );
	}
	return $out;
}

function hc_schema_confirmed_hours( string $key ): array {
	return hc_schema_hours_confirmed() ? hc_schema_hours( hc_setting( $key, 'en' ) ) : array();
}

/** "Ćumurija 8, 71000 Sarajevo" → PostalAddress. An address written differently is kept whole as the street. */
function hc_schema_address(): array {
	$line = hc_setting( 'address' );
	if ( '' === $line ) {
		return array();
	}
	$out = array( '@type' => 'PostalAddress', 'addressCountry' => 'BA' );
	if ( preg_match( '/^(.+?),\s*(\d{5})\s+([^,]+)$/u', $line, $m ) ) {
		return $out + array( 'streetAddress' => $m[1], 'postalCode' => $m[2], 'addressLocality' => $m[3] );
	}
	return $out + array( 'streetAddress' => $line );
}

/** The import key of a page ("home", "dayspa", "room-junior-suite"…); empty for any other page. */
function hc_page_key( int $id ): string {
	foreach ( (array) get_option( 'hc_page_map', array() ) as $key => $langs ) {
		if ( in_array( $id, array_map( 'intval', (array) $langs ), true ) ) {
			return (string) $key;
		}
	}
	return '';
}

function hc_schema_home( string $lang ): string {
	return function_exists( 'pll_home_url' ) ? pll_home_url( $lang ) : home_url( '/' );
}

/** The site-wide identifier of one of the businesses, the same on every page and in both languages. */
function hc_schema_id( string $name ): string {
	return home_url( "/#$name" );
}

/** The size the room page states ("15 m²"), so that it follows what staff write there. */
function hc_schema_room_size( int $id ): int {
	$data = json_decode( (string) get_post_meta( $id, '_elementor_data', true ), true );
	$text = (string) wp_json_encode( $data, JSON_UNESCAPED_UNICODE );
	return preg_match( '/(?<![\d,.])(\d{2,3})\s?m(?:²|&sup2;|<sup>2)/u', $text, $m ) ? (int) $m[1] : 0;
}

function hc_schema_url_list( string ...$urls ): array {
	return array_values( array_filter( $urls ) );
}

function hc_schema_reserve( string $url ): array {
	return $url ? array( '@type' => 'ReserveAction', 'target' => $url ) : array();
}

/** The nodes of one page. */
function hc_schema_graph( int $id ): array {
	$key  = hc_page_key( $id );
	$lang = function_exists( 'pll_get_post_language' ) ? ( pll_get_post_language( $id ) ?: 'en' ) : 'en';
	$url  = (string) wp_get_canonical_url( $id );
	$map  = (array) get_option( 'hc_page_map', array() );
	$og   = static fn( string $page ): string => (string) wp_get_attachment_url( (int) get_post_meta( (int) ( $map[ $page ]['en'] ?? 0 ), 'hc_og_image', true ) );
	$link = static function ( string $page ) use ( $map, $lang ): string {
		$target = (int) ( $map[ $page ][ $lang ] ?? 0 );
		return $target ? (string) get_permalink( $target ) : '';
	};
	$address = hc_schema_address();
	$geo     = preg_match( '/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/', hc_setting( 'geo' ), $g )
		? array( '@type' => 'GeoCoordinates', 'latitude' => (float) $g[1], 'longitude' => (float) $g[2] )
		: array();

	$amenities = array();
	foreach ( array( 'club' => array( 'Fitness centre', 'Indoor swimming pool', 'Sauna' ), 'dayspa' => array( 'Day spa' ), 'cafe' => array( 'Café' ), 'conference' => array( 'Conference room' ) ) as $page => $names ) {
		if ( isset( $map[ $page ] ) ) {
			foreach ( $names as $name ) {
				$amenities[] = array( '@type' => 'LocationFeatureSpecification', 'name' => $name, 'value' => true );
			}
		}
	}

	$hotel = array(
		'@type'           => 'Hotel',
		'@id'             => hc_schema_id( 'hotel' ),
		'name'            => 'Hotel Central Sarajevo',
		'url'             => hc_schema_home( 'en' ),
		'telephone'       => hc_setting( 'phone' ),
		'email'           => hc_setting( 'email' ),
		'address'         => $address,
		'geo'             => $geo,
		'image'           => $og( 'home' ),
		'logo'            => (string) get_site_icon_url( 512 ),
		'starRating'      => preg_match( '/^[1-5]$/', hc_setting( 'stars' ) ) ? array( '@type' => 'Rating', 'ratingValue' => hc_setting( 'stars' ) ) : array(),
		'sameAs'          => hc_schema_url_list( hc_setting( 'facebook' ), hc_setting( 'instagram_hotel' ) ),
		'amenityFeature'  => $amenities,
		'potentialAction' => hc_schema_reserve( hc_setting( 'booking_url' ) ),
	);
	if ( hc_schema_hours_confirmed() && preg_match_all( '/\b([01]?\d|2[0-3]):[0-5]\d\b/', hc_setting( 'hours_checkin', 'en' ), $times ) && 2 === count( $times[0] ) ) {
		$hotel['checkinTime']  = $times[0][0];
		$hotel['checkoutTime'] = $times[0][1];
	}

	$title = (string) ( get_post_meta( $id, 'hc_seo_title', true ) ?: get_the_title( $id ) );
	$image = (string) wp_get_attachment_url( (int) get_post_meta( $id, 'hc_og_image', true ) );
	$page  = array(
		'@type'              => 'WebPage',
		'@id'                => "$url#webpage",
		'url'                => $url,
		'name'               => $title,
		'description'        => (string) get_post_meta( $id, 'hc_description', true ),
		'inLanguage'         => $lang,
		'isPartOf'           => array( '@id' => hc_schema_id( 'website' ) ),
		'about'              => array( '@id' => hc_schema_id( 'hotel' ) ),
		'primaryImageOfPage' => $image,
	);
	$graph = array(
		$hotel,
		array( '@type' => 'WebSite', '@id' => hc_schema_id( 'website' ), 'url' => hc_schema_home( 'en' ), 'name' => 'Hotel Central Sarajevo', 'inLanguage' => array( 'en', 'bs' ), 'publisher' => array( '@id' => hc_schema_id( 'hotel' ) ) ),
	);

	if ( 'home' !== $key ) {
		$trail = array_merge( array( array( 'bs' === $lang ? 'Početna' : 'Home', hc_schema_home( $lang ) ) ), array_map( static fn( $a ) => array( get_the_title( $a ), get_permalink( $a ) ), array_reverse( get_post_ancestors( $id ) ) ), array( array( get_the_title( $id ), $url ) ) );
		$items = array();
		foreach ( $trail as $i => list( $name, $item ) ) {
			$items[] = array( '@type' => 'ListItem', 'position' => $i + 1, 'name' => html_entity_decode( wp_strip_all_tags( $name ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ), 'item' => $item );
		}
		$page['breadcrumb'] = array( '@id' => "$url#breadcrumb" );
		$graph[]            = array( '@type' => 'BreadcrumbList', '@id' => "$url#breadcrumb", 'itemListElement' => $items );
	}

	$venue  = array( 'address' => $address, 'geo' => $geo, 'parentOrganization' => array( '@id' => hc_schema_id( 'hotel' ) ) );
	$entity = array();
	if ( 'dayspa' === $key ) {
		$entity = array( '@type' => 'DaySpa', '@id' => hc_schema_id( 'dayspa' ), 'name' => 'Central Day Spa', 'url' => $link( 'dayspa' ), 'image' => $og( 'dayspa' ), 'telephone' => hc_setting( 'spa_phone' ), 'email' => hc_setting( 'spa_email' ), 'openingHoursSpecification' => hc_schema_confirmed_hours( 'hours_spa' ), 'sameAs' => hc_schema_url_list( hc_setting( 'instagram_spa' ) ), 'potentialAction' => hc_schema_reserve( hc_setting( 'spa_booking_url' ) ) ) + $venue;
	} elseif ( str_starts_with( $key, 'club' ) ) {
		$entity = array( '@type' => array( 'HealthClub', 'SportsActivityLocation' ), '@id' => hc_schema_id( 'fitness-club' ), 'name' => 'Central Fitness Club', 'url' => $link( 'club' ), 'image' => $og( 'club' ), 'telephone' => hc_setting( 'club_phone' ), 'openingHoursSpecification' => hc_schema_confirmed_hours( 'hours_club' ), 'sameAs' => hc_schema_url_list( hc_setting( 'instagram_club' ) ), 'potentialAction' => hc_schema_reserve( hc_setting( 'club_booking_url' ) ) ) + $venue;
	} elseif ( 'cafe' === $key ) {
		$entity = array( '@type' => 'CafeOrCoffeeShop', '@id' => hc_schema_id( 'cafe' ), 'name' => 'Central Café', 'url' => $link( 'cafe' ), 'image' => $og( 'cafe' ), 'telephone' => hc_setting( 'phone' ), 'openingHoursSpecification' => hc_schema_confirmed_hours( 'hours_cafe' ) ) + $venue;
	} elseif ( str_starts_with( $key, 'room-' ) ) {
		$size   = hc_schema_room_size( $id );
		$entity = array(
			'@type'            => 'HotelRoom',
			'@id'              => "$url#room",
			'name'             => html_entity_decode( wp_strip_all_tags( get_the_title( $id ) ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
			'url'              => $url,
			'description'      => (string) get_post_meta( $id, 'hc_description', true ),
			'image'            => $image,
			'floorSize'        => $size ? array( '@type' => 'QuantitativeValue', 'value' => $size, 'unitCode' => 'MTK' ) : array(),
			'containedInPlace' => array( '@id' => hc_schema_id( 'hotel' ) ),
		);
	}
	if ( $entity ) {
		$page['mainEntity'] = array( '@id' => $entity['@id'] );
		$graph[]            = $entity;
	}
	$graph[] = $page;

	// Empty values are left out rather than published empty.
	return array_map( static fn( array $node ): array => array_filter( $node, static fn( $v ) => array() !== $v && '' !== $v ), $graph );
}

add_action(
	'wp_head',
	static function (): void {
		if ( ! is_singular( 'page' ) || hc_has_seo_plugin() ) {
			return;
		}
		$id = get_queried_object_id();
		if ( '' === hc_page_key( $id ) ) {
			return;
		}
		// JSON_HEX_TAG keeps any "</script>" typed into a field inside the data.
		echo '<script type="application/ld+json">' . wp_json_encode( array( '@context' => 'https://schema.org', '@graph' => hc_schema_graph( $id ) ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- JSON with tags and ampersands escaped.
	},
	2
);
