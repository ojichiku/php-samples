select o.id, c.name, p.name as product_name
from orders o inner join customers c on c.id=o.customer_id
join order_items i on i.order_id=o.id
left join products p on p.id=i.product_id and (p.active=1 or p.name='取扱終了')
where o.total>=1000
order by o.id;
