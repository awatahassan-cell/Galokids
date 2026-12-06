<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The fixed-amount discount added to the bulk discount endpoint, and what
 * happens when a request does not say what to do.
 */
class BulkDiscountFixedAmountTest extends TestCase
{
    use RefreshDatabase;

    private function product(float $price, ?float $discount = null): Product
    {
        return Product::create(['name' => 'P' . uniqid(), 'price' => $price, 'discount_price' => $discount, 'gender' => 0, 'is_active' => true]);
    }

    private function discount(array $body)
    {
        return $this->actingAs(User::factory()->create(['role' => 1]))->postJson('/api/products/bulk-discount', $body);
    }

    public function test_a_fixed_amount_comes_off_every_product_and_the_list_price_is_untouched(): void
    {
        $a = $this->product(20000);
        $b = $this->product(5000);

        $r = $this->discount(['discount_type' => 'fixed', 'amount' => 3000, 'scope' => 'all'])->assertOk()->json();

        $this->assertSame(2, $r['affected']);
        $this->assertEquals(17000, $a->fresh()->discount_price);
        $this->assertEquals(2000, $b->fresh()->discount_price);
        $this->assertEquals(20000, $a->fresh()->price);
    }

    public function test_an_amount_that_would_make_a_product_free_or_negative_is_skipped_not_applied(): void
    {
        $cheap = $this->product(2000);

        $r = $this->discount(['discount_type' => 'fixed', 'amount' => 2500, 'scope' => 'all'])->assertOk()->json();

        $this->assertSame(0, $r['affected']);
        $this->assertSame(1, $r['skipped_too_small']);
        $this->assertNull($cheap->fresh()->discount_price);
    }

    public function test_a_request_that_names_no_discount_does_not_silently_strip_every_discount(): void
    {
        $p = $this->product(20000, 15000);

        // No percent, no amount: "remove discounts" must be asked for, not guessed.
        $this->discount(['scope' => 'all'])->assertStatus(422);

        $this->assertEquals(15000, $p->fresh()->discount_price);
    }

    public function test_zero_still_means_remove_when_it_is_said_explicitly(): void
    {
        $p = $this->product(20000, 15000);

        $this->discount(['discount_type' => 'fixed', 'amount' => 0, 'scope' => 'all'])->assertOk();
        $this->assertNull($p->fresh()->discount_price);
    }
}
