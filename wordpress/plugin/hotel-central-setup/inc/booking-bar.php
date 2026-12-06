<?php
/**
 * [hc_booking_bar] — the booking bar of the home page hero: dates, rooms, adults / children, "Let's go".
 * Posts to the hotel's eZee booking engine in a new tab with the field names of the hotel's own widget
 * (same behaviour as the Next.js site). Without dates it opens the calendar instead of submitting.
 * The calendar and panels are built by assets/js/site.js from the labels below.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode(
	'hc_booking_bar',
	function () {
		$bs = 'bs' === hc_lang();
		$l  = $bs
			? array(
				'dates'      => 'Datumi',
				'rooms'      => 'Sobe',
				'room'       => 'soba',
				'roomsPlural' => 'sobe',
				'guests'     => 'Odrasli / Djeca',
				'adults'     => 'Odrasli',
				'children'   => 'Djeca',
				'go'         => 'Kreni',
				'selectDates' => 'Odaberite datum dolaska i odlaska',
				'night'      => 'noć',
				'nightsPlural' => 'noći',
				'clear'      => 'Poništi',
				'done'       => 'Gotovo',
				'prevMonth'  => 'Prethodni mjesec',
				'nextMonth'  => 'Sljedeći mjesec',
				'opensNew'   => 'Otvara sigurni sistem za rezervacije hotela u novoj kartici',
				'weekdays'   => array( 'Po', 'Ut', 'Sr', 'Če', 'Pe', 'Su', 'Ne' ),
				'months'     => array( 'Januar', 'Februar', 'Mart', 'April', 'Maj', 'Juni', 'Juli', 'August', 'Septembar', 'Oktobar', 'Novembar', 'Decembar' ),
				'locale'     => 'bs-BA',
			)
			: array(
				'dates'      => 'Dates',
				'rooms'      => 'Rooms',
				'room'       => 'room',
				'roomsPlural' => 'rooms',
				'guests'     => 'Adults / Children',
				'adults'     => 'Adults',
				'children'   => 'Children',
				'go'         => "Let's go",
				'selectDates' => 'Select your arrival and departure dates',
				'night'      => 'night',
				'nightsPlural' => 'nights',
				'clear'      => 'Clear',
				'done'       => 'Done',
				'prevMonth'  => 'Previous month',
				'nextMonth'  => 'Next month',
				'opensNew'   => "Opens the hotel's secure booking engine in a new tab",
				'weekdays'   => array( 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su' ),
				'months'     => array( 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December' ),
				'locale'     => 'en-GB',
			);
		$action = apply_filters( 'hc_booking_form_action', 'https://live.ipms247.com/booking/book-rooms-hotelcentralsarajevo' );
		$chev   = '<svg aria-hidden="true" viewBox="0 0 7 4" class="hc-bb__chev"><path d="M0 0h7L3.5 4z" fill="currentColor"/></svg>';
		$arrow  = '<svg aria-hidden="true" viewBox="0 0 20 8" width="20" height="8"><path d="M0 4h18M14 1l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
		$field  = function ( $id, $label, $value ) use ( $chev ) {
			return sprintf(
				'<button type="button" class="hc-bb__field hc-bb__field--%1$s" data-field="%1$s" aria-expanded="false" aria-label="%2$s"><span class="hc-bb__val" data-val>%3$s</span>%4$s</button>',
				esc_attr( $id ),
				esc_attr( $label ),
				esc_html( $value ),
				$chev
			);
		};
		$out  = sprintf( '<div class="hc-bb" data-hc-bookbar data-labels="%s">', esc_attr( wp_json_encode( $l ) ) );
		$out .= sprintf( '<form class="hc-bb__form" action="%s" method="post" target="_blank" rel="noopener">', esc_url( $action ) );
		foreach ( array( 'eZ_chkin', 'eZ_chkout', 'eZ_Nights' ) as $n ) {
			$out .= sprintf( '<input type="hidden" name="%s" value="">', esc_attr( $n ) );
		}
		$out .= '<input type="hidden" name="eZ_adult" value="2"><input type="hidden" name="eZ_child" value="0"><input type="hidden" name="eZ_room" value="1"><input type="hidden" name="calformat" value="dd-mm-yy"><input type="hidden" name="hidBodyLanguage" value="en"></form>';
		$out .= '<div class="hc-bb__row">';
		$out .= $field( 'dates', $l['dates'], $l['dates'] );
		$out .= $field( 'rooms', $l['rooms'], '1 ' . $l['room'] );
		$out .= $field( 'guests', $l['guests'], '2 / 0' );
		$out .= sprintf( '<div class="hc-bb__go-wrap"><button type="button" class="hc-bb__go" data-go aria-describedby="hc-bb-note"><span>%s</span>%s</button><span id="hc-bb-note" class="screen-reader-text">%s</span></div>', esc_html( $l['go'] ), $arrow, esc_html( $l['opensNew'] ) );
		$out .= '</div><div class="hc-bb__scrim" data-scrim hidden></div><div class="hc-bb__panel" data-panel role="dialog" hidden></div></div>';
		return $out;
	}
);
