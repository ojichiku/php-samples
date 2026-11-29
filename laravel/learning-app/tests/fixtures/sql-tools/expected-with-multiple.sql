WITH paid_orders (customer_id, total) AS (
  SELECT customer_id, total
  FROM orders
  WHERE status = 'paid'
),
customer_totals AS (
  SELECT customer_id, sum(total) AS total
  FROM paid_orders
  GROUP BY customer_id
)
SELECT c.name, t.total
FROM customer_totals t
JOIN customers c ON c.id = t.customer_id
ORDER BY t.total DESC;
