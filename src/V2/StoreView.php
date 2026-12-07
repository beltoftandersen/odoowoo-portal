<?php
/**
 * The OdooWoo area of the v2 dashboard: the list of stores and one store with its tabs.
 *
 * @package OdooWooPortal
 */

namespace OdooWooPortal\V2;

use BeltoftServices\Account\V2\View;
use OdooWooPortal\Account\Dashboards;
use OdooWooPortal\Api\Routes;
use OdooWooPortal\Context;
use OdooWooPortal\Django\Client;

defined( 'ABSPATH' ) || exit;

/**
 * Routes (below the dashboard's base): `odoowoo` is the list of the customer's stores, `odoowoo/<store>` and `odoowoo/<store>/<tab>`
 * one store. <store> is `<license id>-<dashboard slug>`: the licence number before the first hyphen says which OdooWoo service (a customer
 * can have several), the rest is the dashboard's slug the classic address uses (or its number when it has no name to make a slug of).
 * `Dashboards::resolve()` only ever looks among the tenant of a licence the customer owns, so another customer's store is not found.
 *
 * Cached (build): the words, the tab list, the editor configs and the REST root: the same for every store, nothing Django holds.
 * Live (every read): the licence state, what the viewer may do, the dashboard's own reply (name, enabled, show_gift_cards), the stores
 * of the list, a running sync. The data of a card (keys, settings, mappings, logs) is read by the browser from the portal's own REST
 * routes, as the classic cards do; nothing of it is cached and no secret is in any answer here.
 *
 * Owner only, as the classic area is: a support viewer keeps the classic pages (Account\Area::owner_context()).
 */
final class StoreView implements View {

	public const SEGMENT = 'odoowoo';

	public const LIST  = 'odoowoo';
	public const STORE = 'odoowoo-store';

	/**
	 * The store segment: licence id, a hyphen, the dashboard slug or number.
	 */
	private const STORE_PATTERN = '/^(\d{1,9})-([a-z0-9][a-z0-9-]{0,79})$/D';

	/**
	 * The store key of a dashboard: its address segment below the area.
	 *
	 * @param int    $license_id License id.
	 * @param int    $dashboard  Dashboard id.
	 * @param string $slug       Remembered slug, '' when none.
	 */
	public static function store_key( int $license_id, int $dashboard, string $slug ): string {
		return '' !== $slug ? $license_id . '-' . $slug : Dashboards::store_key( $license_id, $dashboard );
	}

	/**
	 * Splits a store key: array( licence id, dashboard segment ), or null when it is not one.
	 *
	 * @param string $key Segment.
	 * @return array{0: int, 1: string}|null
	 */
	public static function parse_store( string $key ): ?array {
		return 1 === preg_match( self::STORE_PATTERN, $key, $m ) ? array( (int) $m[1], $m[2] ) : null;
	}

	/**
	 * The route this view answers.
	 *
	 * @param array<int, string> $segments Path segments.
	 * @return array{name: string, arg: string}|null
	 */
	public function route( array $segments ): ?array {
		if ( array() === $segments || self::SEGMENT !== $segments[0] || count( $segments ) > 3 ) {
			return null;
		}

		if ( 1 === count( $segments ) ) {
			return array( 'name' => self::LIST, 'arg' => '' );
		}

		$store = self::parse_store( $segments[1] );

		if ( null === $store ) {
			return null;
		}

		return array( 'name' => self::STORE, 'arg' => $store[0] . ':' . $store[1] . ':' . Words::valid_tab( $segments[2] ?? '' ) );
	}

	/**
	 * The owner check: the list is the customer's own licences; a store needs a licence the customer owns (not a support view).
	 *
	 * @param int    $user_id Customer.
	 * @param string $name    Name.
	 * @param string $arg     Argument.
	 */
	public function allowed( int $user_id, string $name, string $arg ): bool {
		if ( $user_id <= 0 ) {
			return false;
		}

		if ( self::LIST === $name ) {
			return true;
		}

		return self::STORE === $name && null !== $this->owner( $user_id, $arg );
	}

	/**
	 * The menu: one entry.
	 *
	 * @return array<int, array{label: string, route: string, order: int}>
	 */
	public function menu(): array {
		return array( array( 'label' => __( 'OdooWoo', 'odoowoo-portal' ), 'route' => self::SEGMENT, 'order' => 120 ) );
	}

	/**
	 * Words, tab list, editor configs. Nothing that Django or the customer's licences change.
	 *
	 * @param int    $user_id Customer.
	 * @param string $name    Name.
	 * @param string $arg     Argument.
	 * @return array<string, mixed>|null
	 */
	public function build( int $user_id, string $name, string $arg ): ?array {
		$api = array(
			'rest'     => esc_url_raw( rest_url( Routes::NAMESPACE . '/' ) ),
			'nonceUrl' => esc_url_raw( add_query_arg( 'action', 'rest-nonce', admin_url( 'admin-ajax.php' ) ) ),
		);

		if ( self::LIST === $name ) {
			return array(
				'api'   => $api,
				'title' => Words::title( 'dashboard-list' ),
				't'     => Words::merged( array( 'dashboard-list' ) ),
			);
		}

		$parts = $this->parts( $arg );

		if ( self::STORE !== $name || null === $parts || null === $this->owner( $user_id, $arg ) ) {
			return null;
		}

		$tab  = $parts[2];
		$tabs = array();

		foreach ( Words::tab_titles() as $slug => $title ) {
			$tabs[] = array( 'slug' => $slug, 'title' => $title );
		}

		$outline = array();

		// The titles of every tab's cards: the page draws them at once when a tab is opened, before its data has come.
		foreach ( array_keys( Words::tab_titles() ) as $slug ) {
			$outline[ $slug ] = array_column( Words::card_list( $slug ), 'title' );
		}

		$out = array(
			'api'   => $api,
			'tab'   => $tab,
			'tabs'  => $tabs,
			'outline' => $outline,
			'back'  => Words::title( 'dashboard-list' ),
			'notFound' => \OdooWooPortal\Account\Area::not_found_text(),
			'label' => __( 'Dashboard sections', 'odoowoo-portal' ),
			't'     => Words::i18n( $tab ),
			'cards' => Words::card_list( $tab ),
		);

		if ( 'settings' === $tab ) {
			$out['fields'] = Words::odoo_settings_fields();
			$out['groups'] = Words::odoo_settings_groups();
		}

		if ( 'sync' === $tab ) {
			$out['w'] = Words::sync();
		}

		if ( 'gift-cards' === $tab ) {
			$out['w']      = Words::gift_words();
			$out['fields'] = Words::gift_fields();
		}

		return $out;
	}

	/**
	 * What changes without a write here: read on every request, never cached.
	 *
	 * @param int                  $user_id Customer.
	 * @param string               $name    Name.
	 * @param string               $arg     Argument.
	 * @param array<string, mixed> $static  What build() returned.
	 * @return array<string, mixed>
	 */
	public function live( int $user_id, string $name, string $arg, array $static ): array {
		unset( $static );

		if ( self::LIST === $name ) {
			return array( 'licenses' => $this->licenses( $user_id ) );
		}

		$ctx   = $this->owner( $user_id, $arg );
		$parts = $this->parts( $arg );

		if ( null === $ctx || null === $parts ) {
			return array();
		}

		$license   = (int) $ctx->license()['id'];
		$dashboard = $ctx->calls_allowed() ? Dashboards::resolve( $ctx, $parts[1] ) : 0;
		$summary   = Routes::license_summary( $ctx );
		$out       = array(
			'license'    => array(
				'id'    => $license,
				'plan'  => (string) ( $summary['plan_label'] ?? $summary['plan'] ?? '' ),
				'state' => $ctx->state(),
			),
			'notice'     => $ctx->notice(),
			'can_write'  => $ctx->can_write(),
			'can_read'   => $ctx->calls_allowed(),
			'can_verify' => 'owner' === $ctx->mode() && $ctx->calls_allowed(),
			'dashboard'  => $dashboard,
			'missing'    => $ctx->calls_allowed() && $dashboard <= 0,
			'brand_sync' => ! empty( $summary['brand_sync'] ),
			'detail'     => null,
			'store'      => '',
			'classic'    => '',
		);

		if ( $dashboard > 0 ) {
			$reply         = Client::request( $ctx, 'GET', 'dashboards/' . $dashboard . '/' );
			$out['detail'] = Routes::respond( $reply, 'dashboard-detail', 'GET' )->get_data();
			$out['store']  = Dashboards::store_key( $license, $dashboard );
			$out['classic'] = esc_url_raw( \OdooWooPortal\Urls::dashboard( $license, $dashboard, 'settings' === $parts[2] ? 'connections' : $parts[2] ) );
		}

		return $out;
	}

	/**
	 * The list's licences as GET /licenses gives them (the owner's own), each store with its address segment.
	 *
	 * @param int $user_id Customer.
	 * @return array<int, array<string, mixed>>
	 */
	private function licenses( int $user_id ): array {
		$out = array();

		foreach ( Context::licenses_for_user( $user_id ) as $license ) {
			$ctx = Context::for_user( $user_id, (int) $license['id'] );

			if ( ! $ctx || 'owner' !== $ctx->mode() ) {
				continue;
			}

			$entry = Routes::license_summary( $ctx );

			foreach ( (array) $entry['dashboards'] as $i => $row ) {
				// The summary names the address of the store itself when the classic area is on; else it is the number.
				if ( empty( $row['store'] ) ) {
					$entry['dashboards'][ $i ]['store'] = Dashboards::store_key( (int) $entry['id'], (int) $row['id'] );
				}
			}

			$out[] = $entry;
		}

		return $out;
	}

	/**
	 * The store argument as licence, dashboard segment and tab, or null.
	 *
	 * @param string $arg Argument of route().
	 * @return array{0: int, 1: string, 2: string}|null
	 */
	private function parts( string $arg ): ?array {
		$bits = explode( ':', $arg );

		if ( 3 !== count( $bits ) || ! ctype_digit( $bits[0] ) || null === self::parse_store( $bits[0] . '-' . $bits[1] ) || ! array_key_exists( $bits[2], Words::tab_titles() ) ) {
			return null;
		}

		return array( (int) $bits[0], $bits[1], $bits[2] );
	}

	/**
	 * The customer's context for the store's licence when they own it, else null. Runs before anything is looked up.
	 *
	 * @param int    $user_id Customer.
	 * @param string $arg     Argument of route().
	 */
	private function owner( int $user_id, string $arg ): ?Context {
		$parts = $this->parts( $arg );

		if ( null === $parts || $user_id <= 0 ) {
			return null;
		}

		$ctx = Context::for_user( $user_id, $parts[0] );

		return null !== $ctx && 'owner' === $ctx->mode() ? $ctx : null;
	}
}
