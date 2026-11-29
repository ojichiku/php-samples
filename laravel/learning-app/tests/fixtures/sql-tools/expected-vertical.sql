SELECT
  id,
  name
FROM products
WHERE
  category_id = :id
  AND active = 1;
