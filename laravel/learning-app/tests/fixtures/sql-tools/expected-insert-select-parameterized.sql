INSERT INTO report_products (id)
SELECT p.id
FROM products p
LEFT JOIN categories c ON p.category_id = c.id AND c.enabled = 1
WHERE p.name = $1
UNION ALL
SELECT id
FROM archived_products
WHERE score = $2;
