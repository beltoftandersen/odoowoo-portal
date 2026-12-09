/* The OdooWoo area of the v2 dashboard: the list of stores, and one store with its tabs. It draws with the components of ui.js and
 * decides with odoowoo-logic.js. What a card reads and writes goes through the portal's own REST routes by the classic scripts (core.js
 * and the card-*.js models, loaded before this file), the same routes the classic cards use; no route here is new.
 *
 * The view answer holds the words, the tab list, the editor configs (cached) and the state of the licence, the dashboard and the
 * lists (live). The data of a card is read by the browser, live, when its tab is drawn: keys, settings, mappings, gift card settings, logs.
 * Every text is put in with textContent (ui.js). The tab scripts (odoowoo-forms.js, -mappings.js, -sync.js) add the cards to OW.panes.
 */
( function () {
	'use strict';

	var ui = window.bsV2UI;
	var h = ui.h;
	var logic = window.bsV2OdooWooLogic;
	var core = window.odoowoo;
	var OW = { panes: {} };
	var drawn = null;

	function say( d, key ) {
		return d && d.t && 'string' === typeof d.t[ key ] ? d.t[ key ] : '';
	}

	/* The classic scripts read their words, the REST root and the nonce from window.odoowooPortal. */
	function setup( d, ctx ) {
		window.odoowooPortal = {
			rest: d.api.rest,
			nonce: ctx.holder && ctx.holder.nonce ? ctx.holder.nonce : '',
			nonceUrl: d.api.nonceUrl,
			i18n: d.t || {}
		};
	}

	/* A place on a card for the last answer: one notice, replaced by the next. */
	function host() {
		var node = h( 'div', { class: 'ow-status' } );
		return {
			node: node,
			clear: function () {
				ui.clear( node );
			},
			show: function ( tone, text, actions ) {
				ui.clear( node );
				node.appendChild( ui.notice( tone, text, actions ) );
			}
		};
	}

	function link( ctx, route, label ) {
		return h( 'a', { href: ctx.routeUrl( route ), 'data-v2': true }, [ label ] );
	}

	/* The one way an action is run (the same for every card). A toast says it is working; the call is made; then the answer is read by the
	 * decisions of the logic file: a success is a toast with the words of the success, a refusal goes to the field it names or, without a
	 * field, to the card's notice (with a link to the Connections tab when the connection is not set up, and back to the list when the
	 * dashboard is paused). A call that fails to come back says so in the same place. Resolves the outcome.
	 *   o.busy, o.success   the words (success may be a function of the reply); o.run  function () -> Promise of the reply ({ ok, code, message, field });
	 *   o.fields            { name: field } of the form (ui.field results), for the refusal that names one;
	 *   o.host              the card's notice place; o.after ( outcome, reply ) is called when the call is over. */
	function run( env, o ) {
		var fields = o.fields || {};
		var toast = ui.toast( o.busy || say( env.d, 'saving' ), 'busy', env.ctx.shell.ok );
		Object.keys( fields ).forEach( function ( name ) {
			fields[ name ].error( '' );
		} );
		if ( o.host ) {
			o.host.clear();
		}
		return Promise.resolve()
			.then( o.run )
			.catch( function () {
				return { ok: false, code: 'server_error', message: say( env.d, 'generic' ) };
			} )
			.then( function ( reply ) {
				var success = 'function' === typeof o.success ? o.success( reply ) : o.success;
				var out = logic.outcome( reply, success || say( env.d, 'saved' ), Object.keys( fields ), env.d.t );
				var actions = [];
				if ( out.ok ) {
					toast.done( out.text );
				} else {
					toast.close();
					if ( out.field ) {
						fields[ out.field ].error( out.message );
					} else if ( o.host ) {
						if ( out.connections ) {
							actions.push( link( env.ctx, logic.routeOf( env.store, 'connections' ), say( env.d, 'goToConnections' ) ) );
						}
						if ( out.back ) {
							actions.push( link( env.ctx, 'odoowoo', say( env.d, 'backToList' ) || env.d.back ) );
						}
						o.host.show( 'error', out.text, actions );
					}
				}
				if ( o.after ) {
					o.after( out, reply );
				}
				return out;
			} );
	}

	/* A question to answer before something that cannot be undone is done: resolves true for the confirm, false for anything else. */
	function confirm( env, o ) {
		return new Promise( function ( resolve ) {
			var dialog = ui.modal( {
				title: o.title,
				body: h( 'p', {}, [ o.body ] ),
				submit: o.confirm,
				cancel: say( env.d, 'cancel' ),
				tone: o.tone || 'primary',
				onSubmit: function ( close ) {
					resolve( true );
					close();
				}
			} );
			dialog.addEventListener( 'close', function () {
				resolve( false );
			} );
		} );
	}

	/* The buttons of a form: a line of actions. */
	function actions( nodes ) {
		return h( 'div', { class: 'v2-actions' }, nodes );
	}

	function form( children, onSubmit ) {
		var el = h( 'form', { novalidate: true }, children );
		el.addEventListener( 'submit', function ( event ) {
			event.preventDefault();
			onSubmit();
		} );
		return el;
	}

	/* Fills a select with options [{ value, label, disabled }] and picks one. */
	function fillSelect( select, options, value ) {
		ui.clear( select );
		options.forEach( function ( o ) {
			select.appendChild( h( 'option', { value: o.value, disabled: o.disabled ? true : null }, [ o.label ] ) );
		} );
		select.value = value;
	}

	OW.fillSelect = fillSelect;
	OW.say = say;
	OW.host = host;
	OW.link = link;
	OW.run = run;
	OW.confirm = confirm;
	OW.actions = actions;
	OW.form = form;
	OW.setup = setup;
	window.bsV2OdooWoo = OW;

	// -- the list of stores -----------------------------------------------------------------------------------

	function listEnv( body, ctx ) {
		return { d: body.data, live: body.live, ctx: ctx };
	}

	function createDialog( env, model, button ) {
		var d = env.d;
		var name = ui.field( { label: say( d, 'nameLabel' ), maxlength: 255 } );
		var plan = null;
		var body = h( 'div', {} );
		if ( model.needSelect ) {
			plan = ui.field( {
				kind: 'select',
				label: say( d, 'planLabel' ),
				options: model.newOptions.map( function ( o ) {
					return { value: String( o.id ), label: o.plan };
				} ),
				value: String( model.newOptions[ 0 ].id )
			} );
			body.appendChild( plan.node );
		}
		body.appendChild( name.node );
		ui.modal( {
			title: say( d, 'newTitle' ),
			body: body,
			submit: say( d, 'create' ),
			cancel: say( d, 'cancel' ),
			returnFocus: button,
			onSubmit: function ( close ) {
				var license = plan ? Number( plan.input.value ) : model.newOptions[ 0 ].id;
				name.error( '' );
				return core.create( license, name.input.value ).then( function ( reply ) {
					var out = logic.outcome( reply, '', [ 'name' ], d.t );
					if ( ! out.ok ) {
						name.error( out.message );
						return;
					}
					close();
					// The new store has its address once the list is read again.
					return core.api( 'GET', 'licenses' ).then( function ( list ) {
						var store = list.ok ? logic.findStore( list.data, license, reply.id ) : '';
						if ( store ) {
							env.ctx.navigate( logic.routeOf( store, 'connections' ), true );
						} else {
							ui.toast( say( d, 'saved' ), 'ok', env.ctx.shell.ok );
							env.ctx.reload();
						}
					} );
				} );
			}
		} );
	}

	function listRow( env, group, row, page ) {
		var d = env.d;
		var when = core.formatCreated( row.created_at, document.documentElement.getAttribute( 'lang' ) || undefined );
		var open = row.store
			? h( 'a', { href: env.ctx.routeUrl( logic.routeOf( row.store, 'connections' ) ), 'data-v2': true }, [ row.name ] )
			: row.name;
		var buttons = [];
		var pause;
		var remove;
		function failed( reply ) {
			page.show( 'error', logic.outcome( reply, '', [], d.t ).text );
		}
		if ( row.store ) {
			buttons.push(
				ui.button( {
					label: say( d, 'open' ),
					tone: 'primary',
					small: true,
					href: env.ctx.routeUrl( logic.routeOf( row.store, 'connections' ) )
				} )
			);
			buttons[ 0 ].setAttribute( 'data-v2', '' );
			buttons[ 0 ].setAttribute( 'aria-label', core.fill( say( d, 'openNamed' ), row.name ) );
		}
		pause = ui.button( {
			label: row.pauseLabel,
			tone: 'secondary',
			small: true,
			disabled: ! row.canPause,
			onClick: function () {
				page.clear();
				return core.setEnabled( group.id, row.id, ! row.enabled ).then( function ( reply ) {
					if ( reply.ok ) {
						ui.toast( say( d, 'saved' ), 'ok', env.ctx.shell.ok );
						return env.ctx.reload();
					}
					failed( reply );
				} );
			}
		} );
		pause.setAttribute( 'aria-label', core.fill( say( d, row.enabled ? 'pauseNamed' : 'enableNamed' ), row.name ) );
		buttons.push( pause );
		if ( row.canDelete ) {
			remove = ui.dangerButton( {
				label: say( d, 'delete' ),
				small: true,
				text: core.deleteText( row.name ),
				confirmLabel: say( d, 'delete' ),
				t: { cancel: say( d, 'cancel' ) },
				onConfirm: function () {
					page.clear();
					return core.remove( group.id, row.id ).then( function ( reply ) {
						if ( reply.ok ) {
							ui.toast( say( d, 'saved' ), 'ok', env.ctx.shell.ok );
							return env.ctx.reload();
						}
						failed( reply );
					} );
				}
			} );
			remove.querySelector( 'button' ).setAttribute( 'aria-label', core.fill( say( d, 'deleteNamed' ), row.name ) );
			buttons.push( remove );
		}
		return {
			name: open,
			state: ui.status( row.enabled ? 'ok' : 'off', row.stateText ),
			created: when ? core.fill( say( d, 'created' ), when ) : '',
			actions: h( 'span', { class: 'v2-row-actions' }, buttons )
		};
	}

	function renderList( body, ctx ) {
		var env = listEnv( body, ctx );
		var d = body.data;
		setup( d, ctx ); // The classic model reads its words from it, so it comes before the model is built.
		var model = logic.withStores( core.viewModel( body.live.licenses ), body.live.licenses );
		var page = host();
		var wrap = h( 'div', {} );
		var anyDisabled = model.groups.some( function ( g ) {
			return 'disabled' === g.newState;
		} );
		var add = null;
		drawn = null;
		if ( model.showNew || anyDisabled ) {
			add = ui.button( {
				label: say( d, 'newDashboard' ),
				tone: 'primary',
				disabled: ! model.showNew,
				onClick: function ( btn ) {
					createDialog( env, model, btn );
				}
			} );
		}
		wrap.appendChild( ui.pageHeader( { title: d.title, actions: add ? [ add ] : [] } ) );
		wrap.appendChild( page.node );
		if ( model.upsell ) {
			wrap.appendChild( ui.empty( model.upsellText ) );
		}
		model.groups.forEach( function ( group ) {
			var parts = [];
			if ( group.notice ) {
				parts.push( ui.notice( 'info', group.notice ) );
			}
			if ( group.error ) {
				parts.push( ui.notice( 'error', group.error ) );
			}
			if ( group.limitNote ) {
				parts.push( ui.notice( 'warn', group.limitNote ) );
			}
			if ( group.emptyText ) {
				parts.push( ui.empty( group.emptyText ) );
			}
			if ( group.dashboards.length ) {
				parts.push(
					ui.table( {
						label: group.plan,
						cls: 'v2-table--servers',
						columns: [
							{
								label: say( d, 'nameLabel' ),
								width: 'wide',
								node: function ( row ) {
									return h( 'span', { class: 'v2-cell-name' }, [
										h( 'span', { class: 'v2-cell-line' }, [ row.name, row.state ] ),
										row.created ? h( 'span', {}, [ row.created ] ) : null
									] );
								}
							},
							{ key: 'actions', label: '', align: 'end', sr: '' }
						],
						rows: group.dashboards.map( function ( row ) {
							return listRow( env, group, row, page );
						} )
					} )
				);
			}
			wrap.appendChild( ui.section( group.plan, h( 'div', {}, parts ), group.countText ) );
		} );
		return wrap;
	}

	// -- one store --------------------------------------------------------------------------------------------

	function makeEnv( body, ctx, route ) {
		var live = body.live;
		var parsed = logic.parseRoute( route ) || { store: '' };
		return {
			d: body.data,
			live: live,
			ctx: ctx,
			t: body.data.t,
			w: body.data.w || {},
			perms: logic.perms( live ),
			cx: { licenseId: live.license ? live.license.id : 0, dashboardId: live.dashboard },
			store: live.store || parsed.store,
			tab: body.data.tab,
			woo: core.makeWooKeysStore(),
			odoo: core.makeOdooSettingsStore()
		};
	}

	function renameDialog( env, name, button ) {
		var d = env.d;
		var field = ui.field( { label: say( d, 'nameLabel' ), value: name, maxlength: 255 } );
		ui.modal( {
			title: say( d, 'rename' ),
			body: field.node,
			submit: say( d, 'save' ),
			cancel: say( d, 'cancel' ),
			returnFocus: button,
			onSubmit: function ( close ) {
				field.error( '' );
				return core.rename( env.cx.licenseId, env.cx.dashboardId, field.input.value, {} ).then( function ( reply ) {
					var out = logic.outcome( reply, say( d, 'saved' ), [ 'name' ], d.t );
					if ( ! out.ok ) {
						field.error( out.message );
						return;
					}
					close();
					ui.toast( out.text, 'ok', env.ctx.shell.ok );
					return env.ctx.reload();
				} );
			}
		} );
	}

	function header( env, state ) {
		var d = env.d;
		var live = env.live;
		var actionsList = [];
		var rename;
		if ( 'ok' === state.kind && env.perms.canWrite ) {
			rename = ui.button( {
				label: say( d, 'rename' ),
				tone: 'secondary',
				onClick: function ( btn ) {
					renameDialog( env, state.name, btn );
				}
			} );
			actionsList.push( rename );
		}
		var top = ui.pageHeader( {
			back: { href: env.ctx.routeUrl( 'odoowoo' ), label: d.back, v2: true },
			title: 'ok' === state.kind ? state.name : d.back,
			status: 'ok' === state.kind ? ui.status( state.enabled ? 'ok' : 'off', say( d, state.enabled ? 'active' : 'paused' ) ) : null,
			meta: [ live.license && live.license.plan ? live.license.plan : '' ],
			actions: actionsList
		} );
		// The plan's own words when it is paused (reads work, nothing can be changed).
		return h( 'div', {}, [ top, 'ok' === state.kind && live.notice ? ui.notice( 'info', live.notice ) : null ] );
	}

	function tabs( env ) {
		var list = logic.visibleTabs( env.d.tabs, env.live ).map( function ( tab ) {
			return { slug: tab.slug, title: tab.title, href: env.ctx.routeUrl( logic.routeOf( env.store, tab.slug ) ) };
		} );
		return ui.tabBar( env.d.label, list, env.tab, function ( slug ) {
			env.ctx.navigate( logic.routeOf( env.store, slug ), true );
		} );
	}

	/* What stands in the place of a store the page cannot show: the plan's own notice, the not found words, or the dashboard's refusal with a retry. */
	function unavailable( env, state ) {
		var d = env.d;
		var back = link( env.ctx, 'odoowoo', d.back );
		var retry;
		if ( 'notice' === state.kind ) {
			return ui.notice( 'info', state.message || say( d, 'headerError' ), [ back ] );
		}
		if ( 'missing' === state.kind || state.notFound ) {
			return ui.notice( 'warn', d.notFound, [ back ] );
		}
		retry = ui.button( {
			label: env.ctx.shell.retry,
			tone: 'secondary',
			onClick: function () {
				return env.ctx.reload();
			}
		} );
		return ui.notice( 'error', state.message || say( d, 'generic' ), [ retry, back ] );
	}

	function pane( env ) {
		var box = h( 'div', { class: 'v2-pane v2-pane--boxed', id: 'v2-pane', role: 'tabpanel', 'aria-labelledby': 'v2-tab-' + env.tab, tabindex: '-1' } );
		env.d.cards.forEach( function ( card ) {
			var make = card.config ? OW.panes.mapping : OW.panes[ card.name ];
			var node = make ? make( card, env ) : null;
			if ( node ) {
				box.appendChild( ui.section( card.title, node ) );
			}
		} );
		return box;
	}

	function renderStore( body, ctx, route ) {
		setup( body.data, ctx );
		var env = makeEnv( body, ctx, route );
		var state = logic.pageState( body.live );
		var gate = 'ok' === state.kind ? logic.tabGate( env.tab, body.live ) : '';
		var wrap = h( 'div', {} );
		var tabHost = h( 'div', { class: 'ow-tabs' } );
		setup( body.data, ctx );
		drawn = { store: body.live.store, tab: env.tab, dashboard: body.live.dashboard, facts: logic.facts( body.live ) };
		wrap.appendChild( h( 'div', { class: 'ow-header' }, [ header( env, state ) ] ) );
		if ( 'ok' !== state.kind ) {
			drawn = null;
			wrap.appendChild( unavailable( env, state ) );
			return wrap;
		}
		if ( gate ) {
			// The Gift cards address of a store that has the tab off goes to the first tab, as the classic area does.
			wrap.appendChild( ui.skeleton( 3 ) );
			window.setTimeout( function () {
				var to = logic.routeOf( env.store, gate );
				try {
					window.history.replaceState( null, '', ctx.routeUrl( to ) );
				} catch ( e ) {
					// The address stays; the page is drawn all the same.
				}
				ctx.navigate( to, false );
			}, 0 );
			return wrap;
		}
		tabHost.appendChild( tabs( env ) );
		wrap.appendChild( tabHost );
		wrap.appendChild( pane( env ) );
		return wrap;
	}

	/* A read in the background of the page that is on screen renews only the header and the tab bar: the cards, which the customer may
	 * be typing in, are left as they are. */
	function partial( body, ctx, view ) {
		var state;
		var env;
		var head = view.querySelector( '.ow-header' );
		var tabHost = view.querySelector( '.ow-tabs' );
		if ( 'odoowoo-store' !== body.name || ! head || ! tabHost || ! logic.samePage( drawn, body ) ) {
			return false;
		}
		state = logic.pageState( body.live );
		if ( 'ok' !== state.kind || logic.tabGate( body.data.tab, body.live ) ) {
			return false;
		}
		env = makeEnv( body, ctx, ctx.route );
		setup( body.data, ctx );
		ui.clear( head );
		head.appendChild( header( env, state ) );
		ui.clear( tabHost );
		tabHost.appendChild( tabs( env ) );
		return true;
	}

	ui.view( {
		segment: 'odoowoo',
		names: [ 'odoowoo', 'odoowoo-store' ],
		title: function ( body, words ) {
			var state;
			if ( 'odoowoo-store' === body.name ) {
				state = logic.pageState( body.live );
				return 'ok' === state.kind && state.name ? state.name : words.ow_title;
			}
			return words.ow_title;
		},
		render: function ( body, ctx, route ) {
			return 'odoowoo-store' === body.name ? renderStore( body, ctx, route ) : renderList( body, ctx );
		},
		partial: partial,
		wait: function () {
			return 0;
		},
		/* The page while it is read. The list: its heading. A store: the back link, the tabs and the titles of the tab's cards (the
		 * same for every store, from the last answer), and the name and state when the customer is already in this store. */
		frame: function ( route, ctx, known, on ) {
			var parsed = logic.parseRoute( route );
			var d = known( 'odoowoo-store' );
			var here;
			var state;
			var name = '';
			if ( ! parsed ) {
				return null;
			}
			if ( 'list' === parsed.kind ) {
				return ui.frame( { title: ctx.shell.ow_list, sections: [ null ] } );
			}
			if ( ! d || ! d.tabs ) {
				return ui.frame( {
					back: { href: ctx.routeUrl( 'odoowoo' ), label: ctx.shell.ow_list, v2: true },
					tabs: 4,
					sections: [ null, null ]
				} );
			}
			here = on && 'odoowoo-store' === on.name && on.live && on.live.store === parsed.store ? on.live : null;
			state = here ? logic.pageState( here ) : null;
			// Opened from the list: the row that was clicked already says the store's name.
			if ( ! state && on && 'odoowoo' === on.name && on.live ) {
				name = logic.storeName( on.live.licenses, parsed.store );
			}
			return ui.frame( {
				back: { href: ctx.routeUrl( 'odoowoo' ), label: d.back, v2: true },
				title: state && 'ok' === state.kind ? state.name : name,
				status:
					state && 'ok' === state.kind
						? ui.status( state.enabled ? 'ok' : 'off', say( d, state.enabled ? 'active' : 'paused' ) )
						: null,
				meta: here && here.license && here.license.plan ? [ here.license.plan ] : null,
				tabs: {
					label: d.label,
					list: logic.visibleTabs( d.tabs, here || {} ).map( function ( tab ) {
						return { slug: tab.slug, title: tab.title, href: ctx.routeUrl( logic.routeOf( parsed.store, tab.slug ) ) };
					} ),
					active: parsed.tab,
					onSelect: function ( slug ) {
						ctx.navigate( logic.routeOf( parsed.store, slug ), true );
					}
				},
				sections: d.outline && Array.isArray( d.outline[ parsed.tab ] ) ? d.outline[ parsed.tab ] : [ null, null ]
			} );
		}
	} );
} )();
