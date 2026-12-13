<?php

use Elementor\Controls_Manager;
use Elementor\Repeater;
use Elementor\Widget_Base;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class HC_Cafe_Menu_Widget extends Widget_Base {
	public function get_name(): string {
		return 'hc_cafe_menu';
	}

	public function get_title(): string {
		return 'Hotel Central · Café menu';
	}

	public function get_icon(): string {
		return 'eicon-price-list';
	}

	public function get_style_depends(): array {
		return array( 'hc-cafe-menu' );
	}

	protected function register_controls(): void {
		$this->start_controls_section( 'hc_menu', array( 'label' => 'Jelovnik' ) );
		$row = new Repeater();
		$row->add_control( 'kind', array( 'label' => 'Vrsta reda', 'type' => Controls_Manager::SELECT, 'default' => 'item', 'options' => array( 'item' => 'Artikal', 'category' => 'Kategorija' ) ) );
		$row->add_control( 'name', array( 'label' => 'Naziv', 'type' => Controls_Manager::TEXT, 'label_block' => true ) );
		$row->add_control( 'price', array( 'label' => 'Cijena (KM)', 'type' => Controls_Manager::TEXT, 'condition' => array( 'kind' => 'item' ) ) );
		$row->add_control( 'description', array( 'label' => 'Opis', 'type' => Controls_Manager::TEXTAREA, 'rows' => 2, 'condition' => array( 'kind' => 'item' ) ) );
		$this->add_control(
			'hc_rows',
			array(
				'label'       => 'Kategorije i artikli (povlačenjem mijenjate redoslijed)',
				'type'        => Controls_Manager::REPEATER,
				'fields'      => $row->get_controls(),
				'title_field' => '<# if ( "category" === kind ) { #><strong>▸ {{{ name }}}</strong><# } else { #>{{{ name }}} {{{ price }}}<# } #>',
			)
		);
		$this->end_controls_section();
	}

	protected function render(): void {
		$rows = (array) $this->get_settings_for_display( 'hc_rows' );
		$html = hc_cafe_menu_html( $rows );
		if ( '' === $html && \Elementor\Plugin::$instance->editor->is_edit_mode() ) {
			$html = '<p>Jelovnik je prazan: dodajte kategoriju i artikle lijevo.</p>';
		}
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in hc_cafe_menu_html.
	}
}
