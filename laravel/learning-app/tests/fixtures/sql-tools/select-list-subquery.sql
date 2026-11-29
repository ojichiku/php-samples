select o.id, (select max(i.quantity) from order_items i where i.order_id = o.id) as max_quantity
from orders o;
