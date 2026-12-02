/* The six mapping editors of the Mappings tab of the OdooWoo area (payment, tax, price, stock, order route, order pricelist). One drawing
 * for all of them, from the editor config the portal prints for each card (route, columns, loaders). The model (rows, choices, checks,
 * the body of a save) is the classic editor's own (mapping-editor.js); the list is saved whole, as Django replaces the stored rows.
 */
( function () {
	'use strict';

	var ui = window.bsV2UI;
	var h = ui.h;
	var OW = window.bsV2OdooWoo;
	var core = window.odoowoo;

	OW.panes.mapping = function ( card, env ) {
		var config = card.config;
		var M = core.mapping;
		var t = env.t;
		var model = M.createModel( config );
		var perms = { canWrite: env.perms.canWrite, canRead: env.perms.canRead };
		var page = OW.host();
		var box = h( 'div', {} );
		var uid = ui.uid( 'ow-map' );
		var marks = [];
		var reading = true;
		var busyLoader = {};
		var saving = false;
		// A refusal that is marked on the rows is said under the rows; the card's notice is for the rest.
		var quiet = {
			clear: page.clear,
			show: function ( tone, text, actions ) {
				if ( ! marks.length ) {
					page.show( tone, text, actions );
				}
			}
		};

		function clearMarks() {
			marks = [];
			box.querySelectorAll( '[aria-invalid]' ).forEach( function ( n ) {
				n.removeAttribute( 'aria-invalid' );
				n.removeAttribute( 'aria-describedby' );
			} );
			box.querySelectorAll( '.ow-marks' ).forEach( function ( n ) {
				n.parentNode.removeChild( n );
			} );
		}

		function cell( col, i, row ) {
			var label = M.rowLabel( col.label, i );
			var off = ! perms.canWrite;
			var el;
			var linked;
			if ( ! model.shown( i, col.key ) ) {
				return '';
			}
			if ( 'select' === col.type ) {
				el = ui.control( {
					kind: 'select',
					label: label,
					value: null === row[ col.key ] || undefined === row[ col.key ] ? '' : String( row[ col.key ] ),
					options: [ { value: '', label: t.choose } ].concat( model.options( i, col.key ) ),
					disabled: off,
					onChange: function ( v ) {
						model.setValue( i, col.key, v );
						clearMarks();
						render();
					}
				} );
			} else if ( 'checkbox' === col.type ) {
				el = ui.control( {
					kind: 'checkbox',
					label: label,
					value: true === row[ col.key ],
					disabled: off,
					onChange: function ( v ) {
						model.setValue( i, col.key, true === v );
						clearMarks();
						render();
					}
				} );
			} else {
				el = ui.control( {
					type: 'number' === col.type ? 'number' : 'text',
					label: label,
					value: null === row[ col.key ] || undefined === row[ col.key ] ? '' : String( row[ col.key ] ),
					maxlength: col.maxLength,
					disabled: off,
					onChange: function ( v ) {
						model.setValue( i, col.key, v );
						clearMarks();
					}
				} );
			}
			el.setAttribute( 'data-row', String( i ) );
			el.setAttribute( 'data-key', col.key );
			if (
				marks.some( function ( m ) {
					return m.key === col.key && ( m.row === i || -1 === m.row );
				} )
			) {
				el.setAttribute( 'aria-invalid', 'true' );
				linked = M.describedBy( marks, uid, i, col.key );
				if ( linked.length ) {
					el.setAttribute( 'aria-describedby', linked.join( ' ' ) );
				}
			}
			return el;
		}

		function loaderButton( loader, index ) {
			return ui.button( {
				label: loader.label,
				tone: 'secondary',
				disabled: ! M.loaderEnabled( loader, perms ) || true === busyLoader[ index ],
				onClick: function () {
					var last = null;
					busyLoader[ index ] = true;
					return OW.run( env, {
						busy: t.loading,
						success: function () {
							return last ? last.message : t.loadedOk;
						},
						host: page,
						run: function () {
							return core.api( loader.method, core.dashboardPath( env.cx, loader.route ) ).then( function ( reply ) {
								last = model.applyLoader( index, reply );
								// A list that came back empty is not a success: the words of the loader say what to do.
								if ( 'empty' === last.kind ) {
									return { ok: false, code: 'empty_list', message: last.message };
								}
								return reply;
							} );
						},
						after: function () {
							busyLoader[ index ] = false;
							render();
						}
					} );
				}
			} );
		}

		function marksList() {
			var list = marks.filter( function ( m ) {
				return m.message;
			} );
			if ( ! list.length ) {
				return null;
			}
			return h(
				'ul',
				{ class: 'v2-list ow-marks', role: 'alert' },
				list.map( function ( m, n ) {
					return h( 'li', { id: uid + '-err-' + n }, [ m.message ] );
				} )
			);
		}

		function save() {
			if ( saving ) {
				return;
			}
			saving = true;
			OW.run( env, {
				busy: OW.say( env.d, 'saving' ),
				success: OW.say( env.d, 'saved' ),
				host: quiet,
				run: function () {
					return M.saveList( env.cx, model, function ( route ) {
						document.dispatchEvent( new window.CustomEvent( M.EVENT, { detail: { route: route } } ) );
					} ).then( function ( res ) {
						var target;
						marks = [];
						if ( res.errors ) {
							marks = res.errors.map( function ( x ) {
								return { row: x.row, key: x.key, message: x.message };
							} );
							return { ok: false, code: 'invalid_value', message: t.fixErrors };
						}
						if ( ! res.reply.ok ) {
							target = M.refusalTarget( config, res.reply );
							if ( target.key && ! core.notConfigured( res.reply ) ) {
								marks = [ { row: -1, key: target.key, message: target.message } ];
							}
						}
						return res.reply;
					} );
				},
				after: function () {
					saving = false;
					render();
				}
			} );
		}

		function render() {
			var active = document.activeElement && box.contains( document.activeElement ) ? document.activeElement : null;
			var focus =
				active && active.getAttribute( 'data-key' )
					? [ active.getAttribute( 'data-row' ), active.getAttribute( 'data-key' ) ]
					: null;
			var rows = model.rows();
			var shown = config.columns.filter( function ( col ) {
				return rows.some( function ( r, i ) {
					return model.shown( i, col.key );
				} );
			} );
			var add;
			var submit;
			var list = marksList();
			var again;
			ui.clear( box );
			if ( config.intro ) {
				box.appendChild( h( 'p', { class: 'v2-muted' }, [ config.intro ] ) );
			}
			if ( config.loaders && config.loaders.length ) {
				box.appendChild( h( 'div', { class: 'v2-toolbar' }, config.loaders.map( loaderButton ) ) );
			}
			config.columns.forEach( function ( col ) {
				if ( col.hint ) {
					box.appendChild( h( 'p', { class: 'v2-muted' }, [ col.label + ': ' + col.hint ] ) );
				}
			} );
			if ( reading ) {
				box.appendChild( h( 'p', { class: 'v2-muted', role: 'status' }, [ t.listLoading ] ) );
			} else if ( ! rows.length ) {
				box.appendChild( ui.empty( model.isLoaded() ? t.noRows : '' ) );
			} else {
				box.appendChild(
					ui.table( {
						label: card.title,
						columns: shown
							.map( function ( col ) {
								return {
									key: col.key,
									label: col.label,
									node: function ( r ) {
										return cell( col, r.i, rows[ r.i ] );
									}
								};
							} )
							.concat( [
								{
									key: 'remove',
									label: '',
									sr: t.removeRow,
									align: 'end',
									node: function ( r ) {
										var btn = ui.button( {
											label: t.removeRow,
											tone: 'secondary',
											small: true,
											disabled: ! M.canEdit( model, perms ),
											onClick: function () {
												model.removeRow( r.i );
												marks = [];
												render();
												( box.querySelector( '[data-action="add"]' ) || box ).focus();
											}
										} );
										btn.setAttribute( 'aria-label', t.removeRowN.replace( /%s/g, String( r.i + 1 ) ) );
										return btn;
									}
								}
							] ),
						rows: rows.map( function ( r, i ) {
							return { i: i };
						} )
					} )
				);
			}
			if ( list ) {
				box.appendChild( list );
			}
			add = ui.button( {
				label: t.addRow,
				tone: 'secondary',
				disabled: ! M.canEdit( model, perms ),
				onClick: function () {
					var i = model.addRow();
					marks = [];
					render();
					( box.querySelector( '[data-row="' + i + '"]' ) || box ).focus();
				}
			} );
			add.setAttribute( 'data-action', 'add' );
			submit = ui.button( { label: t.save, tone: 'primary', submit: true, disabled: ! M.canSave( model, perms ) } );
			box.appendChild( OW.actions( [ add, submit ] ) );
			if ( focus ) {
				again = box.querySelector( '[data-row="' + focus[ 0 ] + '"][data-key="' + focus[ 1 ] + '"]' );
				if ( again ) {
					again.focus();
				}
			}
		}

		render();
		if ( env.perms.canRead ) {
			M.readAll( env.cx, model ).then( function ( out ) {
				reading = false;
				if ( ! out.ok ) {
					page.show( 'error', window.bsV2OdooWooLogic.outcome( out.reply, '', [], env.t ).text );
				}
				render();
			} );
		} else {
			reading = false;
			render();
		}
		return OW.form( [ box, page.node ], save );
	};
} )();
