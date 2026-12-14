<?php
/**
 * Footer: the brand's footer (an Elementor template), and the end of the brand wrapper.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hc_chrome = hc_chrome();
?>
</main>
<?php echo hc_footer_template() ? '' : hc_render_footer(); // phpcs:ignore WordPress.Security.EscapeOutput -- Elementor's output. ?>
<?php if ( ! empty( $hc_chrome['wrap'] ) ) : ?>
</div>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
