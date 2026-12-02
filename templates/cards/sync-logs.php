<?php
/**
 * Card: sync logs (the order syncs of the dashboard, newest first). The script fills the list.
 *
 * Variables: $ctx, $ids, $args, $entry.
 *
 * @package OdooWooPortal
 */

defined( 'ABSPATH' ) || exit;

$odoowoo_read = $ctx->calls_allowed();

?>
<div class="odoowoo-logs">
	<p class="odoowoo-help"><?php esc_html_e( 'Each row is one WooCommerce order, newest first, up to 200 rows. It shows the last step done for the order, from manual and automatic order syncs. Warning and Note mean a step such as the payment was skipped, and the log says why.', 'odoowoo-portal' ); ?></p>
	<div class="odoowoo-actions">
		<button type="button" class="odoowoo-button odoowoo-button--secondary" data-action="refresh"<?php echo $odoowoo_read ? '' : ' disabled'; ?>><?php esc_html_e( 'Refresh', 'odoowoo-portal' ); ?></button>
	</div>
	<p class="odoowoo-log-status" role="status" aria-live="polite"></p>
	<ul class="odoowoo-log-list"></ul>
</div>
