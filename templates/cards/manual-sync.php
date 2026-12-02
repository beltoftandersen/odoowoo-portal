<?php
/**
 * Card: manual sync (brands, categories, products, stock, prices, barcodes, orders). The script
 * resumes a running sync, starts new ones and shows the progress.
 *
 * Variables: $ctx, $ids, $args, $entry.
 *
 * @package OdooWooPortal
 */

defined( 'ABSPATH' ) || exit;

$odoowoo_off = $ctx->can_write() ? '' : ' disabled';
$odoowoo_uid = wp_unique_id( 'odoowoo-sync-' );

?>
<div class="odoowoo-sync" data-resume="sync/active">
	<section class="odoowoo-sync-section" data-section="brands">
		<h3 class="odoowoo-sync-section__title"><?php esc_html_e( 'Brands', 'odoowoo-portal' ); ?></h3>
		<p class="odoowoo-help" data-brand-notice hidden><?php esc_html_e( 'Brand sync is not part of your plan.', 'odoowoo-portal' ); ?></p>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="brands"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- a fixed attribute. ?>><?php esc_html_e( 'Sync brands', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies the brands of your WooCommerce store to Odoo, by name. A brand that already exists in Odoo is left as it is. Needs Sync brands to Odoo to be on, and the product brand module in Odoo.', 'odoowoo-portal'  ); ?></p>
	</section>

	<section class="odoowoo-sync-section" data-section="categories">
		<h3 class="odoowoo-sync-section__title"><?php esc_html_e( 'Categories', 'odoowoo-portal' ); ?></h3>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="categories"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync categories', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies the categories of your WooCommerce store to Odoo, with their parents. A category that already exists in Odoo, with the same name and parent, is left as it is and counted as skipped. Needs Sync categories to Odoo to be on.', 'odoowoo-portal'  ); ?></p>
	</section>

	<section class="odoowoo-sync-section" data-section="products">
		<h3 class="odoowoo-sync-section__title"><?php esc_html_e( 'Products, stock, prices and barcodes', 'odoowoo-portal' ); ?></h3>
		<div class="odoowoo-field">
			<label for="<?php echo esc_attr( $odoowoo_uid ); ?>-products"><?php esc_html_e( 'Product ids, separated by commas', 'odoowoo-portal' ); ?></label>
			<input type="text" id="<?php echo esc_attr( $odoowoo_uid ); ?>-products" name="product_ids" inputmode="numeric" autocomplete="off" placeholder="<?php echo esc_attr__( 'Example: 123, 456, 789', 'odoowoo-portal' ); ?>" aria-describedby="<?php echo esc_attr( $odoowoo_uid ); ?>-products-help"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> />
			<p class="odoowoo-help" id="<?php echo esc_attr( $odoowoo_uid ); ?>-products-help"><?php esc_html_e( 'WooCommerce product ids. Leave empty to sync all products. The ids apply to products, stock, prices and barcodes.', 'odoowoo-portal' ); ?></p>
		</div>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="products"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync products', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies WooCommerce products to Odoo, matched by SKU. A new SKU creates the product in Odoo, an existing one is updated. Name, category, tags, image and brand follow the Odoo settings, and the price and barcode are not written while Odoo controls them.', 'odoowoo-portal'  ); ?></p>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="stock"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync stock', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies stock from Odoo to WooCommerce, matched by SKU. It overwrites the WooCommerce stock quantity, using your stock mappings, or the Quantity setting if there are none. Products that are not in Odoo are left as they are.', 'odoowoo-portal'  ); ?></p>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="prices"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync prices', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies prices from Odoo to WooCommerce, matched by SKU, as set in your price mappings. It overwrites the mapped WooCommerce price fields. Needs Let Odoo control prices in WooCommerce to be on, and at least one price mapping.', 'odoowoo-portal'  ); ?></p>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="barcodes"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync barcodes', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies barcodes from Odoo to the GTIN, UPC, EAN or ISBN field of WooCommerce, matched by SKU. A product without a barcode in Odoo is left as it is. Needs Let Odoo control barcodes in WooCommerce to be on.', 'odoowoo-portal'  ); ?></p>
		<p class="odoowoo-sync-error odoowoo-field-error" id="<?php echo esc_attr( $odoowoo_uid ); ?>-products-error" data-error-for="product_ids" role="alert" hidden></p>
	</section>

	<section class="odoowoo-sync-section" data-section="orders">
		<h3 class="odoowoo-sync-section__title"><?php esc_html_e( 'Orders', 'odoowoo-portal' ); ?></h3>
		<div class="odoowoo-field">
			<label for="<?php echo esc_attr( $odoowoo_uid ); ?>-orders"><?php esc_html_e( 'Order ids, separated by commas', 'odoowoo-portal' ); ?></label>
			<input type="text" id="<?php echo esc_attr( $odoowoo_uid ); ?>-orders" name="order_ids" inputmode="numeric" autocomplete="off" placeholder="<?php echo esc_attr__( 'Example: 1051, 1052', 'odoowoo-portal' ); ?>" aria-describedby="<?php echo esc_attr( $odoowoo_uid ); ?>-orders-help"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> />
			<p class="odoowoo-help" id="<?php echo esc_attr( $odoowoo_uid ); ?>-orders-help"><?php esc_html_e( 'Or choose a start and end date. Order ids win when both are given.', 'odoowoo-portal' ); ?></p>
		</div>
		<div class="odoowoo-sync-dates">
			<div class="odoowoo-field">
				<label for="<?php echo esc_attr( $odoowoo_uid ); ?>-from"><?php esc_html_e( 'From', 'odoowoo-portal' ); ?></label>
				<input type="date" id="<?php echo esc_attr( $odoowoo_uid ); ?>-from" name="from"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> />
			</div>
			<div class="odoowoo-field">
				<label for="<?php echo esc_attr( $odoowoo_uid ); ?>-to"><?php esc_html_e( 'To', 'odoowoo-portal' ); ?></label>
				<input type="date" id="<?php echo esc_attr( $odoowoo_uid ); ?>-to" name="to"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> />
			</div>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Both dates are included. They are calendar days in your store\'s time zone.', 'odoowoo-portal'  ); ?></p>
		<div class="odoowoo-actions">
			<button type="button" class="odoowoo-button" data-kind="orders"<?php echo $odoowoo_off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php esc_html_e( 'Sync orders', 'odoowoo-portal' ); ?></button>
		</div>
		<p class="odoowoo-help"><?php esc_html_e( 'Copies WooCommerce orders to Odoo. An order that already exists in Odoo, a cancelled order and an order that has not reached the status set in Capture order at status are skipped and not changed. Processing and Completed orders also get an invoice, and a payment when auto payments are on.', 'odoowoo-portal'  ); ?></p>
		<p class="odoowoo-sync-error odoowoo-field-error" id="<?php echo esc_attr( $odoowoo_uid ); ?>-orders-error" data-error-for="order_ids" role="alert" hidden></p>
		<p class="odoowoo-sync-error odoowoo-field-error" id="<?php echo esc_attr( $odoowoo_uid ); ?>-dates-error" data-error-for="from_date" data-input="from" role="alert" hidden></p>
	</section>

	<p class="odoowoo-sync-message" role="status" aria-live="polite" hidden></p>
	<div class="odoowoo-sync-result" role="status" aria-live="polite"></div>
	<div class="odoowoo-sync-items"></div>
</div>
