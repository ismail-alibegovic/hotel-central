<?php
/**
 * Café opening hours with text controls that preserve the definition-list layout.
 */

use Elementor\Controls_Manager;
use Elementor\Widget_Base;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class HC_Cafe_Hours_Widget extends Widget_Base {
	public function get_name(): string {
		return 'hc_cafe_hours';
	}

	public function get_title(): string {
		return 'Hotel Central · Café opening hours';
	}

	public function get_icon(): string {
		return 'eicon-clock-o';
	}

	protected function register_controls(): void {
		$this->start_controls_section( 'cafe_hours', array( 'label' => 'Opening hours' ) );
		$this->add_control( 'hours_label', array( 'type' => Controls_Manager::TEXT, 'label' => 'Heading' ) );
		$this->add_control( 'hours_text', array( 'type' => Controls_Manager::TEXT, 'label' => 'Hours or reception note' ) );
		foreach ( array( 'list_classes', 'row_classes', 'label_classes', 'hours_classes' ) as $key ) {
			$this->add_control( $key, array( 'type' => Controls_Manager::HIDDEN ) );
		}
		$this->end_controls_section();
	}

	protected function render(): void {
		$s = $this->get_settings_for_display();
		?>
		<dl class="<?php echo esc_attr( $s['list_classes'] ); ?>">
			<div class="<?php echo esc_attr( $s['row_classes'] ); ?>">
				<dt class="<?php echo esc_attr( $s['label_classes'] ); ?>"><?php echo esc_html( $s['hours_label'] ); ?></dt>
				<dd class="<?php echo esc_attr( $s['hours_classes'] ); ?>"><?php echo esc_html( $s['hours_text'] ); ?></dd>
			</div>
		</dl>
		<?php
	}
}
