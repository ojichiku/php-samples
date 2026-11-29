SELECT
  o.id
FROM orders o
WHERE
  o.customer_id IN (
    SELECT
      c.id
    FROM customers c
    WHERE
      EXISTS (
        SELECT
          1
        FROM customer_tags t
        WHERE
          t.customer_id = c.id
          AND t.tag = '優先'
      )
  )
ORDER BY o.id;
