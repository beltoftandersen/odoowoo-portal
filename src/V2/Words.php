<?php
/**
 * The words of the OdooWoo area of the v2 dashboard: the classic ones.
 *
 * @package OdooWooPortal
 */

namespace OdooWooPortal\V2;

use OdooWooPortal\Cards\Mappings;
use OdooWooPortal\Cards\Registry;
use OdooWooPortal\Cards\Renderer;
use OdooWooPortal\Tabs;

defined( 'ABSPATH' ) || exit;

/**
 * Nothing here is new text. The strings the classic scripts read come from the same functions the classic cards use (Registry,
 * Mappings, Renderer::core_strings()), merged in the order the classic page merges them (core, the dashboard header, the cards of
 * the tab). The labels the classic templates print are the same literals, so a translation of the classic page is a translation of this one.
 */
final class Words {

	/**
	 * The cards of a tab in the order of the classic page.
	 *
	 * @param string $tab Tab slug.
	 * @return array<int, string>
	 */
	public static function cards( string $tab ): array {
		$tab = self::valid_tab( $tab );

		// The classic first tab holds the two connections and the three settings cards: here they are two tabs.
		if ( 'connections' === $tab || 'settings' === $tab ) {
			$want = 'connections' === $tab;

			return array_values( array_filter( Tabs::cards( 'connections' ), static fn( string $card ): bool => $want === str_ends_with( $card, '-connection' ) ) );
		}

		return Tabs::cards( $tab );
	}

	/**
	 * The tabs of a store in the v2 dashboard: the classic ones, with the settings cards of the classic first tab as a tab of their own
	 * (a long page of thirty settings below the two connections is hard to read). slug => title, in order.
	 *
	 * @return array<string, string>
	 */
	public static function tab_titles(): array {
		$out = array();

		foreach ( Tabs::titles() as $slug => $title ) {
			$out[ $slug ] = $title;

			if ( 'connections' === $slug ) {
				$out['settings'] = __( 'Settings', 'odoowoo-portal' );
			}
		}

		return $out;
	}

	/**
	 * The tab when it is one of the store's, otherwise the first.
	 *
	 * @param string $tab Requested tab.
	 */
	public static function valid_tab( string $tab ): string {
		return array_key_exists( $tab, self::tab_titles() ) ? $tab : 'connections';
	}

	/**
	 * What the classic scripts read through window.odoowooPortal.i18n on this tab: core, the header card, then each card's strings.
	 *
	 * @param string $tab Tab slug.
	 * @return array<string, string>
	 */
	public static function i18n( string $tab ): array {
		// The two tabs made of the classic first tab keep all of its words: its cards share some (the connection a setting needs).
		$cards = in_array( self::valid_tab( $tab ), array( 'connections', 'settings' ), true ) ? Tabs::cards( 'connections' ) : self::cards( $tab );

		return self::merged( array_merge( array( 'dashboard-header' ), $cards ) );
	}

	/**
	 * The core strings, then the strings of the named cards, later ones over earlier (the classic merge).
	 *
	 * @param array<int, string> $names Card names.
	 * @return array<string, string>
	 */
	public static function merged( array $names ): array {
		$cards = Registry::cards();
		$out   = Renderer::core_strings();

		foreach ( $names as $name ) {
			foreach ( (array) ( $cards[ $name ]['strings'] ?? array() ) as $key => $value ) {
				if ( is_string( $key ) && is_string( $value ) ) {
					$out[ $key ] = $value;
				}
			}
		}

		return $out;
	}

	/**
	 * The title of a card (the classic card's heading).
	 *
	 * @param string $card Card name.
	 */
	public static function title( string $card ): string {
		$cards = Registry::cards();

		return (string) ( $cards[ $card ]['title'] ?? '' );
	}

	/**
	 * The cards of a tab as the browser draws them: name, title and, for a mapping card, the same editor config the classic card prints.
	 *
	 * @param string $tab Tab slug.
	 * @return array<int, array<string, mixed>>
	 */
	public static function card_list( string $tab ): array {
		$out = array();

		foreach ( self::cards( $tab ) as $name ) {
			$card = array(
				'name'  => $name,
				'title' => self::title( $name ),
			);

			if ( Mappings::is_card( $name ) ) {
				$card['config'] = Mappings::config( $name );
			}

			$out[] = $card;
		}

		return $out;
	}

	/**
	 * The labels the classic manual sync template prints.
	 *
	 * @return array<string, string>
	 */
	public static function sync(): array {
		return array(
			'secBrands'      => __( 'Brands', 'odoowoo-portal' ),
			'btnBrands'      => __( 'Sync brands', 'odoowoo-portal' ),
			'helpBrands'     => __( 'Copies the brands of your WooCommerce store to Odoo, by name. A brand that already exists in Odoo is left as it is. Needs Sync brands to Odoo to be on, and the product brand module in Odoo.', 'odoowoo-portal' ),
			'secCategories'  => __( 'Categories', 'odoowoo-portal' ),
			'btnCategories'  => __( 'Sync categories', 'odoowoo-portal' ),
			'helpCategories' => __( 'Copies the categories of your WooCommerce store to Odoo, with their parents. A category that already exists in Odoo, with the same name and parent, is left as it is and counted as skipped. Needs Sync categories to Odoo to be on.', 'odoowoo-portal' ),
			'secProducts'    => __( 'Products, stock, prices and barcodes', 'odoowoo-portal' ),
			'lblProducts'    => __( 'Product ids, separated by commas', 'odoowoo-portal' ),
			'phProducts'     => __( 'Example: 123, 456, 789', 'odoowoo-portal' ),
			'helpProducts'   => __( 'WooCommerce product ids. Leave empty to sync all products. The ids apply to products, stock, prices and barcodes.', 'odoowoo-portal' ),
			'btnProducts'    => __( 'Sync products', 'odoowoo-portal' ),
			'helpBtnProducts' => __( 'Copies WooCommerce products to Odoo, matched by SKU. A new SKU creates the product in Odoo, an existing one is updated. Name, category, tags, image and brand follow the Odoo settings, and the price and barcode are not written while Odoo controls them.', 'odoowoo-portal' ),
			'btnStock'       => __( 'Sync stock', 'odoowoo-portal' ),
			'helpBtnStock'   => __( 'Copies stock from Odoo to WooCommerce, matched by SKU. It overwrites the WooCommerce stock quantity, using your stock mappings, or the Quantity setting if there are none. Products that are not in Odoo are left as they are.', 'odoowoo-portal' ),
			'btnPrices'      => __( 'Sync prices', 'odoowoo-portal' ),
			'helpBtnPrices'  => __( 'Copies prices from Odoo to WooCommerce, matched by SKU, as set in your price mappings. It overwrites the mapped WooCommerce price fields. Needs Let Odoo control prices in WooCommerce to be on, and at least one price mapping.', 'odoowoo-portal' ),
			'btnBarcodes'    => __( 'Sync barcodes', 'odoowoo-portal' ),
			'helpBtnBarcodes' => __( 'Copies barcodes from Odoo to the GTIN, UPC, EAN or ISBN field of WooCommerce, matched by SKU. A product without a barcode in Odoo is left as it is. Needs Let Odoo control barcodes in WooCommerce to be on.', 'odoowoo-portal' ),
			'secOrders'      => __( 'Orders', 'odoowoo-portal' ),
			'lblOrders'      => __( 'Order ids, separated by commas', 'odoowoo-portal' ),
			'phOrders'       => __( 'Example: 1051, 1052', 'odoowoo-portal' ),
			'helpOrders'     => __( 'Or choose a start and end date. Order ids win when both are given.', 'odoowoo-portal' ),
			'lblFrom'        => __( 'From', 'odoowoo-portal' ),
			'lblTo'          => __( 'To', 'odoowoo-portal' ),
			'helpDates'      => __( 'Both dates are included. They are calendar days in your store\'s time zone.', 'odoowoo-portal' ),
			'btnOrders'      => __( 'Sync orders', 'odoowoo-portal' ),
			'helpBtnOrders'  => __( 'Copies WooCommerce orders to Odoo. An order that already exists in Odoo, a cancelled order and an order that has not reached the status set in Capture order at status are skipped and not changed. Processing and Completed orders also get an invoice, and a payment when auto payments are on.', 'odoowoo-portal' ),
		);
	}


	/**
	 * The fields of the Odoo settings card in the order of the classic template: name and kind (check, select, pricelist, text). The
	 * label and the help of each are the strings label_<name> and help_<name> of the card; a select's options are opt* strings.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function odoo_settings_fields(): array {
		$fields = array();
		$groups = array(
			'payments'   => array( 'enable_auto_payment', 'enable_auto_payment_cn', 'enable_set_invoice_status', 'enable_invoice_push' ),
			'deliveries' => array( 'enable_reset_all_deliveries', 'enable_set_deliveries_to_waiting', 'enable_auto_complete_deliveries' ),
			'orders'     => array( 'capture_stage', 'confirm_pending_orders', 'price_includes_tax', 'order_incl_tax', 'odoo_order_pricelist_id' ),
			'products'   => array( 'enable_brand_sync', 'enable_category_sync', 'enable_product_name_sync', 'enable_tag_sync', 'enable_image_sync', 'enable_price_sync', 'enable_barcode_sync', 'quantity_settings' ),
			'advanced'   => array( 'stock_sku_meta_keys', 'stock_units_meta_keys', 'vat_meta_keys', 'line_text_meta_key', 'fee_quantity_meta_key', 'fee_price_meta_key', 'fee_uom_name', 'fee_rounding_name', 'credit_payment_ref', 'partner_lang_meta_key' ),
		);
		$special = array(
			'capture_stage'           => array(
				'kind'    => 'select',
				'options' => array( array( 'pending', 'optPending' ), array( 'on_hold', 'optOnHold' ), array( 'processing', 'optProcessing' ), array( 'completed', 'optCompleted' ) ),
			),
			'quantity_settings'       => array(
				'kind'    => 'select',
				'options' => array( array( 'on_hand', 'optOnHand' ), array( 'forecast', 'optForecast' ), array( 'available', 'optAvailable' ) ),
			),
			'odoo_order_pricelist_id' => array( 'kind' => 'pricelist' ),
		);

		foreach ( $groups as $group => $names ) {
			foreach ( $names as $name ) {
				$fields[] = array( 'name' => $name, 'group' => $group ) + ( $special[ $name ] ?? array( 'kind' => 'advanced' === $group ? 'text' : 'check' ) );
			}
		}

		return $fields;
	}

	/**
	 * The groups of the Odoo settings form in the order they are shown, each with its heading. The last one is folded.
	 *
	 * @return array<int, array{slug: string, title: string, folded: bool}>
	 */
	public static function odoo_settings_groups(): array {
		return array(
			array( 'slug' => 'payments', 'title' => __( 'Payments and invoices', 'odoowoo-portal' ), 'folded' => false ),
			array( 'slug' => 'deliveries', 'title' => __( 'Deliveries', 'odoowoo-portal' ), 'folded' => false ),
			array( 'slug' => 'orders', 'title' => __( 'Orders and prices', 'odoowoo-portal' ), 'folded' => false ),
			array( 'slug' => 'products', 'title' => __( 'Product sync', 'odoowoo-portal' ), 'folded' => false ),
			array( 'slug' => 'advanced', 'title' => __( 'Order and invoice fields', 'odoowoo-portal' ), 'folded' => true ),
		);
	}

	/**
	 * The fields of the gift cards form in the order of the classic template. kind: check, select, text, fixed (the disabled VAT choice).
	 * label and help are keys of gift_words(); placeholder is the example the classic field shows (not a translated word).
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function gift_fields(): array {
		return array(
			array( 'name' => 'enabled', 'kind' => 'check', 'label' => 'lEnabled', 'help' => 'hEnabled' ),
			array( 'name' => 'sale_tax_id', 'kind' => 'select', 'label' => 'lSaleTax', 'help' => 'hSaleTax' ),
			array( 'name' => 'redeem_journal_id', 'kind' => 'select', 'label' => 'lRedeemJournal', 'help' => 'hRedeemJournal' ),
			array( 'name' => 'sale_line_meta_key', 'kind' => 'text', 'label' => 'lSaleLine', 'help' => 'hSaleLine', 'placeholder' => '_bgcw_amount' ),
			array( 'name' => 'sale_product_codes', 'kind' => 'text', 'label' => 'lProductCodes', 'help' => 'hProductCodes', 'placeholder' => 'GC-100, GC-250' ),
			array( 'name' => 'redeem_order_meta_key', 'kind' => 'text', 'label' => 'lRedeemMeta', 'help' => 'hRedeemMeta', 'placeholder' => '_bgcw_deducted_amounts' ),
			array( 'name' => 'card_api_path', 'kind' => 'text', 'label' => 'lCardApi', 'help' => 'hCardApi', 'placeholder' => 'wc-bgcw/v1/gift-cards/code/' ),
			array( 'name' => 'paid_flag_field', 'kind' => 'text', 'label' => 'lPaidFlag', 'help' => 'hPaidFlag', 'placeholder' => 'is_paid' ),
			array( 'name' => 'enable_expiry_sweep', 'kind' => 'check', 'label' => 'lSweep', 'group' => 'expiry' ),
			array( 'name' => 'expiry_debit_account_id', 'kind' => 'select', 'label' => 'lDebit', 'help' => 'hDebit', 'group' => 'expiry' ),
			array( 'name' => 'expiry_credit_account_id', 'kind' => 'select', 'label' => 'lCredit', 'help' => 'hCredit', 'group' => 'expiry' ),
			array( 'name' => 'expiry_journal_id', 'kind' => 'select', 'label' => 'lExpiryJournal', 'help' => 'hExpiryJournal', 'group' => 'expiry' ),
			array( 'name' => 'expiry_vat', 'kind' => 'fixed', 'label' => 'lVat', 'help' => 'hVat', 'group' => 'expiry' ),
			array( 'name' => 'expiry_api_path', 'kind' => 'text', 'label' => 'lExpiryApi', 'help' => 'hExpiryApi', 'placeholder' => 'wc-bgcw/v1/gift-cards', 'group' => 'expiry' ),
			array( 'name' => 'expiry_status_values', 'kind' => 'text', 'label' => 'lStatuses', 'help' => 'hStatuses', 'placeholder' => 'expired', 'group' => 'expiry' ),
			array( 'name' => 'expiry_min_balance', 'kind' => 'text', 'label' => 'lMinBalance', 'help' => 'hMinBalance', 'placeholder' => '0.00', 'group' => 'expiry' ),
		);
	}

	/**
	 * The words the classic gift cards template prints (the same literals).
	 *
	 * @return array<string, mixed>
	 */
	public static function gift_words(): array {
		return array(
			'intro'          => __( 'A gift card is a multi-purpose voucher: it is sold without VAT and taxed when it is spent. With this on, a card sold in WooCommerce is invoiced with the exempt tax below. When a bought card is spent, the amount is registered as a payment from the gift card journal, so the goods carry their own VAT. This payment is made only when automatic payment is on in the Odoo settings. A card that was given away is treated as a discount.', 'odoowoo-portal' ),
			'loadLists'      => __( 'Load taxes, journals and accounts', 'odoowoo-portal' ),
			'hLoadLists'     => __( 'Reads the taxes, journals and accounts from Odoo with the saved connection and replaces the lists saved here. Run it again if you add something in Odoo.', 'odoowoo-portal' ),
			'noteHead'       => __( 'Before turning this on, three things have to exist in Odoo.', 'odoowoo-portal' ),
			'note'           => array(
				__( 'A 0% sale tax with Moloni exemption reason M99, separate from the IVA0 used for intra-EU sales.', 'odoowoo-portal' ),
				__( 'A liability account on the gift card product category, so selling a card is not booked as revenue twice.', 'odoowoo-portal' ),
				__( 'A journal that settles against that same account, which is where redeemed card value is paid from.', 'odoowoo-portal' ),
			),
			'lEnabled'       => __( 'Book gift cards this way', 'odoowoo-portal' ),
			'hEnabled'       => __( 'Needs an exempt sale tax and a gift card journal chosen below. Takes effect for orders that sync after you save.', 'odoowoo-portal' ),
			'lSaleTax'       => __( 'Exempt tax for card sales', 'odoowoo-portal' ),
			'hSaleTax'       => __( 'Every sale tax is listed, not only the 0% ones, so a wrong choice is visible rather than hidden. Pick the M99 one.', 'odoowoo-portal' ),
			'lRedeemJournal' => __( 'Gift card journal', 'odoowoo-portal' ),
			'hRedeemJournal' => __( 'Redeemed card value is paid from this journal, which must settle against the gift card liability account.', 'odoowoo-portal' ),
			'lSaleLine'      => __( 'Card amount line meta key', 'odoowoo-portal' ),
			'hSaleLine'      => __( 'The order line meta the gift card plugin writes the card value into. A line carrying it is a card sale.', 'odoowoo-portal' ),
			'lProductCodes'  => __( 'Gift card product codes', 'odoowoo-portal' ),
			'hProductCodes'  => __( 'Comma separated SKUs that are gift cards even when the line meta is missing. Leave empty to rely on the meta key alone.', 'odoowoo-portal' ),
			'lRedeemMeta'    => __( 'Redemption order meta key', 'odoowoo-portal' ),
			'hRedeemMeta'    => __( 'The order meta that lists which card paid how much. Several keys can be listed, separated by commas, and the first one with a value is used.', 'odoowoo-portal' ),
			'lCardApi'       => __( 'Card lookup API path', 'odoowoo-portal' ),
			'hCardApi'       => __( 'The WordPress REST path the card code is appended to, used to ask whether the card was paid for.', 'odoowoo-portal' ),
			'lPaidFlag'      => __( 'Paid flag field', 'odoowoo-portal' ),
			'hPaidFlag'      => __( 'The field in that response saying the card was bought rather than given away. Only a paid card is settled from the journal.', 'odoowoo-portal' ),
			'expiryLegend'   => __( 'Expired cards', 'odoowoo-portal' ),
			'expiryIntro'    => __( 'A card that expires without being spent leaves its value in the gift card liability account. With this on, OdooWoo checks once a night for expired cards that were bought and releases the balance of each with one journal entry. Cards that were given away are skipped, each card is released once, and the entry is dated the day it is posted.', 'odoowoo-portal' ),
			'expiryNoteHead' => __( 'What each release posts.', 'odoowoo-portal' ),
			'expiryNote'     => array(
				__( 'Debit: the gift card liability account, by the balance left on the card. This is the account the sale credited, coming back down.', 'odoowoo-portal' ),
				__( 'Credit: the breakage income account, by the same amount. This is where money the shop was paid for goods nobody collected turns into income.', 'odoowoo-portal' ),
				__( 'The two lines are equal, so the entry carries no VAT and shows on no tax report.', 'odoowoo-portal' ),
				__( 'This cannot be turned on until Book gift cards this way is on, because the liability account holds nothing otherwise. The release runs automatically once a night.', 'odoowoo-portal' ),
			),
			'lSweep'         => __( 'Release the value of expired cards', 'odoowoo-portal' ),
			'lDebit'         => __( 'Account to debit, the gift card liability', 'odoowoo-portal' ),
			'hDebit'         => __( 'The same account the gift card product category is booked to, so a release takes back exactly what the sale put there. This has to be the account the gift card journal above settles to, which is where a redemption already posts. Saving checks the journal in Odoo and refuses if the two disagree, because every other check here would pass while the money came out of the wrong account.', 'odoowoo-portal' ),
			'lCredit'        => __( 'Account to credit, breakage income', 'odoowoo-portal' ),
			'hCredit'        => __( 'An income account of its own, so released card value can be told apart from sales at a glance.', 'odoowoo-portal' ),
			'lExpiryJournal' => __( 'Journal for releases', 'odoowoo-portal' ),
			'hExpiryJournal' => __( 'Where the entry lands. Usually the miscellaneous operations journal, not the gift card journal above.', 'odoowoo-portal' ),
			'lVat'           => __( 'VAT on a release', 'odoowoo-portal' ),
			'vatNone'        => __( 'No VAT', 'odoowoo-portal' ),
			'hVat'           => __( 'Fixed for now. Splitting a release into net and VAT is not implemented, because the VAT would be posted without the tags Odoo tax reports and SAF-T are read from, and so would appear on neither.', 'odoowoo-portal' ),
			'lExpiryApi'     => __( 'Card listing API path', 'odoowoo-portal' ),
			'hExpiryApi'     => __( 'The WordPress REST path the sweep pages through to find expired cards. The listing must give id, code, balance, status, created_at and the paid flag for each card.', 'odoowoo-portal' ),
			'lStatuses'      => __( 'Statuses that mean expired', 'odoowoo-portal' ),
			'hStatuses'      => __( 'Comma separated, matched without regard to capitals. Which word a dead card carries is the plugin\'s business and can be more than one.', 'odoowoo-portal' ),
			'lMinBalance'    => __( 'Smallest balance to release', 'odoowoo-portal' ),
			'hMinBalance'    => __( 'Cards with a balance at or below this are left alone. Zero releases every card that has a balance.', 'odoowoo-portal' ),
			'save'           => __( 'Save', 'odoowoo-portal' ),
		);
	}
}
