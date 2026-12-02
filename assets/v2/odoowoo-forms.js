/* The cards of the Connections tab of the OdooWoo area: the WooCommerce connection, the WooCommerce settings, the Odoo connection, the
 * Odoo settings and the dashboard settings. Each card draws from ui.js and uses the classic card's own model (verify, save, transfer,
 * callbacks, dependencies), which talks to the portal's REST routes. The WooCommerce keys and the Odoo settings are each ONE object
 * for the page (env.woo, env.odoo): Django resets what a save leaves out, so a save always sends the whole object.
 */
( function () {
	'use strict';

	var ui = window.bsV2UI;
	var h = ui.h;
	var OW = window.bsV2OdooWoo;
	var logic = window.bsV2OdooWooLogic;
	var core = window.odoowoo;

	function say( env, key ) {
		return OW.say( env.d, key );
	}

	function str( v ) {
		return 'string' === typeof v ? v : '';
	}

	/* A field shows what is saved unless the customer is typing in it. */
	function show( input, value ) {
		if ( document.activeElement !== input ) {
			input.value = str( value );
		}
	}

	/* Reads the object once for every card of the page; a refusal is said on the card that asked. */
	function load( env, store, route, page ) {
		return store
			.ensure( function () {
				return core.api( 'GET', core.dashboardPath( env.cx, route ) );
			} )
			.then( function ( reply ) {
				if ( ! reply.ok ) {
					page.show( 'error', logic.outcome( reply, '', [], env.t ).text );
				}
				return reply;
			} );
	}

	function once( fn ) {
		var busy = false;
		return function () {
			if ( busy ) {
				return;
			}
			busy = true;
			fn().then(
				function () {
					busy = false;
				},
				function () {
					busy = false;
				}
			);
		};
	}

	// -- WooCommerce connection -------------------------------------------------------------------------------

	OW.panes[ 'woo-connection' ] = function ( card, env ) {
		var t = env.t;
		var s = env.woo;
		var C = core.wooConnection;
		var page = OW.host();
		var transferred = false;
		var url = ui.field( {
			label: t.storeUrl,
			name: 'woocommerce_url',
			type: 'url',
			placeholder: 'https://',
			hint: t.wooUrlHelp,
			spellcheck: false
		} );
		var key = ui.field( { label: t.consumerKey, name: 'consumer_key', hint: t.wooKeyHelp, spellcheck: false } );
		var secret = ui.field( {
			label: t.consumerSecret,
			name: 'consumer_secret',
			hint: t.wooSecretHelp,
			type: 'password',
			spellcheck: false,
			reveal: { show: t.show, hide: t.hide }
		} );
		var fields = { woocommerce_url: url, consumer_key: key, consumer_secret: secret };
		var saved = ui.status( 'ok', t.badgeSaved );
		var hooks = ui.status( 'ok', t.badgeWebhooks );
		var note = h( 'p', { class: 'v2-muted', role: 'status', hidden: true } );
		var saveOnce;
		var verify;
		var save;
		var transfer;

		secret.input.setAttribute( 'autocomplete', 'new-password' );

		function sync() {
			var v = s.get();
			var tr = C.transferState( v, s.dirty() );
			show( url.input, v.woocommerce_url );
			show( key.input, v.consumer_key );
			if ( 'string' !== typeof v.consumer_secret ) {
				secret.input.value = '';
			}
			secret.input.setAttribute( 'placeholder', core.secretState( v.has_consumer_secret ).placeholder );
			saved.hidden = ! ( true === v.has_consumer_secret && v.consumer_key );
			hooks.hidden = ! C.webhookBadge( transferred );
			transfer.disabled = ! env.perms.canWrite || ! tr.enabled;
			note.textContent = tr.reason;
			note.hidden = '' === tr.reason;
		}

		function typed() {
			s.patch( { woocommerce_url: url.input.value, consumer_key: key.input.value, consumer_secret: secret.input.value } );
		}

		[ url, key, secret ].forEach( function ( f ) {
			f.input.disabled = ! env.perms.canWrite;
			f.input.addEventListener( 'input', typed );
		} );

		verify = ui.button( {
			label: t.verify,
			tone: 'secondary',
			disabled: ! env.perms.canVerify,
			onClick: function () {
				return OW.run( env, {
					busy: t.verifying,
					success: t.wooVerified,
					host: page,
					fields: fields,
					run: function () {
						return C.verifyWoo( env.cx, s ).then( function ( out ) {
							sync();
							return out.reply;
						} );
					}
				} );
			}
		} );
		save = ui.button( { label: t.save, tone: 'primary', submit: true, disabled: ! env.perms.canWrite } );
		transfer = ui.button( {
			label: t.transfer,
			tone: 'secondary',
			disabled: true,
			onClick: function () {
				OW.run( env, {
					busy: t.transferring,
					success: t.badgeWebhooks,
					host: page,
					run: function () {
						return C.transferWebhooks( env.cx, s ).then( function ( out ) {
							transferred = out.transferred;
							sync();
							return out.reply || { ok: false, code: 'server_error', message: say( env, 'generic' ) };
						} );
					}
				} );
			}
		} );
		saveOnce = once( function () {
			return OW.run( env, {
				busy: say( env, 'saving' ),
				success: say( env, 'saved' ),
				host: page,
				fields: fields,
				run: function () {
					return C.saveWoo( env.cx, s ).then( function ( out ) {
						sync();
						return out.reply;
					} );
				}
			} );
		} );

		s.subscribe( sync );
		sync();
		if ( env.perms.canRead ) {
			load( env, s, 'woo-keys', page ).then( sync );
		}
		return OW.form(
			[
				url.node,
				key.node,
				secret.node,
				h( 'p', { class: 'v2-muted' }, [ t.wooVerifyHelp ] ),
				h( 'p', { class: 'v2-actions' }, [ saved, hooks ] ),
				OW.actions( [ verify, save, transfer ] ),
				note,
				h( 'p', { class: 'v2-muted' }, [ t.transferHelp ] ),
				page.node
			],
			saveOnce
		);
	};

	// -- WooCommerce settings ---------------------------------------------------------------------------------

	OW.panes[ 'woo-settings' ] = function ( card, env ) {
		var t = env.t;
		var s = env.woo;
		var C = core.wooSettings;
		var page = OW.host();
		var stock = ui.check( { label: t.enableStock, hint: t.stockHelp, name: 'enable_stock_update', disabled: ! env.perms.canWrite } );
		var close = ui.check( { label: t.closeOrders, hint: t.closeHelp, name: 'change_status_delivery', disabled: ! env.perms.canWrite } );
		var prefix = ui.field( { kind: 'select', label: t.orderPrefix, name: 'prefix', hint: t.prefixHelp, options: [] } );
		var fields = { enable_stock_update: stock, change_status_delivery: close, prefix: prefix };
		var partial = h( 'p', { class: 'v2-muted', role: 'status', hidden: true } );
		var built = '';
		var saveOnce;

		prefix.input.disabled = ! env.perms.canWrite;

		function sync() {
			var v = s.get();
			var odd = 'string' === typeof v.prefix && ! /^[A-Za-z]{2}$/.test( v.prefix ) ? v.prefix : '';
			var sig = JSON.stringify( [ v.used_prefixes, odd ] );
			if ( sig !== built ) {
				built = sig;
				OW.fillSelect( prefix.input, C.prefixOptions( v.used_prefixes, v.prefix ), '' );
			}
			prefix.input.value = 'string' === typeof v.prefix ? v.prefix.toUpperCase() : '';
			partial.textContent = C.prefixNote( v );
			partial.hidden = '' === partial.textContent;
			stock.input.checked = false !== v.enable_stock_update;
			close.input.checked = false !== v.change_status_delivery;
		}

		stock.input.addEventListener( 'change', function () {
			s.patch( { enable_stock_update: stock.input.checked } );
		} );
		close.input.addEventListener( 'change', function () {
			s.patch( { change_status_delivery: close.input.checked } );
		} );
		prefix.input.addEventListener( 'change', function () {
			s.patch( { prefix: prefix.input.value } );
		} );
		saveOnce = once( function () {
			return OW.run( env, {
				busy: say( env, 'saving' ),
				success: say( env, 'saved' ),
				host: page,
				fields: fields,
				run: function () {
					return C.saveSettings( env.cx, s ).then( function ( out ) {
						sync();
						return out.reply;
					} );
				}
			} );
		} );

		s.subscribe( sync );
		sync();
		if ( env.perms.canRead ) {
			load( env, s, 'woo-keys', page ).then( sync );
		}
		return OW.form(
			[
				stock.node,
				close.node,
				prefix.node,
				partial,
				OW.actions( [ ui.button( { label: t.save, tone: 'primary', submit: true, disabled: ! env.perms.canWrite } ) ] ),
				page.node
			],
			saveOnce
		);
	};

	// -- Odoo connection --------------------------------------------------------------------------------------

	OW.panes[ 'odoo-connection' ] = function ( card, env ) {
		var t = env.t;
		var s = env.odoo;
		var C = core.odooConnection;
		var page = OW.host();
		var url = ui.field( {
			label: t.odooUrl,
			name: 'odoo_url',
			type: 'url',
			placeholder: 'https://',
			hint: t.odooUrlHelp,
			spellcheck: false
		} );
		var db = ui.field( { label: t.database, name: 'odoo_db', hint: t.odooDbHelp, spellcheck: false } );
		var user = ui.field( { label: t.user, name: 'odoo_user', hint: t.odooUserHelp, spellcheck: false } );
		var pass = ui.field( {
			label: t.password,
			name: 'odoo_password',
			type: 'password',
			spellcheck: false,
			reveal: { show: t.show, hide: t.hide }
		} );
		var fields = { odoo_url: url, odoo_db: db, odoo_user: user, odoo_password: pass };
		var box = h( 'p', { role: 'status' } );
		var note = h( 'p', { class: 'v2-muted', role: 'status', hidden: true } );
		var callbacks;
		var saveOnce;

		pass.input.setAttribute( 'autocomplete', 'new-password' );

		function sync() {
			var v = s.get();
			var cb = C.callbackBox( v.has_middleware_api_key );
			var cs = C.callbackState( v, s.dirty(), env.perms.canWrite );
			show( url.input, v.odoo_url );
			show( db.input, v.odoo_db );
			show( user.input, v.odoo_user );
			if ( 'string' !== typeof v.odoo_password ) {
				pass.input.value = '';
			}
			pass.input.setAttribute( 'placeholder', core.secretState( v.has_odoo_password ).placeholder );
			box.textContent = s.isLoaded() ? cb.text : '';
			callbacks.disabled = ! cs.enabled;
			note.textContent = cs.reason;
			note.hidden = '' === cs.reason;
		}

		function typed() {
			s.patch( { odoo_url: url.input.value, odoo_db: db.input.value, odoo_user: user.input.value, odoo_password: pass.input.value } );
		}

		[ url, db, user, pass ].forEach( function ( f ) {
			f.input.disabled = ! env.perms.canWrite;
			f.input.addEventListener( 'input', typed );
		} );

		callbacks = ui.button( {
			label: t.setup,
			tone: 'secondary',
			disabled: true,
			onClick: function () {
				function go() {
					return OW.run( env, {
						busy: t.settingUp,
						success: t.callbackDone,
						host: page,
						run: function () {
							return C.setUpCallbacks( env.cx, s, function () {
								return Promise.resolve( true );
							} ).then( function ( out ) {
								sync();
								return out.reply;
							} );
						}
					} );
				}
				// A key is only replaced after a yes (each call mints a new one); a refusal for unsaved changes needs no question.
				if ( s.dirty() ) {
					go();
					return;
				}
				OW.confirm( env, { title: t.callbackConfirmTitle, body: t.callbackConfirmBody, confirm: t.callbackConfirm } ).then(
					function ( yes ) {
						if ( yes ) {
							go();
						}
					}
				);
			}
		} );
		saveOnce = once( function () {
			return OW.run( env, {
				busy: say( env, 'saving' ),
				success: say( env, 'saved' ),
				host: page,
				fields: fields,
				run: function () {
					return C.saveOdoo( env.cx, s ).then( function ( out ) {
						sync();
						return out.reply;
					} );
				}
			} );
		} );

		s.subscribe( sync );
		sync();
		if ( env.perms.canRead ) {
			load( env, s, 'odoo-settings', page ).then( sync );
		}
		return OW.form(
			[
				url.node,
				db.node,
				user.node,
				pass.node,
				h( 'p', { class: 'v2-muted' }, [ t.verifyHelp ] ),
				OW.actions( [
					ui.button( {
						label: t.verify,
						tone: 'secondary',
						disabled: ! env.perms.canVerify,
						onClick: function () {
							return OW.run( env, {
								busy: t.verifying,
								success: function ( reply ) {
									return core.verifyView( reply ).message;
								},
								host: page,
								fields: fields,
								run: function () {
									return C.verifyOdoo( env.cx, s ).then( function ( out ) {
										return out.reply;
									} );
								}
							} );
						}
					} ),
					ui.button( { label: t.save, tone: 'primary', submit: true, disabled: ! env.perms.canWrite } )
				] ),
				h( 'div', {}, [ box, callbacks, note, h( 'p', { class: 'v2-muted' }, [ t.callbackHelp ] ) ] ),
				page.node
			],
			saveOnce
		);
	};

	// -- Odoo settings ----------------------------------------------------------------------------------------

	OW.panes[ 'odoo-settings' ] = function ( card, env ) {
		var t = env.t;
		var s = env.odoo;
		var C = core.odooSettings;
		var page = OW.host();
		var can = env.perms.canWrite;
		var spec = env.d.fields || [];
		var rows = {};
		var fields = {};
		var items = [];
		var facts = { hasPayment: undefined, hasTax: undefined, hasPrice: undefined };
		var checker;
		var pricelist = null;
		var built = '';
		var load_ = null;
		var form_;
		var saveOnce;

		function label( name ) {
			return t[ 'label_' + name ] || '';
		}

		function help( name ) {
			return t[ 'help_' + name ] || '';
		}

		spec.forEach( function ( f ) {
			var field;
			var reason = null;
			var node;
			if ( 'check' === f.kind ) {
				field = ui.check( { label: label( f.name ), hint: help( f.name ), name: f.name, disabled: ! can } );
				reason = h( 'p', { class: 'v2-muted v2-field__hint', hidden: true } );
				node = h( 'div', {}, [ field.node, reason ] );
				field.input.addEventListener( 'change', function () {
					var patch = {};
					patch[ f.name ] = field.input.checked;
					s.patch( patch );
				} );
			} else if ( 'select' === f.kind ) {
				field = ui.field( {
					kind: 'select',
					label: label( f.name ),
					name: f.name,
					hint: help( f.name ),
					options: f.options.map( function ( o ) {
						return { value: o[ 0 ], label: t[ o[ 1 ] ] || o[ 0 ] };
					} )
				} );
				field.input.disabled = ! can;
				field.input.addEventListener( 'input', function () {
					var patch = {};
					patch[ f.name ] = field.input.value;
					s.patch( patch );
				} );
				node = field.node;
			} else if ( 'pricelist' === f.kind ) {
				field = ui.field( { kind: 'select', label: label( f.name ), name: f.name, hint: help( f.name ), options: [] } );
				field.input.disabled = ! can;
				pricelist = field;
				field.input.addEventListener( 'change', function () {
					C.choosePricelist( s, field.input.value, items );
				} );
				load_ = ui.button( {
					label: t.loadPricelists,
					tone: 'secondary',
					disabled: ! can,
					onClick: function () {
						var done = OW.run( env, {
							busy: t.loadingPricelists,
							success: t.pricelistsLoaded,
							host: page,
							run: function () {
								return C.loadPricelists( env.cx ).then( function ( out ) {
									if ( out.ok ) {
										items = out.items;
										built = '';
										sync();
										return out.reply;
									}
									return out.reply;
								} );
							}
						} );
						return done;
					}
				} );
				node = h( 'div', {}, [ field.node, h( 'div', { class: 'v2-actions' }, [ load_ ] ) ] );
			} else {
				field = ui.field( { label: label( f.name ), name: f.name, hint: help( f.name ), spellcheck: false } );
				field.input.disabled = ! can;
				field.input.addEventListener( 'input', function () {
					var patch = {};
					patch[ f.name ] = field.input.value;
					s.patch( patch );
				} );
				node = field.node;
			}
			fields[ f.name ] = field;
			rows[ f.name ] = { node: node, reason: reason, spec: f, field: field };
		} );

		function sync() {
			var v = s.get();
			var d = C.computeDeps( v, facts );
			var options;
			var sig;
			spec.forEach( function ( f ) {
				var row = rows[ f.name ];
				var off;
				if ( 'check' === f.kind ) {
					off = undefined !== d.disabled[ f.name ];
					row.field.input.checked = ! off && true === v[ f.name ];
					row.field.input.disabled = ! can || off;
					// The help of some settings already ends with the same sentence: it is then not said twice.
					row.reason.textContent = off ? d.disabled[ f.name ] : '';
					row.reason.hidden = ! logic.reasonShown( off, d.disabled[ f.name ], help( f.name ) );
					row.node.hidden = d.hidden.indexOf( f.name ) >= 0;
				} else if ( 'select' === f.kind ) {
					row.field.input.value = 'string' === typeof v[ f.name ] ? v[ f.name ] : row.field.input.options[ 0 ].value;
				} else if ( 'text' === f.kind ) {
					show( row.field.input, v[ f.name ] );
				}
			} );
			if ( pricelist ) {
				options = C.pricelistOptions( v, items );
				sig = JSON.stringify( options );
				if ( sig !== built ) {
					built = sig;
					OW.fillSelect( pricelist.input, options, '' );
				}
				pricelist.input.value =
					Number.isInteger( v.odoo_order_pricelist_id ) && v.odoo_order_pricelist_id > 0
						? String( v.odoo_order_pricelist_id )
						: '';
			}
			save.disabled = ! C.canSave( s, can );
		}

		var save = ui.button( { label: t.save, tone: 'primary', submit: true, disabled: true } );

		saveOnce = once( function () {
			return OW.run( env, {
				busy: say( env, 'saving' ),
				success: say( env, 'saved' ),
				host: page,
				fields: fields,
				run: function () {
					return C.saveSettings( env.cx, s, checker.facts() ).then( function ( out ) {
						sync();
						return out.reply;
					} );
				}
			} );
		} );

		/* The fields under the heading of their group, the folded group behind its heading; a field without a group stands first. */
		function grouped() {
			var out = [];
			var left = spec.slice();
			( env.d.groups || [] ).forEach( function ( g ) {
				var own = [];
				left = left.filter( function ( f ) {
					if ( f.group === g.slug ) {
						own.push( rows[ f.name ].node );
						return false;
					}
					return true;
				} );
				if ( own.length ) {
					out.push(
						g.folded
							? h( 'div', { class: 'v2-group' }, [ ui.disclosure( g.title, h( 'div', {}, own ) ) ] )
							: ui.group( g.title, own )
					);
				}
			} );
			return left
				.map( function ( f ) {
					return rows[ f.name ].node;
				} )
				.concat( out );
		}

		checker = C.createChecker( env.cx, function ( now ) {
			facts = now;
			sync();
		} );
		s.subscribe( sync );
		sync();
		if ( env.perms.canRead ) {
			load( env, s, 'odoo-settings', page ).then( sync );
			checker.refresh();
		}
		// A mapping saved elsewhere on the page changes what is switched on; the facts are read again.
		document.addEventListener( core.mapping.EVENT, function () {
			checker.refresh();
		} );
		form_ = OW.form( grouped().concat( [ OW.actions( [ save ] ), page.node ] ), saveOnce );
		return form_;
	};

	// -- Dashboard settings -----------------------------------------------------------------------------------

	OW.panes[ 'dashboard-settings' ] = function ( card, env ) {
		var t = env.t;
		var page = OW.host();
		var detail = env.live.detail && env.live.detail.data ? env.live.detail.data : {};
		var saved = true === detail.show_gift_cards;
		var gift = ui.check( {
			label: t.enableGiftCards,
			hint: t.giftCardsHelp,
			name: 'show_gift_cards',
			checked: saved,
			disabled: ! env.perms.canWrite
		} );
		var saveOnce = once( function () {
			return OW.run( env, {
				busy: say( env, 'saving' ),
				success: say( env, 'saved' ),
				host: page,
				fields: { show_gift_cards: gift },
				run: function () {
					return core.dashboardSettings.saveGiftTab( env.cx, gift.input.checked );
				},
				after: function ( out, reply ) {
					if ( out.ok && reply.data ) {
						saved = true === reply.data.show_gift_cards;
						gift.input.checked = saved;
						// The Gift cards tab shows or goes away: the header and the tab bar are read again, this card stays.
						env.ctx.reload();
					} else {
						gift.input.checked = saved;
					}
				}
			} );
		} );
		return OW.form(
			[
				gift.node,
				OW.actions( [ ui.button( { label: t.save, tone: 'primary', submit: true, disabled: ! env.perms.canWrite } ) ] ),
				page.node
			],
			saveOnce
		);
	};
} )();
