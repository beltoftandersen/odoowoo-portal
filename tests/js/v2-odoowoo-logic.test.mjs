import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire( import.meta.url );
const logic = require( '../../assets/v2/odoowoo-logic.js' );
const dashboards = require( '../../assets/js/card-dashboard-list.js' );

const live = ( over = {} ) => ( {
	license: { id: 12, plan: 'Standard', state: 'ready' },
	notice: '',
	can_write: true,
	can_read: true,
	can_verify: true,
	dashboard: 41,
	missing: false,
	detail: { ok: true, data: { id: 41, name: 'Test shop', enabled: true, show_gift_cards: false } },
	store: '12-test-shop',
	...over,
} );

test( 'the routes: the list, a store and its tab', () => {
	assert.deepEqual( logic.parseRoute( 'odoowoo' ), { kind: 'list' } );
	assert.deepEqual( logic.parseRoute( '/odoowoo/' ), { kind: 'list' } );
	assert.deepEqual( logic.parseRoute( 'odoowoo/12-test-shop' ), { kind: 'store', store: '12-test-shop', license: 12, segment: 'test-shop', tab: 'connections' } );
	assert.equal( logic.parseRoute( 'odoowoo/12-test-shop/logs' ).tab, 'logs' );
	assert.equal( logic.parseRoute( 'odoowoo/12-test-shop/gift-cards' ).tab, 'gift-cards' );
	assert.equal( logic.parseRoute( 'odoowoo/12-test-shop/nonsense' ).tab, 'connections', 'An unknown tab is the first tab.' );
	assert.equal( logic.parseRoute( 'odoowoo/7-41' ).segment, '41', 'A store without a name has its number.' );
	assert.equal( logic.parseRoute( 'odoowoo/12-my-shop-2' ).segment, 'my-shop-2', 'The licence is what is before the first hyphen.' );
} );

test( 'what is not an address of the area', () => {
	[ '', 'servers', 'servers/12-shop', 'odoowoo/shop', 'odoowoo/12', 'odoowoo/-shop', 'odoowoo/12-', 'odoowoo/12-Shop', 'odoowoo/12-shop/logs/extra', 'odoowoo/x-12', 'odoowoo/1234567890-shop' ].forEach( ( route ) => {
		assert.equal( logic.parseRoute( route ), null, route );
	} );
	assert.equal( logic.parseRoute( null ), null );
	assert.equal( logic.parseRoute( undefined ), null );
} );

test( 'a route is built from a store and a tab; the first tab has no tab in it', () => {
	assert.equal( logic.routeOf( '12-shop', 'connections' ), 'odoowoo/12-shop' );
	assert.equal( logic.routeOf( '12-shop', '' ), 'odoowoo/12-shop' );
	assert.equal( logic.routeOf( '12-shop', 'mappings' ), 'odoowoo/12-shop/mappings' );
	assert.deepEqual( logic.parseRoute( logic.routeOf( '12-shop', 'sync' ) ).tab, 'sync' );
} );

test( 'what the viewer may do is only what the server said is true', () => {
	assert.deepEqual( logic.perms( live() ), { canWrite: true, canRead: true, canVerify: true } );
	assert.deepEqual( logic.perms( live( { can_write: false } ) ), { canWrite: false, canRead: true, canVerify: true } );
	assert.deepEqual( logic.perms( live( { can_write: 'yes', can_read: 1, can_verify: null } ) ), { canWrite: false, canRead: false, canVerify: false } );
	assert.deepEqual( logic.perms( null ), { canWrite: false, canRead: false, canVerify: false } );
	assert.deepEqual( logic.perms( 'x' ), { canWrite: false, canRead: false, canVerify: false } );
} );

test( 'the Gift cards tab shows only when Django says show_gift_cards is true', () => {
	const tabs = [ { slug: 'connections' }, { slug: 'mappings' }, { slug: 'gift-cards' }, { slug: 'sync' }, { slug: 'logs' } ];
	const on = live( { detail: { ok: true, data: { name: 'x', show_gift_cards: true } } } );
	const slugs = ( l ) => logic.visibleTabs( tabs, l ).map( ( t ) => t.slug );

	assert.equal( logic.giftOn( on ), true );
	assert.deepEqual( slugs( on ), [ 'connections', 'mappings', 'gift-cards', 'sync', 'logs' ] );
	assert.deepEqual( slugs( live() ), [ 'connections', 'mappings', 'sync', 'logs' ] );
	assert.deepEqual( slugs( live( { detail: { ok: false, code: 'server_error' } } ) ), [ 'connections', 'mappings', 'sync', 'logs' ], 'A read that failed is not a yes.' );
	assert.deepEqual( slugs( live( { detail: { ok: true, data: { show_gift_cards: 'true' } } } ) ), [ 'connections', 'mappings', 'sync', 'logs' ], 'Only the boolean true.' );
	assert.deepEqual( logic.visibleTabs( null, null ), [] );
} );

test( 'a Gift cards address with the tab off goes to the first tab', () => {
	assert.equal( logic.tabGate( 'gift-cards', live() ), 'connections' );
	assert.equal( logic.tabGate( 'gift-cards', live( { detail: { ok: true, data: { show_gift_cards: true } } } ) ), '' );
	assert.equal( logic.tabGate( 'sync', live() ), '' );
} );

test( 'the page of a store: notice, missing, unreadable, or the store', () => {
	assert.deepEqual( logic.pageState( live() ), { kind: 'ok', name: 'Test shop', enabled: true } );
	assert.deepEqual( logic.pageState( live( { detail: { ok: true, data: { name: 'Paused one', enabled: false } } } ) ), { kind: 'ok', name: 'Paused one', enabled: false } );

	// A plan that is getting ready or unavailable: its own words, and nothing is asked.
	assert.deepEqual( logic.pageState( live( { can_read: false, notice: 'Getting ready…', dashboard: 0, detail: null } ) ), { kind: 'notice', message: 'Getting ready…' } );
	assert.deepEqual( logic.pageState( live( { can_read: false, notice: null } ) ), { kind: 'notice', message: '' } );

	// The same words for a store that is not there and one that is somebody else's.
	assert.deepEqual( logic.pageState( live( { dashboard: 0, missing: true, detail: null } ) ), { kind: 'missing' } );
	assert.deepEqual( logic.pageState( live( { dashboard: 0, missing: false, detail: null } ) ), { kind: 'missing' } );

	assert.deepEqual( logic.pageState( live( { detail: { ok: false, code: 'dashboard_not_found', message: 'Not found' } } ) ), { kind: 'unreadable', notFound: true, message: 'Not found' } );
	assert.deepEqual( logic.pageState( live( { detail: { ok: false, code: 'server_error', message: 'Down' } } ) ), { kind: 'unreadable', notFound: false, message: 'Down' } );
	assert.deepEqual( logic.pageState( live( { detail: { ok: true, data: 'x' } } ) ), { kind: 'unreadable', notFound: false, message: '' } );
	assert.deepEqual( logic.pageState( null ).kind, 'notice' );
} );

const W = { generic: 'Something went wrong.', session: 'Please log in again.' };

test( 'a success says the words of the success and nothing else', () => {
	const out = logic.outcome( { ok: true, data: {} }, 'Saved', [ 'name' ], W );

	assert.equal( out.ok, true );
	assert.equal( out.tone, 'ok' );
	assert.equal( out.text, 'Saved' );
	assert.equal( out.field, '' );
	assert.equal( out.connections, false );
	assert.equal( out.back, false );
});

test( 'a refusal names its field when the form has it, and keeps the server words', () => {
	const reply = { ok: false, code: 'invalid_value', message: 'Give the dashboard a name.', field: 'name', status: 400 };
	const out = logic.outcome( reply, 'Saved', [ 'name' ], W );

	assert.equal( out.ok, false );
	assert.equal( out.tone, 'error' );
	assert.equal( out.field, 'name' );
	assert.equal( out.message, 'Give the dashboard a name.' );
	assert.equal( out.text, 'name: Give the dashboard a name.', 'The classic status line has the field in front.' );

	// A field this form does not have is in the words, not on a field.
	const other = logic.outcome( reply, 'Saved', [ 'prefix' ], W );
	assert.equal( other.field, '' );
	assert.equal( other.text, 'name: Give the dashboard a name.' );

	// No field: just the message.
	assert.equal( logic.outcome( { ok: false, code: 'x', message: 'Plain.' }, '', [ 'name' ], W ).text, 'Plain.' );
} );

test( 'a refusal without words, a failed call and a timeout say the generic words', () => {
	assert.equal( logic.outcome( { ok: false, code: 'server_error', status: 0 }, '', [], W ).text, 'Something went wrong.' );
	assert.equal( logic.outcome( { ok: false, message: '' }, '', [], W ).text, 'Something went wrong.' );
	assert.equal( logic.outcome( null, '', [], W ).ok, false );
	assert.equal( logic.outcome( undefined, '', [], W ).text, 'Something went wrong.' );
	assert.equal( logic.outcome( 'x', '', [], {} ).text, '' );
} );

test( 'a connection that is not set up points at the Connections tab; a paused dashboard points back to the list', () => {
	assert.equal( logic.outcome( { ok: false, code: 'odoo_not_configured', message: 'Save your Odoo connection settings first.' }, '', [], W ).connections, true );
	assert.equal( logic.outcome( { ok: false, code: 'woocommerce_not_configured', message: 'm' }, '', [], W ).connections, true );
	assert.equal( logic.outcome( { ok: false, code: 'invalid_value', message: 'm' }, '', [], W ).connections, false );

	const paused = logic.outcome( { ok: false, code: 'dashboard_paused', message: 'This dashboard is paused.' }, '', [], W );
	assert.equal( paused.back, true );
	assert.equal( paused.connections, false );
	assert.equal( logic.outcome( { ok: false, code: 'server_error', message: 'm' }, '', [], W ).back, false );
} );

test( 'a lapsed login is known by its code', () => {
	assert.equal( logic.outcome( { ok: false, code: 'session', message: 'Please log in again.' }, '', [], W ).session, true );
	assert.equal( logic.outcome( { ok: false, code: 'server_error', message: 'm' }, '', [], W ).session, false );
} );

test( 'how a sync ended: a finished task says its own line, anything else is a message', () => {
	const words = { session: 'Please log in again.', resultLost: 'We could not follow this sync any more.' };
	const view = { state: 'done' };

	[ 'done', 'failed', 'skipped', 'cancelled' ].forEach( ( reason ) => {
		assert.deepEqual( logic.syncEnd( { reason, view }, false, words ), { kind: 'none', text: '' }, reason );
	} );
	assert.deepEqual( logic.syncEnd( null, false, words ), { kind: 'none', text: '' } );

	// A task that is unknown after a reload simply is not running; unknown right after a start is lost.
	assert.deepEqual( logic.syncEnd( { reason: 'unknown' }, true, words ), { kind: 'clear', text: '' } );
	assert.deepEqual( logic.syncEnd( { reason: 'unknown' }, false, words ), { kind: 'error', text: 'We could not follow this sync any more.' } );
	assert.deepEqual( logic.syncEnd( { reason: 'session' }, false, words ), { kind: 'error', text: 'Please log in again.' } );
	assert.deepEqual( logic.syncEnd( { reason: 'errors' }, false, words ), { kind: 'error', text: 'We could not follow this sync any more.' } );
	assert.deepEqual( logic.syncEnd( { reason: 'timeout' }, true, words ), { kind: 'error', text: 'We could not follow this sync any more.' } );
} );

const licenses = [
	{ id: 12, dashboards: [ { id: 41, name: 'Test shop', store: '12-test-shop' }, { id: 42, name: 'Other', store: '12-other' } ] },
	{ id: 13, dashboards: [ { id: 41, name: 'Same number elsewhere', store: '13-same-number-elsewhere' } ] },
];

test( 'a new store is found by licence and number, never by the number alone', () => {
	assert.equal( logic.findStore( licenses, 12, 41 ), '12-test-shop' );
	assert.equal( logic.findStore( licenses, 13, 41 ), '13-same-number-elsewhere' );
	assert.equal( logic.findStore( licenses, 12, 42 ), '12-other' );
	assert.equal( logic.findStore( licenses, 12, 99 ), '' );
	assert.equal( logic.findStore( licenses, 99, 41 ), '' );
	assert.equal( logic.findStore( null, 12, 41 ), '' );
	assert.equal( logic.findStore( [ { id: 12, dashboards: [ { id: 41 } ] } ], 12, 41 ), '', 'A row without an address is not an address.' );
} );

test( 'the classic list model gets each dashboards address and stays the classic model', () => {
	const summary = [
		{ id: 12, mode: 'owner', can_write: true, state: 'ready', limit: 5, used: 2, plan_label: 'Standard', dashboards: [ { id: 41, name: 'Test shop', enabled: true, store: '12-test-shop' }, { id: 42, name: 'Other', enabled: false, store: '12-other' } ] },
	];
	const model = logic.withStores( dashboards.viewModel( summary ), summary );

	assert.equal( model.groups.length, 1 );
	assert.deepEqual( model.groups[ 0 ].dashboards.map( ( d ) => d.store ), [ '12-test-shop', '12-other' ] );
	assert.equal( model.groups[ 0 ].dashboards[ 1 ].enabled, false );
	assert.equal( model.groups[ 0 ].dashboards[ 1 ].pauseLabel, dashboards.viewModel( summary ).groups[ 0 ].dashboards[ 1 ].pauseLabel );
	assert.equal( model.groups[ 0 ].countText, '2 of 5 dashboards' );
	assert.equal( model.showNew, true );
} );

test( 'a read in the background only renews the header when it is the same page', () => {
	const body = ( over = {}, tab = 'sync' ) => ( { data: { tab }, live: live( over ) } );
	const drawn = { store: '12-test-shop', tab: 'sync', dashboard: 41, facts: logic.facts( live() ) };

	assert.equal( logic.samePage( drawn, body() ), true );
	assert.equal( logic.samePage( drawn, body( {}, 'logs' ) ), false, 'Another tab is another page.' );
	assert.equal( logic.samePage( drawn, body( { store: '12-other', dashboard: 42 } ) ), false );
	assert.equal( logic.samePage( drawn, body( { dashboard: 99 } ) ), false );
	assert.equal( logic.samePage( drawn, body( { brand_sync: ! live().brand_sync } ) ), false, 'A changed plan fact draws the cards again.' );
	assert.equal( logic.samePage( drawn, body( { can_write: ! live().can_write } ) ), false );
	assert.equal( logic.samePage( null, body() ), false );
	assert.equal( logic.samePage( drawn, null ), false );
	assert.equal( logic.samePage( drawn, { live: {} } ), false );
} );

test( 'the reason a setting is off is not said twice when its help already says it', () => {
	assert.equal( logic.reasonShown( true, 'Requires a payment mapping.', 'Registers a payment. Requires a payment mapping.' ), false );
	assert.equal( logic.reasonShown( true, 'Requires a payment mapping.', 'Registers a payment.' ), true );
	assert.equal( logic.reasonShown( false, 'Requires a payment mapping.', '' ), false, 'A setting that is on has no reason.' );
	assert.equal( logic.reasonShown( true, '', 'Help.' ), false );
	assert.equal( logic.reasonShown( true, undefined, undefined ), false );
} );

test( 'a store opened from the list is named by its row', () => {
	const licenses = [ { id: 12, dashboards: [ { id: 41, name: 'Test shop', store: '12-test-shop' }, { id: 42, name: 'Other', store: '12-other' } ] } ];

	assert.equal( logic.storeName( licenses, '12-other' ), 'Other' );
	assert.equal( logic.storeName( licenses, '13-other' ), '' );
	assert.equal( logic.storeName( null, '12-other' ), '' );
} );

test( 'the settings are a tab of their own', () => {
	assert.equal( logic.parseRoute( 'odoowoo/12-test-shop/settings' ).tab, 'settings' );
	assert.equal( logic.routeOf( '12-shop', 'settings' ), 'odoowoo/12-shop/settings' );
} );
