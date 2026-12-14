<?php
/**
 * Header: the Next.js layout of the page's brand (hotel, Day Spa or Fitness Club): its wrapper, skip link and header.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hc_chrome = hc_chrome();
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<?php if ( ! empty( $hc_chrome['wrap'] ) ) : ?>
<div class="<?php echo esc_attr( $hc_chrome['wrap'] ); ?>">
<?php endif; ?>
<?php echo hc_footer_template() ? '' : hc_render_header( $hc_chrome ); // phpcs:ignore WordPress.Security.EscapeOutput -- the import's own markup (with its skip link) and JSON. ?>
<main id="content">
