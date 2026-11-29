WiTh active_orders aS (-- $9 はコメント
select id, 'WITH; $8' as label from orders where status=$1
union all select id, 'archived' as label from archived_orders where status=$2)
select id,label from active_orders where id=$3
