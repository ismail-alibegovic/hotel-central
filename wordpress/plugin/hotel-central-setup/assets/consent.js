( () => {
	const box = document.getElementById( 'hc-consent' );
	const reopen = document.getElementById( 'hc-consent-open' );
	if ( ! box || ! reopen ) {
		return;
	}
	const id = box.dataset.ga;
	const KEY = 'hc-consent';
	const read = () => {
		try {
			return localStorage.getItem( KEY );
		} catch {
			return null;
		}
	};
	const save = ( value ) => {
		try {
			localStorage.setItem( KEY, value );
		} catch {
			// Private mode: the choice lasts for this page only.
		}
	};

	let loaded = false;
	const load = () => {
		window[ 'ga-disable-' + id ] = false;
		if ( loaded ) {
			return;
		}
		loaded = true;
		window.dataLayer = window.dataLayer || [];
		window.gtag = function () {
			window.dataLayer.push( arguments );
		};
		window.gtag( 'js', new Date() );
		window.gtag( 'config', id );
		const script = document.createElement( 'script' );
		script.async = true;
		script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent( id );
		document.head.appendChild( script );
	};

	// Withdrawing: stop measuring and remove the cookies Google set.
	const forget = () => {
		window[ 'ga-disable-' + id ] = true;
		const host = location.hostname.split( '.' );
		const domains = [ '' ];
		for ( let i = 0; i < host.length - 1; i++ ) {
			domains.push( '; domain=.' + host.slice( i ).join( '.' ) );
		}
		document.cookie.split( ';' ).map( ( c ) => c.split( '=' )[ 0 ].trim() ).filter( ( n ) => /^_ga/.test( n ) ).forEach( ( name ) => {
			domains.forEach( ( domain ) => {
				document.cookie = name + '=; Max-Age=0; path=/' + domain;
			} );
		} );
	};

	const show = ( open ) => {
		box.hidden = ! open;
		reopen.hidden = open;
	};

	box.addEventListener( 'click', ( event ) => {
		const choice = event.target.closest( '[data-consent]' )?.dataset.consent;
		if ( ! choice ) {
			return;
		}
		save( choice );
		if ( 'granted' === choice ) {
			load();
		} else {
			forget();
		}
		show( false );
	} );
	reopen.addEventListener( 'click', () => show( true ) );

	const choice = read();
	if ( 'granted' === choice ) {
		load();
	}
	show( 'granted' !== choice && 'denied' !== choice );
} )();
