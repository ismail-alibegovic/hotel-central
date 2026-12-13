<?php
/**
 * Convert the interactive components in the bundled import into Elementor fields.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function hc_island_text_fields( string $name ): array {
	return match ( $name ) {
		'BookingBar'   => array(
			'dates' => 'Dates', 'checkIn' => 'Check-in', 'checkOut' => 'Check-out',
			'guests' => 'Guests', 'adults' => 'Adults', 'children' => 'Children', 'go' => 'Booking button',
			'selectDates' => 'Date selection hint', 'night' => 'Night', 'nightsPlural' => 'Nights',
			'clear' => 'Clear', 'done' => 'Done', 'prevMonth' => 'Previous month',
			'nextMonth' => 'Next month', 'opensNew' => 'Accessible new-tab notice',
		),
		'RoomCarousel' => array(
			'metaLeft' => 'Hotel label', 'metaCenter' => 'Section label', 'metaRight' => 'Counter label',
			'body' => 'Introduction', 'next' => 'Next room', 'previous' => 'Previous room',
			'checkAvailability' => 'Booking button', 'viewRoom' => 'Room details button', 'rooms' => 'Accessible carousel label',
		),
		'PriceList'    => array( 'duration' => 'Duration label', 'price' => 'Price label' ),
		'EventEnquiry' => array(
			'label' => 'Section label', 'title' => 'Headline (one line per row)', 'intro' => 'Introduction',
			'subject' => 'Email subject', 'details' => 'Event details heading', 'contactTitle' => 'Contact details heading',
			'type' => 'Event type', 'types' => 'Event types (one per line)', 'date' => 'Preferred date',
			'guests' => 'Number of guests', 'setup' => 'Room setup', 'setups' => 'Room setups (one per line)',
			'services' => 'Services', 'servicesList' => 'Services (one per line)', 'notes' => 'Notes',
			'consent' => 'Consent notice', 'privacy' => 'Privacy policy link', 'name' => 'Name',
			'email' => 'Email', 'phone' => 'Phone', 'submit' => 'Submit button', 'sending' => 'Sending notice', 'success' => 'Success notice',
		),
		default        => array(),
	};
}

function hc_island_prices(): array {
	return array(
		'massage' => 'Massage', 'face' => 'Facials', 'iyashi' => 'Iyashi Dome',
		'balneo' => 'Balneo bath', 'body' => 'Body treatments', 'hands' => 'Hands, feet, brows & lashes',
	);
}

function hc_island_media( string $path ): array {
	return array( 'url' => str_starts_with( $path, '/images/' ) ? 'hc-media://' . ltrim( $path, '/' ) : $path, 'id' => '' );
}

function hc_import_island_elements( array $elements, string $lang ): array {
	foreach ( $elements as &$element ) {
		if ( ! empty( $element['elements'] ) ) {
			$element['elements'] = hc_import_island_elements( $element['elements'], $lang );
		}
		$html = $element['settings']['html'] ?? '';
		if ( 'html' !== ( $element['widgetType'] ?? '' ) || ! preg_match( '~^<div class="hc-island" data-island="([A-Za-z]+)"><script type="application/json">(.*?)</script>(.*)</div>$~s', $html, $match ) ) {
			continue;
		}
		list( , $name, $json, $fallback ) = $match;
		$fields = hc_island_text_fields( $name );
		$props = json_decode( $json, true );
		if ( ! $fields || ! is_array( $props ) ) {
			continue;
		}
		$settings = array(
			'_css_classes' => 'hc-c',
			'hc_locale'    => $lang,
			'hc_base'      => wp_json_encode( $props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE ),
			'hc_fallback'  => $fallback,
		);
		$values = array();
		switch ( $name ) {
			case 'BookingBar':
				$values = $props['dict']['booking'];
				break;
			case 'RoomCarousel':
				$values = $props['dict']['home']['rooms'] + $props['dict']['common'] + $props['dict']['nav'];
				foreach ( $props['rooms'] as $room ) {
					$image = $room['images'][0];
					$slug = $room['slug'];
					$settings['hc_room_slides'][] = array(
						'_id'         => substr( md5( $slug ), 0, 7 ),
						'room_slug'   => $slug,
						'name'        => $room['name'][ $lang ],
						'title'       => implode( "\n", $room['titleLines'][ $lang ] ),
						'size'        => $room['sizeLabel'][ $lang ],
						'highlights'  => implode( "\n", $room['highlights'][ $lang ] ),
						'image'       => hc_island_media( $image['src'] ),
						'image_alt'   => $image['alt'][ $lang ],
						'image_x'     => $image['position'] ?? '50% 50%',
						'details_url' => array( 'url' => 'hc-page://room-' . $slug ),
					);
				}
				break;
			case 'PriceList':
				$values = $props['labels'];
				foreach ( $props['categories'] as $category ) {
					$prefix = 'hc_' . $category['id'] . '_';
					$settings[ $prefix . 'name' ] = $category['name'];
					$settings[ $prefix . 'summary' ] = $category['summary'];
					$settings[ $prefix . 'image' ] = hc_island_media( $category['image'] );
					$settings[ $prefix . 'items' ] = array();
					foreach ( $category['items'] as $i => $item ) {
						$settings[ $prefix . 'items' ][] = $item + array( '_id' => substr( md5( $category['id'] . $i ), 0, 7 ) );
					}
				}
				break;
			case 'EventEnquiry':
				$values = ( $props['eventCopy'] ?? array() ) + $props['dict']['contact'];
				$values['submit'] = implode( ' ', $props['eventCopy']['title'] ?? array() );
				break;
		}
		foreach ( array_intersect_key( $values, $fields ) as $key => $value ) {
			if ( 'EventEnquiry' === $name && 'submit' === $key && '' === $value ) {
				continue;
			}
			$settings[ 'hc_' . $key ] = is_array( $value ) ? implode( "\n", $value ) : $value;
		}
		$element['widgetType'] = 'hc_' . strtolower( $name );
		$element['settings'] = $settings;
	}
	unset( $element );
	return $elements;
}

add_action(
	'elementor/widgets/register',
	static function ( $manager ): void {
		require_once __DIR__ . '/island-widget.php';
		require_once __DIR__ . '/cafe-hours-widget.php';
		require_once __DIR__ . '/cafe-menu-widget.php';
		wp_register_style( 'hc-cafe-menu', plugins_url( 'assets/cafe-menu.css', HC_SETUP_DIR . '/hotel-central-setup.php' ), array(), '2.2.0' );
		foreach ( array( HC_Booking_Widget::class, HC_Carousel_Widget::class, HC_Prices_Widget::class, HC_Event_Widget::class ) as $widget ) {
			$manager->register( new $widget() );
		}
		$manager->register( new HC_Cafe_Hours_Widget() );
		$manager->register( new HC_Cafe_Menu_Widget() );
	}
);
