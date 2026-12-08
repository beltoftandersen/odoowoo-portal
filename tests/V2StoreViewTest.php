<?php
/**
 * The OdooWoo area of the v2 dashboard: who may read what, what is cached, what is in the answers, and that the data is the classic cards'.
 *
 * Needs beltoft-services with the v2 dashboard (BELTOFT_SERVICES_DIR=.../beltoft-services-v2b); without it the portal does not register
 * the view and these tests skip. Django is always the fake; every reply below is copied from the real view named in the comment.
 *
 * @package OdooWooPortal
 */

namespace OdooWooPortal\Tests;

use BeltoftServices\Account\V2\Cache;
use BeltoftServices\Account\V2\Router;
use BeltoftServices\Account\V2\View;
use BeltoftServices\Resource;
use OdooWooPortal\Account\Dashboards;
use OdooWooPortal\Api\Routes;
use OdooWooPortal\Cards\Mappings;
use OdooWooPortal\Cards\Registry;
use OdooWooPortal\Cards\Renderer;
use OdooWooPortal\Context;
use OdooWooPortal\Support;
use OdooWooPortal\Tabs;
use OdooWooPortal\V2\StoreView;
use OdooWooPortal\V2\Words;

/**
 * Router::answer() for the area's routes, with the portal's own checks in front of every lookup.
 */
final class V2StoreViewTest extends RestTestCase {

	/**
	 * Fake Django answers copied from sync_app/views.py: tenant (api/tenants.py tenant_body, line 65), dashboard list
	 * (DashboardListView, line 2745) and detail (DashboardDetailView, line 2783, serializer fields id, name, enabled,
	 * show_gift_cards, created_at: serializers.py line 43).
	 *
	 * @var array<string, array{0: int, 1: mixed}>
	 */
	private $map = array();

	public function set_up(): void {
		parent::set_up();

		if ( ! interface_exists( View::class ) ) {
			$this->markTestSkipped( 'beltoft-services without the v2 dashboard (set BELTOFT_SERVICES_DIR).' );
		}

		wp_cache_flush();
		Renderer::reset();
		Dashboards::reset();
		Context::reset();
		Routes::reset();
	}

	public function tear_down(): void {
		wp_set_current_user( 0 );
		parent::tear_down();
	}

	/**
	 * An owner with an OdooWoo licence and one dashboard in the fake Django.
	 *
	 * @param string               $name Dashboard name.
	 * @param array<string, mixed> $over Dashboard fields over the defaults.
	 * @return array{license: array<string, mixed>, user: int, id: int, store: string}
	 */
	private function owner( string $name = 'Test shop', array $over = array() ): array {
		static $next = 40;

		$license = $this->odoowoo_license();
		$id      = ++$next;
		$row     = $over + array(
			'id'              => $id,
			'name'            => $name,
			'enabled'         => true,
			'show_gift_cards' => false,
			'created_at'      => '2026-10-21T12:00:00Z',
		);
		$tenant  = $this->tenant( $license );

		$this->map[ 'GET tenants/' . $tenant . '/' ]      = array(
			200,
			array(
				'id'         => $tenant,
				'limit'      => 5,
				'attributes' => array( 'allow_brand_sync' => true ),
				'paused'     => false,
				'used'       => 1,
				'created_at' => '2026-10-21T12:00:00+00:00',
				'updated_at' => '2026-10-21T12:00:00+00:00',
			),
		);
		$this->map[ 'GET dashboards/' ]                   = array( 200, array( $row ) );
		$this->map[ 'GET dashboards/' . $row['id'] . '/' ] = array( 200, $row );
		$this->django_map( $this->map );
		Context::reset();

		return array(
			'license' => $license,
			'user'    => (int) $license['user_id'],
			'id'      => (int) $row['id'],
			'store'   => $license['id'] . '-' . $row['id'],
		);
	}

	/**
	 * @param int    $user  Customer.
	 * @param string $route Route.
	 * @return array{status: int, body: array<string, mixed>}
	 */
	private function answer( int $user, string $route ): array {
		Context::reset();
		Dashboards::reset();
		Routes::reset();

		return Router::answer( $user, $route, 'en' );
	}

	// -- Who may read -------------------------------------------------------------------------------------

	public function test_the_classic_address_of_a_store_leads_to_its_route_and_other_apps_are_left_to_the_apps_area(): void {
		$area = \BeltoftServices\Account\ServiceArea::find( 'apps' );

		if ( ! $area ) {
			$this->markTestSkipped( 'The Apps area is not loaded.' );
		}

		$user = (int) self::factory()->user->create();
		wp_set_current_user( $user );

		$this->assertSame( 'x', \OdooWooPortal\V2\Hooks::classic_route( 'x', $area->slug(), 'app/store', $user ), 'A route already given is kept.' );
		$this->assertSame( '', \OdooWooPortal\V2\Hooks::classic_route( '', 'orders', 'app/store', $user ), 'Not the Apps endpoint.' );
		$this->assertSame( '', \OdooWooPortal\V2\Hooks::classic_route( '', $area->slug(), 'app', $user ), 'No store in the address.' );
		$this->assertSame( '', \OdooWooPortal\V2\Hooks::classic_route( '', $area->slug(), '99999/store', $user ), 'Not an OdooWoo app of this customer.' );
	}

	public function test_a_visitor_who_is_not_logged_in_gets_401_and_django_is_not_asked(): void {
		$o = $this->owner();
		wp_set_current_user( 0 );

		foreach ( array( 'odoowoo', 'odoowoo/' . $o['store'], 'odoowoo/' . $o['store'] . '/mappings' ) as $route ) {
			$this->assertSame( 401, Router::answer( 0, $route, 'en' )['status'], $route );

			$request  = new \WP_REST_Request( 'GET', '/beltoft-services/v1/v2/data/' . $route );
			$response = rest_do_request( $request );
			$this->assertSame( 401, $response->get_status(), $route );
		}

		$this->assertSame( 0, count( $this->django_calls() ) );
	}

	public function test_another_customer_gets_403_and_nothing_is_built_or_cached_or_asked(): void {
		$o        = $this->owner();
		$intruder = self::factory()->user->create();
		wp_set_current_user( $intruder );

		foreach ( Tabs::SLUGS as $tab ) {
			$route  = 'odoowoo/' . $o['store'] . '/' . $tab;
			$answer = $this->answer( $intruder, $route );

			$this->assertSame( 403, $answer['status'], $route );
			$this->assertArrayNotHasKey( 'data', $answer['body'], 'Nothing but the refusal.' );
			$this->assertArrayNotHasKey( 'live', $answer['body'] );
			$this->assertFalse( wp_cache_get( Cache::key( $intruder, StoreView::STORE, $o['license']['id'] . ':' . $o['id'] . ':' . $tab, 'en' ), Cache::GROUP ), 'Nothing cached for them.' );
		}

		$this->assertSame( 0, count( $this->django_calls() ), 'The tenant was never asked for them.' );
	}

	public function test_a_support_viewer_is_refused_as_the_classic_area_is_owner_only(): void {
		$o     = $this->owner();
		$admin = self::factory()->user->create( array( 'role' => 'administrator' ) );
		get_userdata( $admin )->add_cap( 'manage_woocommerce' );
		wp_set_current_user( $admin );
		$query = array( 'license' => (string) $o['license']['id'], 'odoowoo_support' => '1', '_wpnonce' => wp_create_nonce( 'odoowoo_support_' . $o['license']['id'] ) );
		$this->assertTrue( Support::arrived( $query, $admin ) );
		Context::reset();
		$this->assertSame( 'support', Context::for_user( $admin, (int) $o['license']['id'] )->mode(), 'A support session is on.' );

		$this->assertSame( 403, $this->answer( $admin, 'odoowoo/' . $o['store'] )['status'] );
		$this->assertSame( 0, count( $this->django_calls() ) );
	}

	public function test_the_owner_of_another_licence_cannot_reach_a_store_by_naming_it(): void {
		$a = $this->owner( 'A shop' );
		$b = $this->owner( 'B shop' );

		$this->assertSame( 403, $this->answer( $b['user'], 'odoowoo/' . $a['store'] )['status'] );
		$this->assertSame( 403, $this->answer( $a['user'], 'odoowoo/' . $b['store'] )['status'] );
		$this->assertSame( 200, $this->answer( $b['user'], 'odoowoo/' . $b['store'] )['status'] );
	}

	public function test_two_customers_never_share_a_cached_value(): void {
		$a = $this->owner( 'A shop' );
		$b = $this->owner( 'B shop' );

		foreach ( array( $a, $b ) as $o ) {
			$this->assertSame( 200, $this->answer( $o['user'], 'odoowoo/' . $o['store'] )['status'] );
			$this->assertSame( 200, $this->answer( $o['user'], 'odoowoo' )['status'] );
		}

		$key_a = Cache::key( $a['user'], StoreView::STORE, $a['license']['id'] . ':' . $a['id'] . ':connections', 'en' );
		$key_b = Cache::key( $b['user'], StoreView::STORE, $b['license']['id'] . ':' . $b['id'] . ':connections', 'en' );
		$this->assertNotSame( $key_a, $key_b );
		$this->assertSame( $a['user'], wp_cache_get( $key_a, Cache::GROUP )['uid'] );
		$this->assertSame( $b['user'], wp_cache_get( $key_b, Cache::GROUP )['uid'] );

		$list_a = Cache::key( $a['user'], StoreView::LIST, '', 'en' );
		$list_b = Cache::key( $b['user'], StoreView::LIST, '', 'en' );
		$this->assertNotSame( $list_a, $list_b );

		// The list shows each customer their own stores and nobody else's.
		$mine = $this->answer( $a['user'], 'odoowoo' )['body']['live']['licenses'];
		$this->assertCount( 1, $mine );
		$this->assertSame( (int) $a['license']['id'], (int) $mine[0]['id'] );
	}

	// -- What is in the answers ---------------------------------------------------------------------------

	public function test_no_secret_is_in_any_answer_whatever_django_holds(): void {
		$o      = $this->owner();
		$tenant = $this->tenant( $o['license'] );
		$base   = 'GET dashboards/' . $o['id'] . '/';

		// DashboardDetailView never returns keys; a stored connection comes back by the browser's own read (Map filters it), never here.
		$this->map[ $base . 'woo-keys/' ]     = array( 200, array( 'consumer_key' => 'ck_visible', 'consumer_secret' => 'cs_SECRET_VALUE', 'has_consumer_secret' => true ) );
		$this->map[ $base . 'odoo-settings/' ] = array( 200, array( 'odoo_password' => 'pw_SECRET_VALUE', 'middleware_api_key' => 'mk_SECRET_VALUE' ) );
		$this->django_map( $this->map );

		$all = array();

		foreach ( Tabs::SLUGS as $tab ) {
			$all[] = $this->answer( $o['user'], 'odoowoo/' . $o['store'] . '/' . $tab );
		}

		$all[] = $this->answer( $o['user'], 'odoowoo' );
		$json  = (string) wp_json_encode( $all );

		foreach ( array( 'cs_SECRET_VALUE', 'pw_SECRET_VALUE', 'mk_SECRET_VALUE', self::SECRET, $tenant, 'consumer_secret', 'odoo_password' ) as $needle ) {
			$this->assertStringNotContainsString( $needle, $json, $needle );
		}

		$this->assertStringNotContainsString( 'http://127.0.0.1:8101', $json, 'Not the address of Django either.' );
	}

	public function test_the_cached_part_is_the_classic_words_and_editor_configs_for_each_tab(): void {
		$o     = $this->owner();
		$cards = Registry::cards();

		foreach ( Tabs::SLUGS as $tab ) {
			$data = $this->answer( $o['user'], 'odoowoo/' . $o['store'] . '/' . $tab )['body']['data'];

			$this->assertSame( $tab, $data['tab'] );
			$this->assertSame( Words::card_list( $tab ), $data['cards'], $tab );

			// The words are the ones the classic page prints for the same cards, merged the way the classic page merges them.
			$expected = Renderer::core_strings();

			foreach ( array_merge( array( 'dashboard-header' ), Tabs::cards( $tab ) ) as $name ) {
				foreach ( (array) $cards[ $name ]['strings'] as $key => $value ) {
					$expected[ $key ] = $value;
				}
			}

			$this->assertSame( $expected, $data['t'], $tab );

			foreach ( $data['cards'] as $card ) {
				$this->assertSame( $cards[ $card['name'] ]['title'], $card['title'] );

				if ( Mappings::is_card( $card['name'] ) ) {
					$this->assertSame( Mappings::config( $card['name'] ), $card['config'], 'The editor config is the classic one.' );
				} else {
					$this->assertArrayNotHasKey( 'config', $card );
				}
			}
		}

		$titles = array();

		foreach ( $this->answer( $o['user'], 'odoowoo/' . $o['store'] )['body']['data']['tabs'] as $tab ) {
			$titles[ $tab['slug'] ] = $tab['title'];
		}

		$this->assertSame( Words::tab_titles(), $titles );
		unset( $titles['settings'] );
		$this->assertSame( Tabs::titles(), $titles, 'The classic tabs in the same order, with Settings added after the first.' );
	}

	public function test_the_list_is_the_classic_licence_summary_with_each_stores_address(): void {
		$o    = $this->owner();
		$live = $this->answer( $o['user'], 'odoowoo' )['body']['live'];

		Context::reset();
		Routes::reset();
		$summary = Routes::license_summary( Context::for_user( $o['user'], (int) $o['license']['id'] ) );

		$this->assertCount( 1, $live['licenses'] );
		$got = $live['licenses'][0];
		$this->assertSame( $o['store'], $got['dashboards'][0]['store'] );
		unset( $got['dashboards'][0]['store'], $summary['dashboards'][0]['store'] );
		$this->assertSame( $summary, $got, 'Same facts as the classic list card reads.' );
		$this->assertSame( 'Test shop', $got['dashboards'][0]['name'] );
		$this->assertSame( 5, $got['limit'] );
	}

	public function test_the_dashboards_own_reply_goes_through_the_portals_mapper_and_is_never_cached(): void {
		$o = $this->owner( 'First name' );

		$first = $this->answer( $o['user'], 'odoowoo/' . $o['store'] );
		$this->assertTrue( $first['body']['live']['detail']['ok'] );
		$this->assertSame( 'First name', $first['body']['live']['detail']['data']['name'] );
		$this->assertSame( $o['id'], $first['body']['live']['dashboard'] );
		$this->assertTrue( $first['body']['live']['can_write'] );
		$this->assertTrue( $first['body']['live']['can_read'] );
		$this->assertTrue( $first['body']['live']['brand_sync'] );

		// A rename in Django shows at once: the live part is read on every request, the cached part is unchanged.
		$row            = $this->map[ 'GET dashboards/' . $o['id'] . '/' ][1];
		$row['name']    = 'Second name';
		$row['enabled'] = false;
		$this->map[ 'GET dashboards/' . $o['id'] . '/' ] = array( 200, $row );
		$this->django_map( $this->map );

		$second = $this->answer( $o['user'], 'odoowoo/' . $o['store'] );
		$this->assertSame( 'Second name', $second['body']['live']['detail']['data']['name'] );
		$this->assertFalse( $second['body']['live']['detail']['data']['enabled'] );
		$this->assertSame( $first['body']['data'], $second['body']['data'], 'The words and tabs came from the cache.' );
	}

	public function test_the_gift_cards_flag_is_in_the_live_part_for_the_tab_gate(): void {
		$o = $this->owner( 'Gift shop', array( 'show_gift_cards' => true ) );

		$live = $this->answer( $o['user'], 'odoowoo/' . $o['store'] . '/gift-cards' )['body']['live'];
		$this->assertTrue( $live['detail']['data']['show_gift_cards'] );
		$this->assertTrue( Dashboards::gift_cards( Context::for_user( $o['user'], (int) $o['license']['id'] ), $o['id'] ), 'The classic rule agrees.' );

		$data = $this->answer( $o['user'], 'odoowoo/' . $o['store'] . '/gift-cards' )['body']['data'];
		$this->assertSame( Words::gift_fields(), $data['fields'] );
		$this->assertSame( Words::gift_words(), $data['w'] );
	}

	// -- Responses -----------------------------------------------------------------------------------------

	public function test_a_dashboard_django_does_not_know_is_not_found_and_says_so(): void {
		$o = $this->owner();
		// DashboardDetailView.get raises NotFound("Dashboard not found.") (views.py line 2791): DRF's {"detail": ...} with 404.
		$this->map[ 'GET dashboards/' . $o['id'] . '/' ] = array( 404, array( 'detail' => 'Dashboard not found.' ) );
		$this->django_map( $this->map );

		$live = $this->answer( $o['user'], 'odoowoo/' . $o['store'] )['body']['live'];
		$this->assertFalse( $live['detail']['ok'] );
		$this->assertSame( 'dashboard_not_found', $live['detail']['code'] );
		$this->assertSame( \OdooWooPortal\Account\Area::not_found_text(), $this->answer( $o['user'], 'odoowoo/' . $o['store'] )['body']['data']['notFound'] );
	}

	public function test_a_store_that_is_not_in_the_tenant_is_missing_and_gets_no_detail_call(): void {
		$o = $this->owner();

		$live = $this->answer( $o['user'], 'odoowoo/' . $o['license']['id'] . '-9999' )['body']['live'];
		$this->assertTrue( $live['missing'] );
		$this->assertSame( 0, $live['dashboard'] );
		$this->assertNull( $live['detail'] );

		$paths = array_map( static fn( $c ) => $c['path_and_query'], $this->django_calls() );
		$this->assertNotContains( '/api/dashboards/9999/', $paths );
	}

	public function test_django_down_gives_the_neutral_message_not_a_crash(): void {
		$o = $this->owner();
		$this->map[ 'GET dashboards/' . $o['id'] . '/' ] = array( 500, 'boom' );
		$this->django_map( $this->map );
		$this->acknowledge_blocked_http();

		$answer = $this->answer( $o['user'], 'odoowoo/' . $o['store'] );
		$this->assertSame( 200, $answer['status'] );
		$this->assertFalse( $answer['body']['live']['detail']['ok'] );
		$this->assertStringNotContainsString( 'boom', (string) wp_json_encode( $answer ) );
		$this->assertNotSame( '', $answer['body']['live']['detail']['message'] );
	}

	public function test_a_plan_that_is_getting_ready_gets_its_notice_and_no_calls(): void {
		$license = $this->odoowoo_license( array(), 'provisioning' );
		$this->django_map( array() );
		Context::reset();

		$store  = $license['id'] . '-1';
		$answer = $this->answer( (int) $license['user_id'], 'odoowoo/' . $store );
		$live   = $answer['body']['live'];

		$this->assertSame( 200, $answer['status'] );
		$this->assertFalse( $live['can_read'] );
		$this->assertFalse( $live['can_write'] );
		$this->assertSame( 'Getting ready…', $live['notice'] );
		$this->assertSame( 0, $live['dashboard'] );
		$this->assertSame( 0, count( $this->django_calls() ), 'A plan that is getting ready makes no call.' );
	}

	public function test_a_paused_plan_can_be_read_but_not_changed_and_says_why(): void {
		$o = $this->owner();
		Resource::for_license( (int) $o['license']['id'] )->set( array( 'state' => 'paused' ) );
		Context::reset();

		$live = $this->answer( $o['user'], 'odoowoo/' . $o['store'] )['body']['live'];
		$this->assertTrue( $live['can_read'], 'Reads are allowed while paused.' );
		$this->assertFalse( $live['can_write'] );
		$this->assertTrue( $live['can_verify'], 'Verify follows the owner who can read.' );
		$this->assertStringContainsString( 'paused', $live['notice'] );
		$this->assertTrue( $live['detail']['ok'] );
	}

	// -- Route parsing ------------------------------------------------------------------------------------

	public function test_the_routes_the_view_answers(): void {
		$view = new StoreView();

		$this->assertSame( array( 'name' => 'odoowoo', 'arg' => '' ), $view->route( array( 'odoowoo' ) ) );
		$this->assertSame( array( 'name' => 'odoowoo-store', 'arg' => '12:shop:connections' ), $view->route( array( 'odoowoo', '12-shop' ) ) );
		$this->assertSame( array( 'name' => 'odoowoo-store', 'arg' => '12:my-shop-2:mappings' ), $view->route( array( 'odoowoo', '12-my-shop-2', 'mappings' ) ) );
		$this->assertSame( array( 'name' => 'odoowoo-store', 'arg' => '7:41:logs' ), $view->route( array( 'odoowoo', '7-41', 'logs' ) ) );
		$this->assertSame( 'gift-cards', explode( ':', $view->route( array( 'odoowoo', '7-shop', 'gift-cards' ) )['arg'] )[2] );
		$this->assertSame( '7:shop:connections', $view->route( array( 'odoowoo', '7-shop', 'nonsense' ) )['arg'], 'An unknown tab is the first tab, as in the classic area.' );

		foreach ( array(
			array(),
			array( 'servers' ),
			array( 'servers', '12-shop' ),
			array( 'odoowoo', 'shop' ),
			array( 'odoowoo', '12' ),
			array( 'odoowoo', '-shop' ),
			array( 'odoowoo', 'x-12' ),
			array( 'odoowoo', '12-' ),
			array( 'odoowoo', '12-Shop' ),
			array( 'odoowoo', '12-shop', 'logs', 'extra' ),
			array( 'odoowoo', '1234567890-shop' ),
		) as $segments ) {
			$this->assertNull( $view->route( $segments ), implode( '/', $segments ) );
		}

		$this->assertSame( array( 7, 'shop' ), StoreView::parse_store( '7-shop' ) );
		$this->assertNull( StoreView::parse_store( 'shop' ) );
	}

	public function test_the_view_is_registered_with_its_scripts_strings_and_long_cache(): void {
		$names = array_map( static fn( $view ) => get_class( $view ), Router::views() );
		$this->assertContains( StoreView::class, $names );
		$this->assertContains( 'odoowoo', apply_filters( 'beltoft_services_v2_long_cached', array() ) );

		$files = apply_filters( 'beltoft_services_v2_script_files', array() );
		$this->assertNotEmpty( $files );

		foreach ( $files as $file ) {
			$this->assertFileExists( $file['file'] );
			$this->assertStringEndsWith( '.js', $file['file'] );
		}

		$words = apply_filters( 'beltoft_services_v2_strings', array() );
		$this->assertSame( 'OdooWoo', $words['ow_title'] );
		$this->assertNotSame( '', $words['ow_failed'] );
		$this->assertSame( array( array( 'label' => 'OdooWoo', 'route' => 'odoowoo', 'order' => 120 ) ), ( new StoreView() )->menu() );
	}

	// -- The words and fields are the classic templates' ---------------------------------------------------

	/**
	 * Every literal in a list of words, flattened.
	 *
	 * @param array<mixed> $words Words.
	 * @return array<int, string>
	 */
	private function literals( array $words ): array {
		$out = array();

		array_walk_recursive( $words, static function ( $value ) use ( &$out ): void {
			$out[] = (string) $value;
		} );

		return $out;
	}

	public function test_the_sync_and_gift_words_are_the_classic_templates_literals(): void {
		$dir = dirname( __DIR__ ) . '/templates/cards/';

		foreach ( array(
			'manual-sync.php' => $this->literals( Words::sync() ),
			'gift-cards.php'  => $this->literals( Words::gift_words() ),
		) as $file => $words ) {
			$source = (string) file_get_contents( $dir . $file );

			foreach ( $words as $word ) {
				if ( 'Save' === $word ) {
					continue;
				}

				$this->assertStringContainsString( str_replace( "'", "\\'", $word ), $source, $file . ': ' . $word );
			}
		}
	}

	public function test_the_gift_fields_are_the_classic_forms_fields_in_order_with_their_words(): void {
		$source = (string) file_get_contents( dirname( __DIR__ ) . '/templates/cards/gift-cards.php' );
		$words  = Words::gift_words();
		$lit    = "'((?:[^'\\\\]|\\\\.)*)'";
		$found  = array();

		preg_match_all( '/\$odoowoo_(check|select|text)\( \'([a-z_]+)\', esc_html__\( ' . $lit . ", 'odoowoo-portal' \)(?:, esc_html__\( " . $lit . ", 'odoowoo-portal' \))?(?:, '([^']*)')?/", $source, $m, PREG_SET_ORDER );

		foreach ( $m as $hit ) {
			$found[ $hit[2] ] = array(
				'kind'  => $hit[1],
				'label' => stripslashes( $hit[3] ),
				'help'  => isset( $hit[4] ) ? stripslashes( $hit[4] ) : '',
				'ph'    => $hit[5] ?? '',
			);
		}

		$names = array();

		foreach ( Words::gift_fields() as $field ) {
			$names[] = $field['name'];

			if ( 'fixed' === $field['kind'] ) {
				$this->assertStringContainsString( 'name="expiry_vat"', $source );
				$this->assertSame( 'VAT on a release', $words[ $field['label'] ] );
				continue;
			}

			$this->assertArrayHasKey( $field['name'], $found, $field['name'] );
			$this->assertSame( $found[ $field['name'] ]['kind'], $field['kind'], $field['name'] );
			$this->assertSame( $found[ $field['name'] ]['label'], $words[ $field['label'] ], $field['name'] );

			if ( isset( $field['help'] ) ) {
				$this->assertSame( $found[ $field['name'] ]['help'], $words[ $field['help'] ], $field['name'] );
			}

			if ( isset( $field['placeholder'] ) ) {
				$this->assertSame( $found[ $field['name'] ]['ph'], $field['placeholder'], $field['name'] );
			}
		}

		$this->assertSame( array_values( array_diff( array_keys( $found ), array() ) ), array_values( array_diff( $names, array( 'expiry_vat' ) ) ), 'The same fields in the same order.' );
	}

	public function test_no_two_cards_of_a_tab_use_one_word_key_for_different_texts(): void {
		$cards = \OdooWooPortal\Cards\Registry::cards();

		foreach ( array_keys( \OdooWooPortal\Tabs::titles() ) as $tab ) {
			$seen = array();

			foreach ( \OdooWooPortal\Tabs::cards( $tab ) as $name ) {
				foreach ( (array) ( $cards[ $name ]['strings'] ?? array() ) as $key => $value ) {
					$this->assertSame( $seen[ $key ] ?? $value, $value, $key . ' of ' . $name . ' would replace another card\'s text: the words of a tab are merged.' );
					$seen[ $key ] = $value;
				}
			}
		}
	}

	public function test_the_settings_cards_are_a_tab_of_their_own_and_no_card_is_lost(): void {
		$this->assertSame( array( 'connections', 'settings', 'mappings', 'gift-cards', 'sync', 'logs' ), array_keys( Words::tab_titles() ) );
		$this->assertSame( array( 'woo-connection', 'odoo-connection' ), Words::cards( 'connections' ) );
		$this->assertSame( array( 'woo-settings', 'odoo-settings', 'dashboard-settings' ), Words::cards( 'settings' ) );
		$this->assertSame( \OdooWooPortal\Tabs::cards( 'connections' ), array_merge( Words::cards( 'connections' ), Words::cards( 'settings' ) ), 'Together they are the classic first tab.' );
		$this->assertSame( 'connections', Words::valid_tab( 'nonsense' ) );
		$this->assertSame( '7:shop:settings', ( new StoreView() )->route( array( 'odoowoo', '7-shop', 'settings' ) )['arg'] );
	}

	public function test_every_odoo_setting_stands_in_one_group_that_has_a_heading(): void {
		$groups = array_column( Words::odoo_settings_groups(), 'title', 'slug' );
		$names  = array();

		foreach ( Words::odoo_settings_fields() as $field ) {
			$this->assertArrayHasKey( $field['group'], $groups, $field['name'] . ' is in a group without a heading.' );
			$this->assertNotContains( $field['name'], $names, $field['name'] . ' is listed twice.' );
			$names[] = $field['name'];
		}

		$this->assertCount( 30, $names, 'The classic form has thirty settings below the connection.' );
		$this->assertSame( array( 'advanced' ), array_column( array_filter( Words::odoo_settings_groups(), static fn( $g ) => $g['folded'] ), 'slug' ) );
	}

	public function test_the_odoo_settings_fields_are_the_classic_forms_and_every_word_exists(): void {
		$source = (string) file_get_contents( dirname( __DIR__ ) . '/templates/cards/odoo-settings.php' );
		$t      = Words::merged( array( 'odoo-settings' ) );
		$names  = array();

		foreach ( Words::odoo_settings_fields() as $field ) {
			$names[] = $field['name'];
			$this->assertStringContainsString( "'" . $field['name'] . "'", $source . "\n'confirm_pending_orders' 'capture_stage' 'quantity_settings' 'odoo_order_pricelist_id'", $field['name'] );
			$this->assertNotSame( '', $t[ 'label_' . $field['name'] ] ?? '', 'label ' . $field['name'] );
			$this->assertNotSame( '', $t[ 'help_' . $field['name'] ] ?? '', 'help ' . $field['name'] );

			foreach ( (array) ( $field['options'] ?? array() ) as $option ) {
				$this->assertNotSame( '', $t[ $option[1] ] ?? '', $option[1] );
			}
		}

		$this->assertSame( 'confirm_pending_orders', $names[ array_search( 'capture_stage', $names, true ) + 1 ], 'The confirm tick follows the capture stage.' );
		$this->assertCount( 30, array_unique( $names ) );
		$this->assertContains( 'odoo_order_pricelist_id', $names );
	}

	public function test_the_apps_list_is_told_where_an_odoowoo_app_has_its_page_and_other_apps_are_left_alone(): void {
		$this->assertNotFalse( has_filter( 'beltoft_services_v2_app_route', array( \OdooWooPortal\V2\Hooks::class, 'app_route' ) ) );
		$this->assertSame( 'kept', \OdooWooPortal\V2\Hooks::app_route( 'kept', null, array() ), 'No licence, no page of ours.' );
		$this->assertSame( '', \OdooWooPortal\V2\Hooks::app_route( '', null, array( 'id' => 1, 'product_slug' => 'another-app' ) ), 'Another app keeps its own.' );
	}
}
