select o.id,
 o.note
from
 orders o
where o.note = '大阪; -- 店' -- 値の後のコメント
 and o.total
 >= 1000
order by
 o.id desc
