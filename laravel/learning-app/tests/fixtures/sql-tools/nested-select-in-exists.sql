select o.id
from orders o
where o.customer_id in (select c.id from customers c
where exists (select 1 from customer_tags t where t.customer_id=c.id and t.tag='優先'))
order by o.id;
