<?php
/**
 * The Café menu as staff type it: one list of rows, each a category or an item, drawn in the order given.
 * Edited in Elementor on the café page (widget "Hotel Central · Café menu"), so it follows the same preparation and
 * approval as the rest of the page. An empty menu draws nothing.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** "2,50" → "2,50 KM"; words ("po upitu") stay as typed. */
function hc_cafe_price( string $price ): string {
	return preg_match( '/^\d+([.,]\d{1,2})?$/D', $price ) ? "$price KM" : $price;
}

function hc_cafe_menu_html( array $rows ): string {
	$groups  = array();
	$current = 0;
	foreach ( $rows as $row ) {
		$name = trim( (string) ( $row['name'] ?? '' ) );
		if ( '' === $name ) {
			continue;
		}
		if ( 'category' === ( $row['kind'] ?? 'item' ) ) {
			$groups[ ++$current ] = array( 'name' => $name, 'items' => array() );
			continue;
		}
		$groups[ $current ] ??= array( 'name' => '', 'items' => array() );
		$groups[ $current ]['items'][] = array( $name, hc_cafe_price( trim( (string) ( $row['price'] ?? '' ) ) ), trim( (string) ( $row['description'] ?? '' ) ) );
	}
	$html = '';
	foreach ( $groups as $group ) {
		if ( ! $group['items'] ) {
			continue;
		}
		$html .= '<section class="hc-cafe-menu__group">';
		if ( '' !== $group['name'] ) {
			$html .= '<h3 class="hc-cafe-menu__category">' . esc_html( $group['name'] ) . '</h3>';
		}
		$html .= '<ul class="hc-cafe-menu__list">';
		foreach ( $group['items'] as list( $name, $price, $description ) ) {
			$html .= '<li class="hc-cafe-menu__item"><span class="hc-cafe-menu__name">' . esc_html( $name ) . '</span>';
			if ( '' !== $price ) {
				$html .= '<span class="hc-cafe-menu__price">' . esc_html( $price ) . '</span>';
			}
			if ( '' !== $description ) {
				$html .= '<span class="hc-cafe-menu__text">' . esc_html( $description ) . '</span>';
			}
			$html .= '</li>';
		}
		$html .= '</ul></section>';
	}
	return $html ? '<div class="hc-cafe-menu">' . $html . '</div>' : '';
}
