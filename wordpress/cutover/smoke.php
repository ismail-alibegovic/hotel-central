<?php
// Requests the built site over loopback as www.hotelcentral.ba and checks every known legacy URL.
function hc_get( $path ) {
	$c = curl_init( 'http://127.0.0.1' . $path );
	curl_setopt_array( $c, array( CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_HTTPHEADER => array( 'Host: www.hotelcentral.ba' ), CURLOPT_TIMEOUT => 30 ) );
	$r = (string) curl_exec( $c );
	preg_match( '/^location:\s*(\S+)/mi', substr( $r, 0, curl_getinfo( $c, CURLINFO_HEADER_SIZE ) ), $m );
	return array( curl_getinfo( $c, CURLINFO_RESPONSE_CODE ), $m[1] ?? '', substr( $r, curl_getinfo( $c, CURLINFO_HEADER_SIZE ) ) );
}
$rows = array_map( fn( $l ) => str_getcsv( $l, ',', '"', '' ), file( __DIR__ . '/redirect-map.csv', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES ) );
$head = array_shift( $rows );
$fail = array();
$norm = fn( $u ) => rtrim( (string) parse_url( $u, PHP_URL_PATH ), '/' );
foreach ( $rows as list( $source, $action, $target ) ) {
	$counts[ $action ] = ( $counts[ $action ] ?? 0 ) + 1;
	$path = implode( '/', array_map( 'rawurlencode', explode( '/', rawurldecode( strtok( $source, '?' ) ) ) ) );
	$q    = strstr( $source, '?' ) ?: '';
	list( $code, $loc, $body ) = hc_get( $path . $q );
	if ( 'keep' === $action ) {
		// A kept address may only add the trailing slash.
		if ( 301 === $code && $norm( $loc ) === rtrim( $path, '/' ) ) { list( $code ) = hc_get( (string) parse_url( $loc, PHP_URL_PATH ) ); }
		$ok = 200 === $code;
	} elseif ( '410' === $action || 'gone' === $action || '' === $target ) {
		$ok = 410 === $code;
	} else {
		$ok = 301 === $code && $norm( $loc ) === rtrim( $target, '/' ) && 200 === hc_get( (string) parse_url( $loc, PHP_URL_PATH ) )[0];
	}
	if ( ! $ok ) { $fail[] = "$source [$action -> $target] got $code $loc"; }
}
echo 'legacy URLs: ', count( $rows ), ' ', json_encode( $counts ), ' failed: ', count( $fail ), PHP_EOL, implode( PHP_EOL, array_slice( $fail, 0, 20 ) ), $fail ? PHP_EOL : '';
foreach ( array( '/', '/bs/', '/wp-login.php', '/wp-sitemap.xml', '/robots.txt' ) as $p ) {
	list( $code, , $body ) = hc_get( $p );
	echo $p, ' ', $code, ' local-host-leaks=', preg_match_all( '#127\.0\.0\.1|localhost#', $body ), ' php-errors=', preg_match_all( '#(Fatal error|Warning|Deprecated)</b>#', $body ), PHP_EOL;
}
foreach ( array( '2016/05/wellness-day-spa-eng', '2016/05/wellness-day-spa-bos', '2019/07/iris-katalog', '2019/07/HC-BISTRO-MENI-ISPAVKA' ) as $pdf ) {
	list( $code, $loc ) = hc_get( "/wp-content/uploads/$pdf.pdf" );
	if ( 302 !== $code || 200 !== hc_get( (string) parse_url( $loc, PHP_URL_PATH ) )[0] ) { $fail[] = "pdf $pdf got $code $loc"; }
}

// Crawl every internal page reachable from both home pages, then every local asset they use.
$queue = array( '/', '/bs/pocetna/' ); $pages = array(); $assets = array(); $broken = array();
while ( $queue ) {
	$p = array_shift( $queue );
	if ( isset( $pages[ $p ] ) ) { continue; }
	list( $code, $loc, $body ) = hc_get( $p ); $pages[ $p ] = $code;
	if ( 301 === $code && $loc ) { $queue[] = (string) parse_url( $loc, PHP_URL_PATH ); }
	if ( 200 !== $code ) { if ( $code >= 400 ) { $broken[] = "$code $p"; } continue; }
	preg_match_all( '#(?:href|src)=["\'](?:https://www\.hotelcentral\.ba)?(/(?!/)[^"\'\#]*)#', $body, $m );
	foreach ( $m[1] as $u ) {
		$u = html_entity_decode( $u );
		if ( preg_match( '#^/wp-(content|includes)/#', $u ) ) { $assets[ $u ] = 1; }
		elseif ( ! preg_match( '#^/(wp-|xmlrpc|comments|feed)|/feed/|\?#', $u ) ) { $queue[] = $u; }
	}
}
foreach ( array_keys( $assets ) as $a ) { $c = hc_get( str_replace( ' ', '%20', $a ) )[0]; if ( 200 !== $c ) { $broken[] = "$c $a"; } }
if ( count( array_filter( $pages, fn( $c ) => 200 === $c ) ) < 38 ) { $broken[] = 'crawl reached fewer than 38 pages: ' . json_encode( $pages ); }
echo 'crawled pages: ', count( array_filter( $pages, fn( $c ) => 200 === $c ) ), ' assets: ', count( $assets ), ' broken: ', count( $broken ), PHP_EOL, implode( PHP_EOL, array_slice( $broken, 0, 15 ) ), $broken ? PHP_EOL : '';
echo 'failures: ', count( $fail ), PHP_EOL, implode( PHP_EOL, $fail ), $fail ? PHP_EOL : '';
exit( $fail || $broken ? 1 : 0 );
