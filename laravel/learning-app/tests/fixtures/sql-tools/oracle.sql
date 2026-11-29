SELECT /*+ FIRST_ROWS(1) */ q'[東京's :skip; --]' AS label
FROM dual
WHERE :id > 0;
