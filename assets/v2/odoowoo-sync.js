/* The Sync tab (manual sync with the progress of its task) and the Logs tab (the order syncs, newest first) of the OdooWoo area. The
 * classic cards' models do the work: manualSync (what a sync sends, the task poll) and syncLogs (what a row shows, with the log text
 * made safe). A sync that is running is found again when the tab is opened (the portal remembers the task), so progress never starts over.
 */
( function () {
	'use strict';

	var ui = window.bsV2UI;
	var h = ui.h;
	var OW = window.bsV2OdooWoo;
	var logic = window.bsV2OdooWooLogic;
	var core = window.odoowoo;

	// -- manual sync ------------------------------------------------------------------------------------------

	OW.panes[ 'manual-sync' ] = function ( card, env ) {
		var t = env.t;
		var w = env.w;
		var M = core.manualSync;
		var page = OW.host();
		var result = h( 'div', { role: 'status', 'aria-live': 'polite' } );
		var items = h( 'div', {} );
		var write = env.perms.canWrite;
		var brands = false !== env.live.brand_sync;
		var running = false;
		var buttons = [];
		var root = h( 'div', {} );

		var products = ui.field( {
			label: w.lblProducts,
			name: 'product_ids',
			placeholder: w.phProducts,
			hint: w.helpProducts,
			inputmode: 'numeric'
		} );
		var orders = ui.field( {
			label: w.lblOrders,
			name: 'order_ids',
			placeholder: w.phOrders,
			hint: w.helpOrders,
			inputmode: 'numeric'
		} );
		var from = ui.field( { label: w.lblFrom, name: 'from', type: 'date' } );
		var to = ui.field( { label: w.lblTo, name: 'to', type: 'date' } );
		// The server names the dates' refusal from_date; it is shown under the first date.
		var fields = { product_ids: products, order_ids: orders, from_date: from };

		[ products, orders, from, to ].forEach( function ( f ) {
			f.input.disabled = ! write;
		} );

		function enable() {
			buttons.forEach( function ( b ) {
				b.node.disabled = ! write || running || ( 'brands' === b.kind && ! brands );
			} );
		}

		function input() {
			return { productIds: products.input.value, orderIds: orders.input.value, from: from.input.value, to: to.input.value };
		}

		function btn( kind, label ) {
			var node = ui.button( {
				label: label,
				tone: 'secondary',
				disabled: ! write,
				onClick: function () {
					begin( kind );
				}
			} );
			node.setAttribute( 'data-kind', kind );
			buttons.push( { kind: kind, node: node } );
			return node;
		}

		function onUpdate( v ) {
			var done = 'running' !== v.state;
			var tone = 'done' === v.state ? ( v.text === t.taskCompletedIssues ? 'warn' : 'ok' ) : 'failed' === v.state ? 'error' : 'info';
			ui.clear( result );
			if ( ! done ) {
				result.appendChild( ui.stat( { label: v.label, value: v.text, percent: v.indeterminate ? null : v.percent, tone: null } ) );
				return;
			}
			result.appendChild( ui.notice( tone, core.tasks.line( v ) ) );
			ui.clear( items );
			var list = M.resultItems( v ).slice( 0, 100 );
			if ( list.length ) {
				items.appendChild(
					ui.disclosure(
						t.itemsHeading,
						h(
							'ul',
							{ class: 'v2-list' },
							list.map( function ( i ) {
								return h( 'li', {}, [ i.label + ( '' !== i.text ? ': ' + i.text : '' ) ] );
							} )
						)
					)
				);
			}
		}

		function finished( out, resumed ) {
			var end = logic.syncEnd( out, resumed, t );
			running = false;
			enable();
			if ( 'clear' === end.kind ) {
				ui.clear( result );
			} else if ( 'error' === end.kind ) {
				ui.clear( result );
				page.show( 'error', end.text );
			} else if ( out && 'done' === out.reason ) {
				ui.toast( out.view ? out.view.text : t.taskCompleted, 'ok', env.ctx.shell.ok );
			}
		}

		function follow( taskId, resumed ) {
			return M.follow( env.cx, taskId, { el: root, onUpdate: onUpdate } ).then( function ( out ) {
				finished( out, resumed );
			} );
		}

		function begin( kind ) {
			var started = null;
			if ( running || ! write ) {
				return;
			}
			running = true;
			enable();
			ui.clear( result );
			ui.clear( items );
			OW.run( env, {
				busy: t.syncing,
				success: M.runningText( kind ),
				host: page,
				fields: fields,
				run: function () {
					return M.start( env.cx, kind, input() ).then( function ( out ) {
						if ( out.ok ) {
							started = out;
							return { ok: true };
						}
						return out.reply;
					} );
				},
				after: function ( out ) {
					if ( ! out.ok || ! started ) {
						running = false;
						enable();
						return;
					}
					onUpdate( core.tasks.view( { state: 'running', current: 0, total: 0 } ) );
					follow( started.taskId, false );
				}
			} );
		}

		function help( text ) {
			return h( 'p', { class: 'v2-muted' }, [ text ] );
		}

		function section( title, nodes ) {
			return ui.group( title, nodes );
		}

		var brandNote = h( 'p', { class: 'v2-muted', hidden: brands }, [ t.brandsNotInPlan ] );
		var brandBtn = btn( 'brands', w.btnBrands );
		brandBtn.hidden = ! brands;

		root.appendChild( section( w.secBrands, [ brandNote, OW.actions( [ brandBtn ] ), help( w.helpBrands ) ] ) );
		root.appendChild(
			section( w.secCategories, [ OW.actions( [ btn( 'categories', w.btnCategories ) ] ), help( w.helpCategories ) ] )
		);
		root.appendChild(
			section( w.secProducts, [
				products.node,
				OW.actions( [ btn( 'products', w.btnProducts ) ] ),
				help( w.helpBtnProducts ),
				OW.actions( [ btn( 'stock', w.btnStock ) ] ),
				help( w.helpBtnStock ),
				OW.actions( [ btn( 'prices', w.btnPrices ) ] ),
				help( w.helpBtnPrices ),
				OW.actions( [ btn( 'barcodes', w.btnBarcodes ) ] ),
				help( w.helpBtnBarcodes )
			] )
		);
		root.appendChild(
			section( w.secOrders, [
				orders.node,
				h( 'div', { style: 'display: flex; flex-wrap: wrap; gap: var(--v2-space-4)' }, [ from.node, to.node ] ),
				help( w.helpDates ),
				OW.actions( [ btn( 'orders', w.btnOrders ) ] ),
				help( w.helpBtnOrders )
			] )
		);
		root.appendChild( page.node );
		root.appendChild( result );
		root.appendChild( items );
		enable();

		// A sync that is running (this tab was left and opened again, or the page reloaded) is followed, not started over. The poll
		// ends by itself when its element has left the page, so it starts once the tab is on screen.
		if ( env.perms.canRead ) {
			running = true;
			enable();
			window.setTimeout( function () {
				if ( ! root.isConnected ) {
					return;
				}
				M.resume( env.cx, {
					el: root,
					onUpdate: onUpdate,
					onTask: function ( task ) {
						var text = M.runningText( task.kind );
						if ( text ) {
							page.show( 'info', text );
						}
					}
				} ).then(
					function ( out ) {
						if ( page.node.querySelector( '.is-info' ) ) {
							page.clear();
						}
						finished( out, true );
					},
					function () {
						running = false;
						enable();
					}
				);
			}, 0 );
		}
		return root;
	};

	// -- sync logs --------------------------------------------------------------------------------------------

	function tone( raw ) {
		var r = String( raw ).toLowerCase();
		if ( 'success' === r ) {
			return 'ok';
		}
		if ( 'failed' === r || 'error' === r ) {
			return 'bad';
		}
		return 'warning' === r ? 'busy' : 'off';
	}

	OW.panes[ 'sync-logs' ] = function ( card, env ) {
		var t = env.t;
		var L = core.syncLogs;
		var page = OW.host();
		var list = h( 'div', {} );
		var seq = 0;
		var refresh;

		function draw( entries ) {
			var rows = entries.map( function ( item ) {
				return L.rowView( item );
			} );
			ui.clear( list );
			if ( ! rows.length ) {
				list.appendChild( ui.empty( t.empty ) );
				return;
			}
			list.appendChild(
				ui.table( {
					label: card.title,
					columns: [
						{
							key: 'woo',
							label: t.wooRef.replace( /\s*%s\s*/, '' ),
							node: function ( v ) {
								return core.fill( t.wooRef, v.woo );
							}
						},
						{ key: 'odoo', label: t.odooRef.replace( /\s*%s\s*/, '' ) },
						{
							key: 'badge',
							label: '',
							sr: '',
							node: function ( v ) {
								var el = ui.status( tone( v.raw ), v.badge );
								if ( v.raw ) {
									el.setAttribute( 'title', v.raw );
								}
								return el;
							}
						},
						{
							key: 'time',
							label: '',
							sr: t.refreshed,
							node: function ( v ) {
								var el = h( 'time', {}, [ v.time ] );
								if ( v.at ) {
									el.setAttribute( 'datetime', v.at );
								}
								return el;
							}
						},
						{
							key: 'log',
							label: '',
							sr: t.logLabel,
							node: function ( v ) {
								return v.hasLog ? ui.disclosure( t.logLabel, h( 'pre', { class: 'v2-code' }, [ v.log ] ) ) : '';
							}
						}
					],
					rows: rows
				} )
			);
		}

		function read( announce ) {
			var mine = ++seq;
			page.clear();
			return L.load( env.cx ).then( function ( out ) {
				if ( mine !== seq || ! list.isConnected ) {
					return;
				}
				if ( ! out.ok ) {
					page.show( 'error', logic.outcome( out.reply, '', [], env.t ).text );
					return;
				}
				draw( out.items );
				if ( announce && out.items.length ) {
					ui.toast( t.refreshed, 'ok', env.ctx.shell.ok );
				}
			} );
		}

		refresh = ui.button( {
			label: t.refresh,
			tone: 'secondary',
			disabled: ! env.perms.canRead,
			onClick: function () {
				return read( true );
			}
		} );
		list.appendChild( ui.skeleton( 3 ) );
		if ( env.perms.canRead ) {
			read( false );
		}
		return h( 'div', {}, [
			h( 'p', { class: 'v2-muted' }, [ t.logsIntro ] ),
			h( 'div', { class: 'v2-toolbar' }, [ refresh ] ),
			page.node,
			list
		] );
	};
} )();
