select id from products -- a branch comment
union all select id from archived_products
union select id from seasonal_products order by id desc;
