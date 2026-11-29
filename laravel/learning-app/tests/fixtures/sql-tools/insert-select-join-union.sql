insert into report_products (id)
select p.id
from products p
left join categories c on p.category_id = c.id and c.enabled = 1
where p.name = '東京'
union all
select id from archived_products where score = 10;
