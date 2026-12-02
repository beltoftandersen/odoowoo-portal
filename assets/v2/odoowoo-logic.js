/* The decisions of the OdooWoo area of the v2 dashboard, with no page in them: which address is a store, what the customer may do, which
 * tabs show, what an answer of the portal's REST routes means (which words, which field it belongs to, whether to point at the Connections
 * tab or back to the list), how a sync ended, where a new store is found. odoowoo.js and its tab scripts only draw what this says.
 * window.bsV2OdooWooLogic in the browser, module.exports under Node (tests/js/v2-odoowoo-logic.test.mjs).
 */
( function () {
	'use strict';

	var G = typeof window !== 'undefined' ? window : globalThis;

	var TABS = [ 'connections', 'settings', 'mappings', 'gift-cards', 'sync', 'logs' ];
	var NOT_CONFIGURED = [ 'odoo_not_configured', 'woocommerce_not_configured' ];
	var SESSION = 'session';

	function isObject( v ) {
		return v !== null && typeof v === 'object' && ! Array.isArray( v );
	}

	/* The address of the area: 'odoowoo', 'odoowoo/<license>-<slug>' and '.../<tab>'. A store key is the licence number, a hyphen, and the
	 * dashboard's slug (or number). Anything else is not an address of the area. */
	function parseRoute( route ) {
		var parts = String( route || '' )
			.replace( /^\/+|\/+$/g, '' )
			.split( '/' );
		var m;
		if ( 'odoowoo' !== parts[ 0 ] || parts.length > 3 ) {
			return null;
		}
		if ( 1 === parts.length ) {
			return { kind: 'list' };
		}
		m = /^(\d{1,9})-([a-z0-9][a-z0-9-]{0,79})$/.exec( parts[ 1 ] );
		if ( ! m ) {
			return null;
		}
		return {
			kind: 'store',
			store: parts[ 1 ],
			license: Number( m[ 1 ] ),
			segment: m[ 2 ],
			tab: TABS.indexOf( parts[ 2 ] ) >= 0 ? parts[ 2 ] : 'connections'
		};
	}

	function routeOf( store, tab ) {
		return 'odoowoo/' + store + ( tab && 'connections' !== tab ? '/' + tab : '' );
	}

	/* What the viewer may do: write (an owner of an active plan), read (the tenant can be asked), verify (an owner who can read). */
	function perms( live ) {
		var l = isObject( live ) ? live : {};
		return { canWrite: true === l.can_write, canRead: true === l.can_read, canVerify: true === l.can_verify };
	}

	/* The classic header's rule: the Gift cards tab shows only when Django says show_gift_cards is true. */
	function giftOn( live ) {
		var d =
			isObject( live ) && isObject( live.detail ) && true === live.detail.ok && isObject( live.detail.data )
				? live.detail.data
				: null;
		return !! d && true === d.show_gift_cards;
	}

	function visibleTabs( tabs, live ) {
		var on = giftOn( live );
		return ( Array.isArray( tabs ) ? tabs : [] ).filter( function ( tab ) {
			return 'gift-cards' !== tab.slug || on;
		} );
	}

	/* The name of the store in the list on screen (a store opened from the list is named before its data has come), or ''. */
	function storeName( licenses, store ) {
		var name = '';
		( Array.isArray( licenses ) ? licenses : [] ).forEach( function ( license ) {
			( isObject( license ) && Array.isArray( license.dashboards ) ? license.dashboards : [] ).forEach( function ( row ) {
				if ( isObject( row ) && row.store === store && 'string' === typeof row.name ) {
					name = row.name;
				}
			} );
		} );
		return name;
	}

	/* The reason a setting is switched off is shown under it, unless the setting's own help already says the same sentence. */
	function reasonShown( off, reason, help ) {
		return !! off && 'string' === typeof reason && '' !== reason && String( help || '' ).indexOf( reason ) < 0;
	}

	/* The Gift cards address of a store that has the tab off goes to the first tab (the classic area redirects the same way). */
	function tabGate( tab, live ) {
		return 'gift-cards' === tab && ! giftOn( live ) ? 'connections' : '';
	}

	/* What the page of a store is: a notice (the plan is getting ready, paused, unavailable: no call is made), a store that is not there (the
	 * same words for a store that is somebody else's), a dashboard that could not be read, or the store itself. */
	function pageState( live ) {
		var l = isObject( live ) ? live : {};
		var d = isObject( l.detail ) ? l.detail : null;
		if ( true !== l.can_read ) {
			return { kind: 'notice', message: 'string' === typeof l.notice ? l.notice : '' };
		}
		if ( true === l.missing || ! l.dashboard ) {
			return { kind: 'missing' };
		}
		if ( ! d || true !== d.ok || ! isObject( d.data ) ) {
			return {
				kind: 'unreadable',
				notFound: !! d && 'dashboard_not_found' === d.code,
				message: d && 'string' === typeof d.message ? d.message : ''
			};
		}
		return { kind: 'ok', name: 'string' === typeof d.data.name ? d.data.name : '', enabled: false !== d.data.enabled };
	}

	/* What an answer of the portal's REST routes means. reply is core.api()'s { ok, code, message, field, status }; fields are the names of the
	 * fields of the form it came from; w holds the words ( generic, session ). ok: tone ok and the words of the success. Not ok: the message
	 * as the server gave it (with the field name in front, as the classic status line has it), the field it belongs to when the form has it,
	 * whether to point at the Connections tab (the connection is not set up) or back to the list (the dashboard is paused), and whether the
	 * login ran out. */
	function outcome( reply, success, fields, w ) {
		var r = isObject( reply ) ? reply : {};
		var words = isObject( w ) ? w : {};
		var message;
		var field;
		if ( true === r.ok ) {
			return { ok: true, tone: 'ok', text: success || '', field: '', connections: false, back: false, session: false };
		}
		message = 'string' === typeof r.message && '' !== r.message ? r.message : words.generic || '';
		field = 'string' === typeof r.field ? r.field : '';
		return {
			ok: false,
			tone: 'error',
			text: '' !== field ? field + ': ' + message : message,
			message: message,
			field: '' !== field && ( fields || [] ).indexOf( field ) >= 0 ? field : '',
			connections: NOT_CONFIGURED.indexOf( r.code ) >= 0,
			back: 'dashboard_paused' === r.code,
			session: SESSION === r.code
		};
	}

	/* How a sync ended, from tasks.poll's { reason, view }: nothing to say (a finished task shows its own line), or an error line. A task that
	 * is unknown after a reload simply is not running. */
	function syncEnd( out, resumed, w ) {
		var words = isObject( w ) ? w : {};
		if ( ! out || -1 !== [ 'cancelled', 'done', 'skipped', 'failed' ].indexOf( out.reason ) ) {
			return { kind: 'none', text: '' };
		}
		if ( 'unknown' === out.reason && resumed ) {
			return { kind: 'clear', text: '' };
		}
		return { kind: 'error', text: 'session' === out.reason ? words.session || '' : words.resultLost || '' };
	}

	/* The address segment of a dashboard in the list the customer was just given (a new dashboard has its slug once the list is read). */
	function findStore( licenses, licenseId, dashboardId ) {
		var found = '';
		( Array.isArray( licenses ) ? licenses : [] ).forEach( function ( l ) {
			if ( isObject( l ) && Number( l.id ) === Number( licenseId ) ) {
				( Array.isArray( l.dashboards ) ? l.dashboards : [] ).forEach( function ( d ) {
					if ( isObject( d ) && Number( d.id ) === Number( dashboardId ) && 'string' === typeof d.store ) {
						found = d.store;
					}
				} );
			}
		} );
		return found;
	}

	/* The classic list's model with each dashboard's address segment, and the dashboards' link taken from it. */
	function withStores( model, licenses ) {
		( model.groups || [] ).forEach( function ( group ) {
			group.dashboards.forEach( function ( d ) {
				d.store = findStore( licenses, group.id, d.id );
			} );
		} );
		return model;
	}

	/* Is the header of the drawn page still the page that is asked for (same store, same tab, same facts that the cards are drawn from:
	 * permissions, brand sync, plan state, notice, enabled)? Then a read in the background only renews the header and leaves the cards,
	 * which the customer may be typing in, as they are. A changed fact draws the page again. */
	function facts( live ) {
		var l = live || {};
		var detail = l.detail && l.detail.data ? l.detail.data : {};
		return JSON.stringify( [
			l.can_write,
			l.can_read,
			l.can_verify,
			l.brand_sync,
			l.license ? l.license.state : '',
			l.notice || '',
			detail.enabled
		] );
	}

	function samePage( drawn, body ) {
		return (
			!! drawn &&
			!! body &&
			!! body.data &&
			drawn.store === body.live.store &&
			drawn.tab === body.data.tab &&
			drawn.dashboard === body.live.dashboard &&
			drawn.facts === facts( body.live )
		);
	}

	var api_ = {
		parseRoute: parseRoute,
		routeOf: routeOf,
		perms: perms,
		giftOn: giftOn,
		visibleTabs: visibleTabs,
		tabGate: tabGate,
		reasonShown: reasonShown,
		storeName: storeName,
		pageState: pageState,
		outcome: outcome,
		syncEnd: syncEnd,
		findStore: findStore,
		withStores: withStores,
		samePage: samePage,
		facts: facts
	};

	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = api_;
	}

	if ( typeof window !== 'undefined' ) {
		G.bsV2OdooWooLogic = api_;
	}
} )();
