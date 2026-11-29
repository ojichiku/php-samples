SELECT
  o.id,
  o.note
FROM orders o
WHERE
  o.note = '大阪; -- 店' -- 値の後のコメント
  AND o.total >= 1000
ORDER BY o.id DESC
