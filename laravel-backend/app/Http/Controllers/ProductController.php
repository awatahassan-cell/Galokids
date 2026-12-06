<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Support\ActivityLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        // `light=1` skips the reviews. The inventory audit pulls the whole
        // catalogue and only needs stock and prices — shipping every review of
        // every product made that response many times larger than necessary.
        $query = $request->boolean('light')
            ? Product::with('variations')
            : Product::with(['variations', 'reviews']);

        // Products taken off the website stay off it.
        //
        // The back office may ask to see them — that is what the products
        // screen is for — but a shopper may not, however they ask. The tests
        // below the request were being trusted for everyone: a stranger adding
        // `?include_inactive=1` got the hidden products, and `?is_active=0`
        // handed them a list of exactly what the shop had taken down, which is
        // the one thing deactivating a product is meant to prevent.
        if (!Product::viewerIsPrivileged()) {
            $query->visibleToShoppers();
        } elseif ($request->has('is_active') && $request->is_active !== '' && $request->is_active !== 'all') {
            // Only the panel may narrow to one side or the other.
            $query->where('is_active', $request->boolean('is_active'));
        }

        // Note what the panel does NOT get: an active-only default. It lists
        // every product, deactivated ones included, because the switch that
        // turns one back on lives on its row — filter them out of the default
        // list and the product disappears from the only screen that could
        // restore it. The inventory audit and the purchases picker read the
        // same list and need the hidden stock counted too.

        // Only what changed since the till last synced.
        //
        // An offline POS keeps the whole catalogue on the device. Re-reading
        // all of it on every sync is a long wait on a shop's connection and
        // most of it has not moved; this asks for the difference. Ordered
        // oldest-first so a till that is many pages behind can walk forward
        // and remember where it got to.
        if ($request->filled('updated_since')) {
            try {
                $since = \Carbon\Carbon::parse($request->input('updated_since'));
            } catch (\Throwable $e) {
                abort(response()->json([
                    'message' => 'updated_since must be a date.',
                ], 422));
            }

            $query->where('products.updated_at', '>', $since)->reorder('products.updated_at');
        }

        // Filter by category_id
        if ($request->has('category_id') && $request->category_id != '') {
            $query->where('category_id', $request->category_id);
        }

        // Filter by gender if column exists safely
        if ($request->has('gender') && $request->gender != '') {
            if (\Illuminate\Support\Facades\Schema::hasColumn('products', 'gender')) {
                $query->where('gender', $request->gender);
            }
        }

        // Filter by in_stock
        if ($request->has('in_stock') && $request->in_stock == '1') {
            $query->whereHas('variations', function ($q) {
                $q->where('stock_quantity', '>', 0);
            });
        }

        // Filter by colors
        if ($request->has('colors') && is_array($request->colors) && count($request->colors) > 0) {
            $query->whereHas('variations', function ($q) use ($request) {
                $q->whereIn('color', $request->colors);
            });
        }

        // Filter by sizes
        if ($request->has('sizes') && is_array($request->sizes) && count($request->sizes) > 0) {
            $query->whereHas('variations', function ($q) use ($request) {
                $q->whereIn('size', $request->sizes);
            });
        }

        // Name, description, the product's own barcode, and the barcode of any
        // one of its variations.
        //
        // A product's barcode is its `sku` column — `barcode` on the model is
        // an accessor over it, and the panel writes the two together. There is
        // no `products.barcode` column, so matching one asked the database for
        // a field it does not have: on MySQL that is an error, and every
        // search in the shop and the panel came back as a 500. SQLite quietly
        // read it as the text "barcode" instead, which is why it looked fine.
        if ($request->has('search') && $request->search != '') {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('name_ku', 'like', "%{$search}%")
                  ->orWhere('name_ar', 'like', "%{$search}%")
                  ->orWhere('sku', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%")
                  ->orWhere('description_ku', 'like', "%{$search}%")
                  ->orWhere('description_ar', 'like', "%{$search}%")
                  ->orWhereHas('variations', function ($vq) use ($search) {
                      $vq->where('barcode', 'like', "%{$search}%")
                         ->orWhere('sku', 'like', "%{$search}%")
                         ->orWhere('color', 'like', "%{$search}%")
                         ->orWhere('size', 'like', "%{$search}%");
                  })
                  ->orWhereHas('category', function ($cq) use ($search) {
                      $cq->where('name', 'like', "%{$search}%")
                         ->orWhere('name_ku', 'like', "%{$search}%")
                         ->orWhere('name_ar', 'like', "%{$search}%");
                  });
            });
        }

        // Price range filter (uses the effective selling price where discounted)
        if ($request->filled('min_price')) {
            $query->whereRaw('COALESCE(discount_price, price) >= ?', [(float) $request->min_price]);
        }
        if ($request->filled('max_price')) {
            $query->whereRaw('COALESCE(discount_price, price) <= ?', [(float) $request->max_price]);
        }

        // Sorting (whitelisted to avoid SQL injection via ORDER BY).
        //
        // A delta sync has already chosen its order — oldest change first, so
        // a till many pages behind can walk forward — and must not have it
        // overwritten here.
        switch ($request->filled('updated_since') ? '__delta__' : $request->input('sort')) {
            case '__delta__':
                break;

            case 'price_asc':
                $query->orderByRaw('COALESCE(discount_price, price) ASC');
                break;
            case 'price_desc':
                $query->orderByRaw('COALESCE(discount_price, price) DESC');
                break;
            case 'name_asc':
                $query->orderBy('name', 'asc');
                break;
            case 'oldest':
                $query->orderBy('created_at', 'asc');
                break;
            case 'newest':
            default:
                if ($request->filled('search')) {
                    $s = trim($request->search);
                    $query->orderByRaw("CASE 
                        WHEN sku = ? THEN 1
                        WHEN sku LIKE ? THEN 2
                        ELSE 3
                    END", [$s, "{$s}%"]);
                }
                $query->orderBy('created_at', 'desc');
                break;
        }

        // Pagination. The page size is clamped so one request can't be made to
        // pull the entire table (the inventory audit pages through it instead).
        if ($request->has('page')) {
            $limit = max(1, min((int) $request->input('limit', 10), 100));

            return response()->json($query->paginate($limit));
        }

        // No page requested: unchanged behaviour, return the full result set.
        return response()->json($query->get());
    }

    public function show($id)
    {
        $product = Product::with(['variations', 'reviews'])->findOrFail($id);

        // Hidden from the list means hidden here too.
        //
        // Only the listing was filtered, so a product taken off the website was
        // still served in full at its own address — and its id is one more than
        // its neighbour's. A shopper who should not see it gets the same answer
        // as for a product that does not exist.
        $viewer = auth('sanctum')->user();

        if ($product->is_active === false && !Product::viewerIsPrivileged()) {
            abort(404);
        }

        return response()->json($product);
    }

    /**
     * Public: best-selling products by quantity sold on non-cancelled orders.
     * Falls back to newest products when there are not enough sales yet.
     */
    public function bestSellers(Request $request)
    {
        $limit = min((int) $request->input('limit', 10), 20);

        $topIds = \App\Models\OrderItem::whereNotNull('product_id')
            ->whereHas('order', function ($q) {
                $q->where('status', '!=', 'cancelled');
            })
            ->select('product_id', \Illuminate\Support\Facades\DB::raw('SUM(quantity) as sold'))
            ->groupBy('product_id')
            ->orderByDesc('sold')
            ->limit($limit)
            ->pluck('product_id')
            ->all();

        // The storefront's homepage strip. A product the shop has taken down
        // must not reappear here, and the "top up with the newest" branch
        // below would otherwise put a just-deactivated one straight in front
        // of every shopper.
        $products = Product::with(['variations', 'reviews'])
            ->visibleToViewer()
            ->whereIn('id', $topIds ?: [0])
            ->get()
            ->sortBy(function ($p) use ($topIds) {
                return array_search($p->id, $topIds);
            })->values();

        // Top up with newest products if there aren't enough sales-based results.
        if ($products->count() < $limit) {
            $fill = Product::with(['variations', 'reviews'])
                ->visibleToViewer()
                ->whereNotIn('id', $products->pluck('id')->all() ?: [0])
                ->orderByDesc('created_at')
                ->limit($limit - $products->count())
                ->get();
            $products = $products->concat($fill);
        }

        return response()->json($products);
    }

    private function checkStaffOrAdmin(Request $request)
    {
        // 1 = admin, 2 = cashier, 3 = staff (see App\Support\Roles).
        $this->requirePrivileged($request);
    }

    private function validateProduct(Request $request, bool $partial = false, ?Product $existing = null)
    {
        $req = $partial ? 'sometimes|required' : 'required';
        $data = $request->validate([
            'name' => $req . '|string|max:255',
            'name_ku' => 'nullable|string|max:255',
            'name_ar' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'description_ku' => 'nullable|string',
            'description_ar' => 'nullable|string',
            'price' => $req . '|numeric|min:0',
            // Compared against the price by hand below, not with `lte:price`.
            //
            // `lte` resolves the other field from the request alone, so editing
            // only the discount of an existing product — the request then
            // carries no `price` — made the rule compare against nothing and
            // fail every time: "discount must be less than or equal to price"
            // for a 100 discount on a 5,000 product.
            'discount_price' => 'nullable|numeric|min:0',
            'cost' => 'nullable|numeric|min:0',
            'image_url' => 'nullable|string',
            'images' => 'nullable|array',
            'images.*' => 'nullable|string',
            'category_id' => 'nullable|integer|exists:categories,id',
            'gender' => 'nullable|integer|in:0,1,2',
            'sku' => 'nullable|string|max:255',
            'barcode' => 'nullable|string|max:255',
            'is_active' => 'nullable|boolean',
        ]);

        // "No discount" must be stored as NULL. A 0 here used to mean the item
        // was priced at zero, because the order code read
        // `discount_price ?? price` and 0 is not null — i.e. free products.
        if (array_key_exists('discount_price', $data)
            && ($data['discount_price'] === '' || $data['discount_price'] === null || (float) $data['discount_price'] <= 0)) {
            $data['discount_price'] = null;
        }

        // Lowering the price under an existing discount, without touching the
        // discount, would leave the "discount" dearer than the price: checkout
        // charges the discount price whenever there is one. Such a discount no
        // longer discounts anything, so it goes.
        if ($existing
            && array_key_exists('price', $data)
            && !array_key_exists('discount_price', $data)
            && $existing->discount_price !== null
            && (float) $existing->discount_price >= (float) $data['price']) {
            $data['discount_price'] = null;
        }

        // A discount above the normal price would charge the customer MORE than
        // the price shown struck through next to it. The price to compare
        // against is the one being saved, or — when this edit does not touch
        // the price — the one the product already has.
        if (!empty($data['discount_price'])) {
            $priceToBeat = $data['price'] ?? $existing?->price;

            if ($priceToBeat !== null && (float) $data['discount_price'] > (float) $priceToBeat) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'discount_price' => ['نرخی داشکاندن نابێت لە نرخی ئاسایی زیاتر بێت.'],
                ]);
            }
        }

        // `gender` and `cost` are NOT NULL in the database, with a default.
        //
        // A default only applies when the column is left out of the INSERT, and
        // Laravel includes every key it was handed. An empty box in the panel
        // arrives as "", which the framework turns into null before validation,
        // so `nullable` waved it through and the insert then broke the column's
        // NOT NULL — a 500, on a form the shop had filled in correctly. The
        // panel showed "saved" and the product was nowhere.
        foreach (['gender' => 0, 'cost' => 0] as $column => $fallback) {
            if (array_key_exists($column, $data) && $data[$column] === null) {
                $data[$column] = $fallback;
            }
        }

        // The barcode is where the product's code actually lives; `sku` is the
        // column holding it. Copying it only when `sku` was empty meant editing
        // the barcode of a product that already had one changed nothing.
        if (!empty($data['barcode'])) {
            $data['sku'] = $data['barcode'];
        }
        unset($data['barcode']);
        if (isset($data['images']) && is_array($data['images']) && count($data['images']) > 0) {
            if (empty($data['image_url'])) {
                $data['image_url'] = $data['images'][0];
            }
        } elseif (!empty($data['image_url']) && empty($data['images'])) {
            $data['images'] = [$data['image_url']];
        }

        return $data;
    }

    /**
     * Upload one or more product images. Stores them under public/uploads/products
     * and returns absolute URLs. Staff/admin only.
     */
    public function uploadImages(Request $request)
    {
        $this->requirePermission($request, 'products.manage');

        $request->validate([
            'images' => 'required|array|max:10',
            'images.*' => 'image|mimes:jpeg,jpg,png,webp,gif|max:10240', // 10 MB each
        ]);

        $dir = public_path('uploads/products');
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }

        // SECURITY: the stored extension is derived from the file's real type,
        // never from the uploaded filename. Taking the client's extension meant
        // an image/PHP polyglot uploaded as "evil.php" passed the image checks
        // and was then written into a web-served directory as .php.
        $allowed = [
            'image/jpeg' => 'jpg',
            'image/pjpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ];

        $urls = [];
        foreach ($request->file('images', []) as $file) {
            $mime = strtolower((string) $file->getMimeType());
            $ext = $allowed[$mime] ?? null;
            if (!$ext) {
                abort(response()->json(['message' => 'Unsupported image type.'], 422));
            }

            $name = 'p_' . date('Ymd') . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
            $file->move($dir, $name);
            // Serve through the API route (guaranteed reachable via /API/api/...),
            // which avoids shared-hosting document-root mismatches where
            // /API/uploads/... is not web-accessible.
            $urls[] = rtrim($request->root(), '/') . '/api/media/products/' . $name;
        }

        return response()->json(['urls' => $urls]);
    }

    /**
     * Public: stream an uploaded product image. Goes through Laravel routing so
     * it works regardless of how the host maps the document root.
     */
    public function media($name)
    {
        // Only allow the filenames we generate — block path traversal.
        if (!preg_match('/^[A-Za-z0-9_\.\-]+$/', $name) || str_contains($name, '..')) {
            abort(404);
        }
        $path = public_path('uploads/products/' . basename($name));
        if (!is_file($path)) {
            abort(404);
        }
        return response()->file($path, [
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }

    /**
     * Persist the color/size/stock variations sent with a product. On update we
     * replace the whole set so the edited list is exactly what is saved.
     */
    private function syncVariations(Product $product, $variations, bool $replace = false)
    {
        if (!is_array($variations)) return;

        if ($replace) {
            $product->variations()->delete();
        }

        foreach ($variations as $v) {
            if (!is_array($v)) continue;
            $color = $v['color'] ?? null;
            $size = $v['size'] ?? null;
            $stock = (int) ($v['stock_quantity'] ?? $v['stockQuantity'] ?? 0);
            $barcode = $v['barcode'] ?? $v['sku'] ?? null;
            $sku = $v['sku'] ?? $v['barcode'] ?? null;

            // Skip empty rows.
            if (($color === null || $color === '') && ($size === null || $size === '') && $stock === 0 && ($barcode === null || $barcode === '')) continue;

            $product->variations()->create([
                'color' => $color,
                'size' => $size,
                'stock_quantity' => $stock,
                'sku' => $sku,
                'barcode' => $barcode,
                'price_override' => isset($v['price_override']) ? (float) $v['price_override'] : null,
            ]);
        }
    }

    public function store(Request $request)
    {
        $this->requirePermission($request, 'products.manage');
        $product = Product::create($this->validateProduct($request));
        $this->syncVariations($product, $request->input('variations', []));

        ActivityLogger::log('product.created', 'product', $product->id, $product->name);

        return response()->json($product->load('variations'), 201);
    }

    /**
     * One percentage off the catalogue, in one step.
     *
     * Until now a sale meant opening every product and typing a new price, or
     * handing customers a coupon code. This sets each product's discount price
     * to `price − percent`, rounded to a price a shop would actually write
     * (nearest 250 dinar unless told otherwise), for everything, one section,
     * or the products ticked. `percent: 0` takes the discounts off again.
     *
     * `dry_run` answers what would change without changing it, so the admin
     * sees the numbers — including any product that would end up below what it
     * cost — before committing.
     *
     * A variation with its own price keeps it: that price wins over any
     * discount at checkout, so the count of those is reported rather than
     * pretending they were reduced.
     */
    public function bulkDiscount(Request $request)
    {
        $this->requirePermission($request, 'products.manage');

        $data = $request->validate([
            'discount_type' => 'sometimes|string|in:percentage,fixed',
            'percent' => 'sometimes|nullable|numeric|min:0|max:90',
            'amount' => 'sometimes|nullable|numeric|min:0',
            'scope' => 'required|string|in:all,category,ids',
            'category_id' => 'required_if:scope,category|nullable|integer|exists:categories,id',
            'ids' => 'required_if:scope,ids|nullable|array|min:1',
            'ids.*' => 'integer',
            'keep_existing' => 'sometimes|boolean',
            'round_to' => 'sometimes|integer|in:1,50,100,250,500,1000',
            'dry_run' => 'sometimes|boolean',
        ]);

        $discountType = $data['discount_type'] ?? 'percentage';

        // The figure for the chosen kind must be present — zero included, which
        // is how "take the discounts off" is asked for. Leaving it out used to
        // read as zero, so a request that forgot it stripped every discount in
        // the shop instead of being refused.
        $needed = $discountType === 'fixed' ? 'amount' : 'percent';
        if (!isset($data[$needed])) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                $needed => ["The {$needed} field is required (use 0 to remove discounts)."],
            ]);
        }

        $percent = (float) ($data['percent'] ?? 0);
        $amount = (float) ($data['amount'] ?? 0);
        $roundTo = (int) ($data['round_to'] ?? 250);
        $keepExisting = (bool) ($data['keep_existing'] ?? false);
        $dryRun = (bool) ($data['dry_run'] ?? false);

        $query = Product::query()->with('variations:id,product_id,price_override');
        if ($data['scope'] === 'category') {
            $query->where('category_id', $data['category_id']);
        } elseif ($data['scope'] === 'ids') {
            $query->whereIn('id', $data['ids']);
        }

        $affected = 0;
        $skippedExisting = 0;
        $skippedTooSmall = 0;
        $belowCost = 0;
        $ownPrice = 0;
        $samples = [];

        $run = function () use ($query, $discountType, $percent, $amount, $roundTo, $keepExisting, $dryRun, &$affected, &$skippedExisting, &$skippedTooSmall, &$belowCost, &$ownPrice, &$samples) {
            $query->orderBy('id')->chunkById(200, function ($products) use ($discountType, $percent, $amount, $roundTo, $keepExisting, $dryRun, &$affected, &$skippedExisting, &$skippedTooSmall, &$belowCost, &$ownPrice, &$samples) {
                foreach ($products as $product) {
                    $price = (float) $product->price;
                    $old = $product->discount_price !== null ? (float) $product->discount_price : null;

                    if ($discountType === 'fixed') {
                        if ($amount > 0) {
                            if ($keepExisting && $old !== null && $old > 0) {
                                $skippedExisting++;
                                continue;
                            }

                            $new = max(0, $price - $amount);
                            if ($roundTo > 1) {
                                $new = round($new / $roundTo) * $roundTo;
                            }

                            if ($new <= 0 || $new >= $price) {
                                $skippedTooSmall++;
                                continue;
                            }
                        } else {
                            if ($old === null) {
                                continue;
                            }
                            $new = null;
                        }
                    } else {
                        if ($percent > 0) {
                            if ($keepExisting && $old !== null && $old > 0) {
                                $skippedExisting++;
                                continue;
                            }

                            $new = round(($price * (1 - $percent / 100)) / $roundTo) * $roundTo;

                            if ($new <= 0 || $new >= $price) {
                                $skippedTooSmall++;
                                continue;
                            }
                        } else {
                            if ($old === null) {
                                continue;
                            }
                            $new = null;
                        }
                    }

                    $affected++;
                    $ownPrice += $product->variations->filter(fn ($v) => (float) $v->price_override > 0)->count();

                    if ($new !== null && (float) $product->cost > 0 && $new < (float) $product->cost) {
                        $belowCost++;
                    }

                    if (count($samples) < 5) {
                        $samples[] = [
                            'id' => $product->id,
                            'name' => $product->name,
                            'name_ku' => $product->name_ku,
                            'price' => $price,
                            'old_discount_price' => $old,
                            'new_discount_price' => $new,
                        ];
                    }

                    if (!$dryRun) {
                        // save(), not a bulk UPDATE: it moves updated_at, which
                        // is what makes a till pick the new price up on its next sync.
                        $product->discount_price = $new;
                        $product->save();
                    }
                }
            });
        };

        if ($dryRun) {
            $run();
        } else {
            DB::transaction($run);

            ActivityLogger::log(
                $percent > 0 ? 'product.bulk_discount' : 'product.bulk_discount_removed',
                'product',
                null,
                $percent > 0
                    ? "{$percent}% off · {$affected} products · scope: {$data['scope']}"
                    : "Removed discounts · {$affected} products · scope: {$data['scope']}",
                ['percent' => $percent, 'scope' => $data['scope'], 'affected' => $affected]
            );
        }

        return response()->json([
            'percent' => $percent,
            'dry_run' => $dryRun,
            'affected' => $affected,
            'skipped_existing' => $skippedExisting,
            'skipped_too_small' => $skippedTooSmall,
            'below_cost' => $belowCost,
            'variations_with_own_price' => $ownPrice,
            'samples' => $samples,
        ]);
    }

    public function update(Request $request, $id)
    {
        $this->requirePermission($request, 'products.manage');
        $product = Product::findOrFail($id);

        $before = $product->only(['name', 'price', 'discount_price', 'cost', 'category_id']);
        $product->update($this->validateProduct($request, true, $product));

        // Only touch variations when the client actually sent them.
        if ($request->has('variations')) {
            $this->syncVariations($product, $request->input('variations', []), true);
        }

        // Price and cost edits move every report — record who changed them.
        $changes = ActivityLogger::diff(
            $before,
            $product->only(['name', 'price', 'discount_price', 'cost', 'category_id']),
            ['name', 'price', 'discount_price', 'cost', 'category_id']
        );

        if ($changes) {
            ActivityLogger::log('product.updated', 'product', $product->id, $product->name, $changes);
        }

        return response()->json($product->load('variations'));
    }

    public function destroy(Request $request, $id)
    {
        $this->requirePermission($request, 'products.delete');
        $product = Product::findOrFail($id);
        $name = $product->name;
        $product->delete();

        ActivityLogger::log('product.deleted', 'product', $id, $name);

        return response()->json(null, 204);
    }
}
