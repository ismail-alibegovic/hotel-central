<?php

use Elementor\Controls_Manager as Controls;
use Elementor\Repeater;
use Elementor\Widget_Base;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

abstract class HC_Island_Widget extends Widget_Base {
	protected const COMPONENT = '';
	protected const TITLE = '';

	public function get_name(): string {
		return 'hc_' . strtolower( static::COMPONENT );
	}

	public function get_title(): string {
		return static::TITLE;
	}

	public function get_icon(): string {
		return 'eicon-posts-carousel';
	}

	public function get_script_depends(): array {
		return array( 'hc-islands' );
	}

	protected function is_dynamic_content(): bool {
		return true;
	}

	protected function register_controls(): void {
		$this->start_controls_section( 'hc_content', array( 'label' => 'Content and labels' ) );
		foreach ( array( 'hc_locale', 'hc_base', 'hc_fallback' ) as $key ) {
			$this->add_control( $key, array( 'type' => Controls::HIDDEN ) );
		}
		foreach ( hc_island_text_fields( static::COMPONENT ) as $key => $label ) {
			$is_long = in_array( $key, array( 'body', 'intro', 'consent', 'title', 'types', 'setups', 'servicesList' ), true );
			$this->add_control( 'hc_' . $key, array( 'label' => $label, 'type' => $is_long ? Controls::TEXTAREA : Controls::TEXT, 'default' => null ) );
		}
		if ( 'BookingBar' === static::COMPONENT ) {
			$this->add_control( 'hc_booking_url', array( 'label' => 'Booking engine URL (optional override)', 'type' => Controls::URL, 'options' => array( 'url' ) ) );
		}
		$this->end_controls_section();
		$this->style_controls();

		if ( 'RoomCarousel' === static::COMPONENT ) {
			$this->room_controls();
		}
		if ( 'PriceList' === static::COMPONENT ) {
			$this->price_controls();
		}
	}

	/** Colour and font of the whole part; spacing and background are in Elementor's own Advanced tab. */
	private function style_controls(): void {
		$this->start_controls_section( 'hc_style', array( 'label' => 'Boje i font', 'tab' => Controls::TAB_STYLE ) );
		$this->add_control( 'hc_color', array( 'label' => 'Boja teksta', 'type' => Controls::COLOR, 'selectors' => array( '{{WRAPPER}} .hc-island > *' => 'color: {{VALUE}};' ) ) );
		$this->add_group_control( \Elementor\Group_Control_Typography::get_type(), array( 'name' => 'hc_typography', 'selector' => '{{WRAPPER}} .hc-island > *' ) );
		$this->end_controls_section();
	}

	private function room_controls(): void {
		$this->start_controls_section( 'hc_slides', array( 'label' => 'Room slides' ) );
		$row = new Repeater();
		$row->add_control( 'room_slug', array( 'type' => Controls::HIDDEN ) );
		foreach ( array(
			'name' => 'Room name', 'title' => 'Headline (one line per row)', 'size' => 'Size',
			'highlights' => 'Features (one per line)', 'image_alt' => 'Photo description',
			'image_x' => 'Photo focus (horizontal and vertical percentages)',
		) as $name => $label ) {
			$row->add_control(
				$name,
				array( 'label' => $label, 'type' => in_array( $name, array( 'title', 'highlights' ), true ) ? Controls::TEXTAREA : Controls::TEXT )
			);
		}
		$row->add_control( 'image', array( 'label' => 'Photo', 'type' => Controls::MEDIA ) );
		$row->add_control( 'details_url', array( 'label' => 'Room details link', 'type' => Controls::URL, 'options' => array( 'url' ) ) );
		$row->add_control( 'booking_url', array( 'label' => 'Custom booking link (optional)', 'type' => Controls::URL, 'options' => array( 'url' ) ) );
		$this->add_control(
			'hc_room_slides',
			array( 'label' => 'Room slides', 'type' => Controls::REPEATER, 'fields' => $row->get_controls(), 'title_field' => '{{{ name }}}' )
		);
		$this->end_controls_section();
	}

	private function price_controls(): void {
		$row = new Repeater();
		foreach ( array( 'name' => 'Treatment', 'duration' => 'Duration', 'price' => 'Price in KM', 'note' => 'Note' ) as $key => $label ) {
			$row->add_control( $key, array( 'label' => $label, 'type' => Controls::TEXT ) );
		}
		foreach ( hc_island_prices() as $key => $label ) {
			$prefix = 'hc_' . $key . '_';
			$this->start_controls_section( $prefix . 'section', array( 'label' => $label ) );
			$this->add_control( $prefix . 'hide', array( 'label' => 'Hide this category', 'type' => Controls::SWITCHER, 'default' => '' ) );
			$this->add_control( $prefix . 'name', array( 'label' => 'Category name', 'type' => Controls::TEXT ) );
			$this->add_control( $prefix . 'summary', array( 'label' => 'Summary', 'type' => Controls::TEXTAREA ) );
			$this->add_control( $prefix . 'image', array( 'label' => 'Category photo', 'type' => Controls::MEDIA ) );
			$this->add_control(
				$prefix . 'items',
				array( 'label' => 'Treatments', 'type' => Controls::REPEATER, 'fields' => $row->get_controls(), 'title_field' => '{{{ name }}}' )
			);
			$this->end_controls_section();
		}
		$extra = new Repeater();
		$extra->add_control( 'name', array( 'label' => 'Category name', 'type' => Controls::TEXT ) );
		$extra->add_control( 'summary', array( 'label' => 'Summary', 'type' => Controls::TEXTAREA ) );
		$extra->add_control( 'image', array( 'label' => 'Category photo', 'type' => Controls::MEDIA ) );
		$extra->add_control( 'treatments', array( 'label' => 'Treatments, one per line: name | duration | price | note', 'type' => Controls::TEXTAREA, 'rows' => 8 ) );
		$this->start_controls_section( 'hc_more_section', array( 'label' => 'New categories' ) );
		$this->add_control( 'hc_more', array( 'label' => 'Categories', 'type' => Controls::REPEATER, 'fields' => $extra->get_controls(), 'title_field' => '{{{ name }}}' ) );
		$this->end_controls_section();
	}

	/** Categories added by the administrator, after the ones from the design. */
	private function more_prices( array $rows ): array {
		$result = array();
		foreach ( $rows as $row ) {
			$items = array();
			foreach ( $this->lines( (string) ( $row['treatments'] ?? '' ) ) as $line ) {
				$parts = array_map( 'sanitize_text_field', array_pad( explode( '|', $line, 4 ), 4, '' ) );
				$item  = array_filter( array_combine( array( 'name', 'duration', 'price', 'note' ), array_map( 'trim', $parts ) ), 'strlen' );
				if ( isset( $item['name'], $item['price'] ) ) {
					$items[] = $item;
				}
			}
			$name = sanitize_text_field( $row['name'] ?? '' );
			if ( '' === $name || ! $items ) {
				continue;
			}
			$result[] = array(
				'id'      => 'more-' . sanitize_key( $row['_id'] ?? '' ),
				'name'    => $name,
				'summary' => sanitize_textarea_field( $row['summary'] ?? '' ),
				'image'   => $this->media_url( (array) ( $row['image'] ?? array() ) ),
				'items'   => $items,
			);
		}
		return $result;
	}

	/** The words and prices of a price list, without its photos. */
	private function price_text( array $props ): array {
		$out = array( $props['labels'] ?? array() );
		foreach ( $props['categories'] as $category ) {
			$out[] = array( $category['name'], $category['summary'] ?? '', $category['items'] );
		}
		return $out;
	}

	/** A plain list of the current prices, shown until the interactive one takes its place. */
	private function price_fallback( array $categories ): string {
		$out = '<div class="hc-prices">';
		foreach ( $categories as $category ) {
			$out .= '<section><h3>' . esc_html( $category['name'] ) . '</h3><p>' . esc_html( $category['summary'] ?? '' ) . '</p><ul>';
			foreach ( $category['items'] as $item ) {
				$out .= '<li><span>' . esc_html( implode( ' · ', array_filter( array( $item['name'], $item['duration'] ?? '', $item['note'] ?? '' ), 'strlen' ) ) ) . '</span> <span>' . esc_html( $item['price'] ) . ' KM</span></li>';
			}
			$out .= '</ul></section>';
		}
		return $out . '</div>';
	}

	private function text_fields(): array {
		$raw = $this->get_data( 'settings' );
		$values = array();
		foreach ( hc_island_text_fields( static::COMPONENT ) as $key => $label ) {
			$value = $raw[ 'hc_' . $key ] ?? null;
			if ( is_string( $value ) ) {
				$values[ $key ] = sanitize_textarea_field( $value );
			}
		}
		return $values;
	}

	private function lines( string $text ): array {
		return array_values( array_filter( array_map( 'trim', explode( "\n", $text ) ), 'strlen' ) );
	}

	private function media_url( array $image, string $fallback = '' ): string {
		return (string) ( wp_get_attachment_url( absint( $image['id'] ?? 0 ) ) ?: esc_url_raw( $image['url'] ?? '' ) ?: $fallback );
	}

	private function rooms( array $original, array $settings, string $lang ): array {
		$rooms = array_column( $original, null, 'slug' );
		$result = array();
		foreach ( $settings['hc_room_slides'] ?? array() as $row ) {
			$slug = sanitize_key( $row['room_slug'] ?? '' );
			$base = $rooms[ $slug ] ?? array();
			$name = sanitize_text_field( $row['name'] ?? '' );
			$photo = $this->media_url( $row['image'] ?? array(), $base['images'][0]['src'] ?? '' );
			if ( '' === $name || '' === $photo ) {
				continue;
			}
			$position = (string) ( $row['image_x'] ?? '' );
			$result[] = array(
				'slug'       => $slug ?: sanitize_key( $row['_id'] ?? '' ),
				'roomTypeId' => $base['roomTypeId'] ?? '',
				'detailsUrl' => esc_url_raw( $row['details_url']['url'] ?? '' ),
				'bookingUrl' => esc_url_raw( $row['booking_url']['url'] ?? '' ),
				'name'       => array( $lang => $name ),
				'titleLines' => array( $lang => $this->lines( $row['title'] ?? '' ) ?: array( $name ) ),
				'sizeLabel'  => array( $lang => sanitize_text_field( $row['size'] ?? '' ) ),
				'highlights' => array( $lang => $this->lines( $row['highlights'] ?? '' ) ),
				'images'     => array( array(
					'src'      => $photo,
					'alt'      => array( $lang => sanitize_text_field( $row['image_alt'] ?? '' ) ),
					'position' => preg_match( '/^\d{1,3}% \d{1,3}%$/D', $position ) ? $position : '50% 50%',
				) ),
			);
		}
		return $result;
	}

	private function prices( array $original, array $settings ): array {
		$result = array();
		foreach ( $original as $category ) {
			$key = $category['id'];
			$prefix = 'hc_' . $key . '_';
			if ( 'yes' === ( $settings[ $prefix . 'hide' ] ?? '' ) ) {
				continue;
			}
			$items = array();
			foreach ( $settings[ $prefix . 'items' ] ?? array() as $row ) {
				$item = array();
				foreach ( array( 'name', 'duration', 'price', 'note' ) as $field ) {
					$value = sanitize_text_field( $row[ $field ] ?? '' );
					if ( '' !== $value ) {
						$item[ $field ] = $value;
					}
				}
				if ( isset( $item['name'], $item['price'] ) ) {
					$items[] = $item;
				}
			}
			$result[] = array(
				'id'      => $key,
				'name'    => sanitize_text_field( $settings[ $prefix . 'name' ] ?? $category['name'] ),
				'summary' => sanitize_textarea_field( $settings[ $prefix . 'summary' ] ?? $category['summary'] ),
				'image'   => $this->media_url( $settings[ $prefix . 'image' ] ?? array(), $category['image'] ),
				'items'   => $items,
			);
		}
		return $result;
	}

	private function event_props( array $props, array $text ): array {
		$contact = array_intersect_key( $text, array_flip( array( 'name', 'email', 'phone', 'sending', 'success' ) ) );
		$props['dict']['contact'] = $contact + $props['dict']['contact'];
		$event = array_diff_key( $text, $contact );
		foreach ( array( 'title', 'types', 'setups', 'servicesList' ) as $name ) {
			if ( isset( $event[ $name ] ) ) {
				$event[ $name ] = $this->lines( $event[ $name ] );
			}
		}
		$props['eventCopy'] = $event + ( $props['eventCopy'] ?? array() );
		return $props;
	}

	protected function render(): void {
		$settings = $this->get_settings_for_display();
		$props = json_decode( (string) ( $settings['hc_base'] ?? '' ), true );
		if ( ! is_array( $props ) ) {
			return;
		}
		$lang = 'bs' === ( $settings['hc_locale'] ?? '' ) ? 'bs' : 'en';
		$text = $this->text_fields();
		$fallback = (string) ( $settings['hc_fallback'] ?? '' );
		switch ( static::COMPONENT ) {
			case 'BookingBar':
				$props['dict']['booking'] = $text + $props['dict']['booking'];
				$url = esc_url_raw( $settings['hc_booking_url']['url'] ?? '' ) ?: esc_url_raw( hc_setting( 'booking_url' ) );
				if ( in_array( wp_parse_url( $url, PHP_URL_SCHEME ), array( 'http', 'https' ), true ) ) {
					$props['bookingUrl'] = $url;
				}
				break;
			case 'RoomCarousel':
				$props['rooms'] = $this->rooms( $props['rooms'], $settings, $lang );
				$props['dict']['home']['rooms'] = $text + $props['dict']['home']['rooms'];
				$props['dict']['common'] = $text + $props['dict']['common'];
				$props['dict']['nav'] = $text + $props['dict']['nav'];
				if ( empty( $props['rooms'] ) ) {
					return;
				}
				break;
			case 'PriceList':
				$imported = $props;
				$props['categories'] = array_merge( $this->prices( $props['categories'], $settings ), $this->more_prices( (array) ( $settings['hc_more'] ?? array() ) ) );
				$props['labels'] = $text + $props['labels'];
				// What search engines and visitors without JavaScript read must be the current list, not the imported one.
				if ( $this->price_text( $props ) != $this->price_text( $imported ) ) { // phpcs:ignore Universal.Operators.StrictComparisons -- key order does not matter.
					$fallback = $this->price_fallback( $props['categories'] );
				}
				break;
			case 'EventEnquiry':
				$props = $this->event_props( $props, $text );
				break;
		}
		$encoded = wp_json_encode( $props, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT );
		if ( false === $encoded ) {
			return;
		}
		printf( '<div class="hc-island" data-island="%s"><script type="application/json">%s</script>%s</div>', esc_attr( static::COMPONENT ), $encoded, wp_kses_post( $fallback ) );
	}
}


final class HC_Booking_Widget extends HC_Island_Widget {
	protected const COMPONENT = 'BookingBar';
	protected const TITLE = 'Hotel Central · Booking';
}

final class HC_Carousel_Widget extends HC_Island_Widget {
	protected const COMPONENT = 'RoomCarousel';
	protected const TITLE = 'Hotel Central · Room carousel';
}

final class HC_Prices_Widget extends HC_Island_Widget {
	protected const COMPONENT = 'PriceList';
	protected const TITLE = 'Hotel Central · Spa price list';
}

final class HC_Event_Widget extends HC_Island_Widget {
	protected const COMPONENT = 'EventEnquiry';
	protected const TITLE = 'Hotel Central · Event enquiry';
}
