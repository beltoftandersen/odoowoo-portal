/* The Gift cards tab of the OdooWoo area: how a gift card sale and its redemption are booked, and the release of expired cards. The
 * fields come from the portal (the order and the words of the classic form); the classic card's model reads the settings, offers the
 * taxes, journals and accounts Django stored (Django checks every id against them) and saves the whole object.
 */
( function () {
	'use strict';

	var ui = window.bsV2UI;
	var h = ui.h;
	var OW = window.bsV2OdooWoo;
	var core = window.odoowoo;

	function id( v ) {
		return Number.isInteger( v ) && v > 0 ? String( v ) : '';
	}

	function lines( items ) {
		return h(
			'ul',
			{ class: 'v2-list' },
			( items || [] ).map( function ( i ) {
				return h( 'li', {}, [ i ] );
			} )
		);
	}

	OW.panes[ 'gift-cards' ] = function ( card, env ) {
		var G = core.giftCards;
		var w = env.w;
		var t = env.t;
		var can = env.perms.canWrite;
		var store = G.createStore();
		var page = OW.host();
		var lists = { taxes: [], journals: [], accounts: [] };
		var spec = env.d.fields || [];
		var fields = {};
		var built = {};
		var nodes = [];
		var expiry = [];
		var save;
		var loadBtn;
		var saveBusy = false;

		function fill( name, options, wanted ) {
			var key = JSON.stringify( options );
			if ( built[ name ] !== key ) {
				built[ name ] = key;
				OW.fillSelect( fields[ name ].input, options, wanted );
			}
			fields[ name ].input.value = wanted;
		}

		function patchOf( name, value ) {
			var patch = {};
			patch[ name ] = value;
			store.patch( patch );
		}

		spec.forEach( function ( f ) {
			var field;
			var node;
			if ( 'check' === f.kind ) {
				field = ui.check( { label: w[ f.label ], hint: f.help ? w[ f.help ] : '', name: f.name, disabled: ! can } );
				field.input.addEventListener( 'change', function () {
					patchOf( f.name, field.input.checked );
				} );
			} else if ( 'fixed' === f.kind ) {
				field = ui.field( {
					kind: 'select',
					label: w[ f.label ],
					name: f.name,
					hint: w[ f.help ],
					options: [ { value: '', label: w.vatNone } ]
				} );
				field.input.disabled = true;
			} else if ( 'select' === f.kind ) {
				field = ui.field( { kind: 'select', label: w[ f.label ], name: f.name, hint: w[ f.help ], options: [] } );
				field.input.disabled = ! can;
				field.input.addEventListener( 'change', function () {
					var v = field.input.value;
					if ( 'sale_tax_id' === f.name ) {
						G.chooseTax( store, v, lists.taxes );
					} else if ( 'redeem_journal_id' === f.name ) {
						G.chooseJournal( store, 'redeem', v, lists.journals );
					} else if ( 'expiry_journal_id' === f.name ) {
						G.chooseJournal( store, 'expiry', v, lists.journals );
					} else {
						G.chooseAccount( store, f.name, v );
					}
				} );
			} else {
				field = ui.field( { label: w[ f.label ], name: f.name, hint: w[ f.help ], placeholder: f.placeholder, spellcheck: false } );
				field.input.disabled = ! can;
				field.input.addEventListener( 'input', function () {
					patchOf( f.name, field.input.value );
				} );
			}
			fields[ f.name ] = field;
			( 'expiry' === f.group ? expiry : nodes ).push( field.node );
		} );

		function sync() {
			var s = store.get();
			spec.forEach( function ( f ) {
				var field = fields[ f.name ];
				if ( 'check' === f.kind ) {
					field.input.checked = true === s[ f.name ];
				} else if ( 'text' === f.kind ) {
					if ( document.activeElement !== field.input ) {
						field.input.value = null === s[ f.name ] || undefined === s[ f.name ] ? '' : String( s[ f.name ] );
					}
				}
			} );
			fill( 'sale_tax_id', G.taxOptions( lists.taxes, s ), id( s.sale_tax_id ) );
			fill(
				'redeem_journal_id',
				G.journalOptions( lists.journals, s.redeem_journal_id, s.redeem_journal_name ),
				id( s.redeem_journal_id )
			);
			fill(
				'expiry_journal_id',
				G.journalOptions( lists.journals, s.expiry_journal_id, s.expiry_journal_name ),
				id( s.expiry_journal_id )
			);
			[ 'expiry_debit_account_id', 'expiry_credit_account_id' ].forEach( function ( name ) {
				fill( name, G.accountOptions( lists.accounts, s[ name ] ), id( s[ name ] ) );
			} );
			save.disabled = ! can || ! store.complete();
		}

		loadBtn = ui.button( {
			label: w.loadLists,
			tone: 'secondary',
			disabled: ! can || ! env.perms.canRead,
			onClick: function () {
				var loaded = null;
				return OW.run( env, {
					busy: t.loadingLists,
					success: t.listsLoaded,
					host: page,
					run: function () {
						return G.loadLists( env.cx ).then( function ( out ) {
							loaded = out;
							return out.ok ? { ok: true } : out.reply;
						} );
					},
					after: function ( out ) {
						if ( out.ok && loaded ) {
							lists = { taxes: loaded.taxes, journals: loaded.journals, accounts: loaded.accounts };
							sync();
						}
					}
				} );
			}
		} );
		save = ui.button( { label: w.save, tone: 'primary', submit: true, disabled: true } );

		store.subscribe( sync );
		sync();
		if ( env.perms.canRead ) {
			G.ensureLoaded( env.cx, store ).then( function ( reply ) {
				if ( ! reply.ok ) {
					page.show( 'error', window.bsV2OdooWooLogic.outcome( reply, '', [], env.t ).text );
				}
				sync();
			} );
			G.readStored( env.cx ).then( function ( out ) {
				if ( out.ok ) {
					lists = { taxes: out.taxes, journals: out.journals, accounts: out.accounts };
					sync();
				}
			} );
		}

		function submit() {
			if ( saveBusy ) {
				return;
			}
			saveBusy = true;
			OW.run( env, {
				busy: OW.say( env.d, 'saving' ),
				success: OW.say( env.d, 'saved' ),
				host: page,
				fields: fields,
				run: function () {
					return G.saveSettings( env.cx, store );
				},
				after: function () {
					saveBusy = false;
					sync();
				}
			} );
		}

		return OW.form(
			[
				h( 'p', {}, [ w.intro ] ),
				h( 'p', { class: 'v2-strong' }, [ w.noteHead ] ),
				lines( w.note ),
				OW.actions( [ loadBtn ] ),
				h( 'p', { class: 'v2-muted' }, [ w.hLoadLists ] ),
				h( 'div', {}, nodes ),
				h( 'div', { class: 'v2-details' }, [
					h( 'h4', { class: 'v2-strong' }, [ w.expiryLegend ] ),
					h( 'p', {}, [ w.expiryIntro ] ),
					h( 'p', { class: 'v2-strong' }, [ w.expiryNoteHead ] ),
					lines( w.expiryNote ),
					h( 'div', {}, expiry )
				] ),
				OW.actions( [ save ] ),
				page.node
			],
			submit
		);
	};
} )();
