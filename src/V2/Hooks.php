<?php
/**
 * Registers the OdooWoo area of the v2 dashboard of beltoft-services.
 *
 * @package OdooWooPortal
 */

namespace OdooWooPortal\V2;

use BeltoftServices\Account\V2\View;

defined( 'ABSPATH' ) || exit;

/**
 * The v2 dashboard is a different My Account (one cached shell, data as JSON). It exists on the sites whose beltoft-services has it
 * (the interface BeltoftServices\Account\V2\View): everywhere else nothing here is registered and the plugin boots as before.
 */
final class Hooks {

	/**
	 * Scripts of this area in load order, below the plugin folder: the classic scripts whose models the area reuses (they only attach
	 * to window.odoowoo here, there is no card on the page for them to start on), then the area's own.
	 */
	public const SCRIPTS = array(
		'assets/js/core.js',
		'assets/js/tasks.js',
		'assets/js/deps.js',
		'assets/js/mapping-editor.js',
		'assets/js/card-dashboard-list.js',
		'assets/js/card-dashboard-header.js',
		'assets/js/card-woo-connection.js',
		'assets/js/card-woo-settings.js',
		'assets/js/card-odoo-connection.js',
		'assets/js/card-odoo-settings.js',
		'assets/js/card-dashboard-settings.js',
		'assets/js/card-gift-cards.js',
		'assets/js/card-manual-sync.js',
		'assets/js/card-sync-logs.js',
		'assets/v2/odoowoo-logic.js',
		'assets/v2/odoowoo.js',
		'assets/v2/odoowoo-forms.js',
		'assets/v2/odoowoo-gift.js',
		'assets/v2/odoowoo-mappings.js',
		'assets/v2/odoowoo-sync.js',
	);

	/**
	 * Hooks. Called from Plugin::boot().
	 */
	public static function register(): void {
		if ( ! interface_exists( View::class ) ) {
			return;
		}

		add_filter( 'beltoft_services_v2_views', array( __CLASS__, 'views' ) );
		add_filter( 'beltoft_services_v2_script_files', array( __CLASS__, 'scripts' ) );
		add_filter( 'beltoft_services_v2_strings', array( __CLASS__, 'strings' ) );
		add_filter( 'beltoft_services_v2_long_cached', array( __CLASS__, 'long_cached' ) );
		add_filter( 'beltoft_services_v2_app_route', array( __CLASS__, 'app_route' ), 10, 3 );
		// Before the Apps area's own answer (10): an OdooWoo app's classic address has the store in it.
		add_filter( 'beltoft_services_v2_classic_route', array( __CLASS__, 'classic_route' ), 5, 4 );
	}

	/**
	 * The area's view.
	 *
	 * @param mixed $views Views so far.
	 * @return array<int, View>
	 */
	public static function views( $views ): array {
		$views   = is_array( $views ) ? $views : array();
		$views[] = new StoreView();

		return $views;
	}

	/**
	 * The area's script files: absolute path and address. Only files that exist are given.
	 *
	 * @param mixed $files Files so far.
	 * @return array<int, array{file: string, url: string}>
	 */
	public static function scripts( $files ): array {
		$files = is_array( $files ) ? $files : array();

		foreach ( self::SCRIPTS as $relative ) {
			$file = ODOOWOO_PORTAL_PATH . $relative;

			if ( is_readable( $file ) ) {
				$files[] = array(
					'file'    => $file,
					'url'     => plugins_url( $relative, ODOOWOO_PORTAL_FILE ),
					// Loaded when an address of the area is opened, not on every page of the dashboard.
					'segment' => StoreView::SEGMENT,
				);
			}
		}

		return $files;
	}

	/**
	 * The words the page needs before any data has come (the shell is shared by every visitor).
	 *
	 * @param mixed $words Words so far.
	 * @return array<string, string>
	 */
	public static function strings( $words ): array {
		$words              = is_array( $words ) ? $words : array();
		$words['ow_title']  = __( 'OdooWoo', 'odoowoo-portal' );
		$words['ow_list']   = Words::title( 'dashboard-list' );
		$words['ow_failed'] = \OdooWooPortal\Django\Messages::generic();

		return $words;
	}

	/**
	 * The list of stores is the same page for everybody (its data is read per customer).
	 *
	 * @param mixed $routes Routes so far.
	 * @return array<int, string>
	 */
	public static function long_cached( $routes ): array {
		$routes   = is_array( $routes ) ? $routes : array();
		$routes[] = StoreView::SEGMENT;

		return $routes;
	}

	/**
	 * The dashboard's route for the classic address of an OdooWoo app's store (services 0.75.0 and newer, when the dashboard is on the
	 * account address): `<apps endpoint>/<app slug>/<store>[/<tab>]` is `odoowoo/<licence>-<store>[/<tab>]`. Any other app, and the app's own
	 * page without a store, is left to the Apps area's answer.
	 *
	 * @param mixed $route Route so far.
	 * @param mixed $key   Endpoint key.
	 * @param mixed $value Value after the endpoint.
	 * @param mixed $user  Customer.
	 */
	public static function classic_route( $route, $key = '', $value = '', $user = 0 ): string {
		$area = class_exists( '\\BeltoftServices\\Account\\ServiceArea' ) ? \BeltoftServices\Account\ServiceArea::find( 'apps' ) : null;

		if ( '' !== (string) $route || ! $area || $area->slug() !== (string) $key || (int) $user <= 0 ) {
			return (string) $route;
		}

		$parts = array_values( array_filter( explode( '/', trim( sanitize_text_field( (string) $value ), '/' ) ), 'strlen' ) );

		if ( count( $parts ) < 2 || 1 !== preg_match( '/^[a-z0-9][a-z0-9-]{0,79}$/D', strtolower( $parts[1] ) ) ) {
			return (string) $route;
		}

		$first = strtolower( $parts[0] );
		$id    = ctype_digit( $first ) ? (int) $first : \BeltoftServices\Account\Slugs::resolve( $first, $area->key_name() );

		// The app must be an OdooWoo one that lives in the account for this customer (the classic decision).
		if ( $id <= 0 || '' === \OdooWooPortal\Account\Area::service_url( $id ) ) {
			return (string) $route;
		}

		$tab = isset( $parts[2] ) ? Words::valid_tab( strtolower( $parts[2] ) ) : '';

		return StoreView::SEGMENT . '/' . $id . '-' . strtolower( $parts[1] ) . ( '' !== $tab && 'connections' !== $tab ? '/' . $tab : '' );
	}

	/**
	 * The Apps list of the dashboard asks where an app has its page: an OdooWoo app has it in the stores list of this plugin. The
	 * decision is the classic one (Area::app_url gives an OdooWoo licence its own page and leaves every other app alone).
	 *
	 * @param mixed $route    Route so far ('' for none).
	 * @param mixed $resource The app's resource.
	 * @param mixed $license  Licence row.
	 */
	public static function app_route( $route, $resource = null, $license = array() ): string {
		return '' !== (string) \OdooWooPortal\Account\Area::app_url( '', $resource, $license ) ? StoreView::SEGMENT : (string) $route;
	}
}
