SELECT doc ? 'active', $tag$日本語 $9; --$tag$, id::text
FROM products
WHERE id = $1 OR parent_id = $1;
