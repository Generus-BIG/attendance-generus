-- Keep the draw snapshot intact and expose only display labels, never candidate IDs.
create or replace function event_ops.wheel(ev event_ops.events) returns jsonb language sql stable set search_path='' as $$
 with last_result as (
 select * from event_ops.draws where event_id=ev.id order by drawn_at desc limit 1
 )
 select jsonb_build_object('title',r.settings->>'title','session',r.settings->>'session','at',a.drawn_at,
 'now',statement_timestamp(),'labels',(select jsonb_agg(value order by key) from jsonb_each_text(l.data->'labels')),
 'results',(select jsonb_agg(jsonb_build_object('label',d.label,'name',case when ev.config#>>'{visual,numbers}'='true' then d.label else d.name end,'origin',case when ev.config#>>'{visual,numbers}' is distinct from 'true' and coalesce((ev.config#>>'{visual,origin}')::boolean,true) then d.origin end,
 'category',case when ev.config#>>'{visual,numbers}' is distinct from 'true' and ev.config#>>'{visual,category}'='true' then d.category end,'status',d.status,'latest',a.request=d.request) order by d.slot)
 from event_ops.draws d where d.round_id=a.round_id and d.status<>'rejected'))
 from last_result a join event_ops.rounds r on r.id=a.round_id join event_ops.log l on l.request=a.request
$$;
