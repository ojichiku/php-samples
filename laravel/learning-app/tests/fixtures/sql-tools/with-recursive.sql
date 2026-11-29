WITH RECURSIVE count_up (n) AS (
  SELECT 1
  UNION ALL
  SELECT n + 1 FROM count_up WHERE n < 3
)
SELECT n FROM count_up;
