SELECT
  o.id,
  c.name,
  p.name AS product_name
FROM orders o
INNER JOIN customers c
  ON c.id = o.customer_id
JOIN order_items i
  ON i.order_id = o.id
LEFT JOIN products p
  ON p.id = i.product_id
  AND (
    p.active = 1
    OR p.name = '取扱終了'
  )
WHERE
  o.total >= 1000
ORDER BY o.id;
