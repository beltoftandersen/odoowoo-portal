<?php
/**
 * The scripts of the OdooWoo area of the v2 dashboard: text is never HTML, lines stay short, every file the hook lists exists.
 *
 * @package OdooWooPortal
 */

namespace OdooWooPortal\Tests;

use OdooWooPortal\V2\Hooks;

/**
 * Rules of the v2 dashboard (the contract in beltoft-services .internal/areas/dashboard-v2.md) checked on this area's own scripts.
 */
final class V2ScriptsTest extends \WP_UnitTestCase {

	/**
	 * The area's own scripts.
	 *
	 * @return array<int, string>
	 */
	private function own(): array {
		$files = glob( dirname( __DIR__ ) . '/assets/v2/*.js' );

		return false === $files ? array() : $files;
	}

	public function test_text_is_put_in_as_text_never_as_html(): void {
		$this->assertNotEmpty( $this->own() );

		foreach ( $this->own() as $file ) {
			$source = (string) file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents

			foreach ( array( 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', '.html(' ) as $needle ) {
				$this->assertStringNotContainsString( $needle, $source, basename( $file ) . ' uses ' . $needle );
			}
		}
	}

	public function test_lines_are_under_160_characters(): void {
		foreach ( $this->own() as $file ) {
			foreach ( (array) file( $file ) as $n => $line ) {
				$this->assertLessThan( 160, strlen( rtrim( (string) $line, "\r\n" ) ), basename( $file ) . ':' . ( $n + 1 ) );
			}
		}
	}

	public function test_no_script_makes_a_route_of_its_own_and_every_listed_file_exists(): void {
		foreach ( $this->own() as $file ) {
			$source = (string) file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents

			$this->assertStringNotContainsString( 'beltoft-services/v1', $source, basename( $file ) . ' calls a v2-only route' );
			$this->assertStringNotContainsString( 'fetch(', $source, basename( $file ) . ' fetches by itself: actions go through core.api' );
		}

		foreach ( Hooks::SCRIPTS as $relative ) {
			$this->assertFileExists( dirname( __DIR__ ) . '/' . $relative );
		}

		$own = array_map( 'basename', $this->own() );

		foreach ( $own as $name ) {
			$this->assertContains( 'assets/v2/' . $name, Hooks::SCRIPTS, $name . ' is not loaded' );
		}
	}
}
