alter table public.lupg_presentation_shares
  add column selected_slide_keys text[] check (
    selected_slide_keys is null or
    (array_ndims(selected_slide_keys) = 1 and cardinality(selected_slide_keys) > 0
      and array_position(selected_slide_keys, null) is null)
  );

grant insert (selected_slide_keys), update (selected_slide_keys)
  on public.lupg_presentation_shares to authenticated;

-- Only the token-validating wrapper may read the full source for a curated link.
alter function public.get_public_lupg_presentation_payload(text)
  rename to lupg_presentation_source_payload;
revoke all on function public.lupg_presentation_source_payload(text) from public, anon, authenticated;

create function public.get_public_lupg_presentation_payload(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  selection text[];
  payload jsonb;
  source jsonb;
  projected jsonb;
  report_month date;
  has_program boolean;
  has_target boolean;
  has_monitoring boolean;
  has_metrics boolean;
  has_status boolean;
  has_shodaqoh boolean;
  has_sarpras boolean;
begin
  select s.selected_slide_keys, s.month into selection, report_month
    from public.lupg_presentation_shares s where s.token = p_token and s.is_active;
  if not found then return jsonb_build_object('status', 'unavailable'); end if;

  payload := public.lupg_presentation_source_payload(p_token);
  if selection is null or payload->>'status' <> 'ok' then return payload; end if;
  source := payload->'data';

  has_program := exists (select from unnest(selection) k where starts_with(k, 'program-'));
  has_target := exists (select from unnest(selection) k where starts_with(k, 'character-target-recap-'));
  has_monitoring := 'character-monitoring-recap' = any(selection);
  has_metrics := selection && array['metrics-table','metrics-aggregate','metrics-compare-ACR-APR-AR','metrics-compare-GPN_A-GPN_B'];
  has_status := 'status' = any(selection);
  has_shodaqoh := 'shodaqoh' = any(selection);
  has_sarpras := 'sarpras' = any(selection);

  with reports as (
    select r, ('mustin-' || (r->>'kelompok_id')) = any(selection) as include_mustin
    from jsonb_array_elements(source->'reports') r
  ), mustin as (
    select n from jsonb_array_elements(source->'mustinRows') n
    join reports on r->>'id' = n->>'monthly_report_id' and include_mustin
  ), targets as (
    select t from jsonb_array_elements(source->'characterTargetItems') t
    where ('character-target-recap-' || (t->>'level_code')) = any(selection)
      and btrim(coalesce(t->>'detail_label','')) <> ''
  ), selected_programs as (
    select p from jsonb_array_elements(source->'programs') p
    where ('program-' || (p->>'code')) = any(selection)
  ), year_reports as (
    select r from jsonb_array_elements(source->'yearlyMonthlyReports') r
  ), program_values as (
    select y.r->>'id' as report_id, p->>'code' as code,
      jsonb_build_object('program_code', p->'code', 'monthly_report_id', v->'monthly_report_id',
        'denominator', v->'denominator', 'count_this_month', v->'count_this_month')
      || case when p->>'code' = 'NIKAH_JM' then jsonb_build_object('extras',
        jsonb_strip_nulls(jsonb_build_object('not_ready',v->'extras'->'not_ready',
          'ready',v->'extras'->'ready','married',v->'extras'->'married'))) else '{}'::jsonb end
      || case when p->>'code' = 'NIKAH_JM' or p->>'reporting_style' = 'quarterly'
        then jsonb_build_object('notes',v->'notes') else '{}'::jsonb end as value,
      case when p->>'code' <> 'NIKAH_JM' and p->>'reporting_style' = 'quarterly' then true
        else source->>'kelompokFilter' is not null end as yearly
    from jsonb_array_elements(source->'yearlyProgramReports') v
    join selected_programs on p->>'code' = v->>'program_code'
    join year_reports y on y.r->>'id' = v->>'monthly_report_id'
    where case when p->>'code' <> 'NIKAH_JM' and p->>'reporting_style' = 'quarterly'
      then extract(month from (y.r->>'month')::date) in (1,4,7,10)
      when source->>'kelompokFilter' is not null then (y.r->>'month')::date <= report_month
      else (y.r->>'month')::date = report_month end
  ), category_values as (
    select (r->>'month')::date as month, v->>'metric_code' as code,
      case when source->>'kelompokFilter' is null then round(avg((v->>'current_value')::numeric))
        else avg((v->>'current_value')::numeric) end as value
    from jsonb_array_elements(source->'yearlyMetricReports') v
    join jsonb_array_elements(source->'yearlyMetricMonthlyReports') r on r->>'id' = v->>'monthly_report_id'
    where has_metrics and (v->>'metric_code') ~ '^ATT_PCT_(PIKET_)?(ACR|APR|AR|GPN_[AB])$'
      and jsonb_typeof(v->'current_value') = 'number'
    group by 1,2
  ), displayed_values as (
    select month, code, value from category_values
    where ('metrics-table' = any(selection) and source->>'kelompokFilter' is not null)
      or ('metrics-compare-ACR-APR-AR' = any(selection) and code ~ '_(ACR|APR|AR)$'
        and month between report_month - interval '2 months' and report_month)
      or ('metrics-compare-GPN_A-GPN_B' = any(selection) and code ~ '_GPN_[AB]$'
        and month between report_month - interval '4 months' and report_month)
    union all
    select month, case when starts_with(code,'ATT_PCT_PIKET_') then 'piket' else 'generus' end,
      round(avg(value)) from category_values where 'metrics-aggregate' = any(selection) group by 1,2
  ), series as (
    select month, jsonb_object_agg(code, value) as values from displayed_values group by month
  )
  select jsonb_build_object(
    'selectedSlideKeys', to_jsonb(selection),
    'monthKey', source->'monthKey', 'kelompokFilter', source->'kelompokFilter',
    'kelompokList', coalesce((select jsonb_agg(k order by ord) from jsonb_array_elements(source->'kelompokList')
      with ordinality as groups(k,ord) where source->>'kelompokFilter' is not null or has_status or has_sarpras
        or has_shodaqoh or has_target or has_monitoring or has_program or 'sensus' = any(selection)
        or 'metrics-table' = any(selection) or ('mustin-' || (k->>'id')) = any(selection)), '[]'),
    'reports', coalesce((select jsonb_agg(
      jsonb_build_object('id', r->'id', 'kelompok_id', r->'kelompok_id', 'month', r->'month')
      || case when has_status then jsonb_build_object('status',r->'status','submitted_at',r->'submitted_at',
        'last_edited_at',r->'last_edited_at','last_editor_display_name',r->'last_editor_display_name',
        'submitter_display_name',r->'submitter_display_name') else '{}'::jsonb end
      || case when include_mustin then jsonb_build_object('mustin_attendance_kk',r->'mustin_attendance_kk',
        'mustin_sensus_kk',r->'mustin_sensus_kk','mustin_attendance_percent',r->'mustin_attendance_percent')
        else '{}'::jsonb end)
      from reports where include_mustin or has_status or has_program or has_target or has_monitoring
        or has_sarpras or has_shodaqoh or 'metrics-table' = any(selection)), '[]'),
    'programs', coalesce((select jsonb_agg(jsonb_build_object('code',p->'code','name',p->'name',
      'reporting_style',p->'reporting_style')) from selected_programs), '[]'),
    'programReports', coalesce((select jsonb_agg(value) from program_values where not yearly), '[]'),
    'yearlyProgramReports', coalesce((select jsonb_agg(value) from program_values where yearly), '[]'),
    'yearlyMonthlyReports', coalesce((select jsonb_agg(jsonb_build_object('id',r->'id',
      'kelompok_id',r->'kelompok_id','month',r->'month')) from year_reports
      where (has_shodaqoh and source->>'kelompokFilter' is not null)
        or exists (select from program_values where yearly and report_id = r->>'id')), '[]'),
    'metrics', '[]'::jsonb,
    'metricsAvailable', has_metrics and jsonb_array_length(source->'metrics') > 0,
    'metricSeries', coalesce((select jsonb_object_agg(to_char(month,'YYYY-MM'),values) from series), '{}'),
    'metricReports', coalesce((select jsonb_agg(jsonb_build_object('metric_code',v->'metric_code',
      'current_value',v->'current_value','monthly_report_id',v->'monthly_report_id'))
      from jsonb_array_elements(source->'metricReports') v where 'metrics-table' = any(selection)
      and source->>'kelompokFilter' is null and (v->>'metric_code') ~ '^ATT_PCT_(PIKET_)?(ACR|APR|AR|GPN_[AB])$'), '[]'),
    'sarprasItems', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(v)
      where key in ('id','name','sort_order','active')) order by ord) from jsonb_array_elements(source->'sarprasItems')
      with ordinality as rows(v,ord) where has_sarpras), '[]'),
    'sarprasReports', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(v)
      where key in ('item_id','monthly_report_id','is_fulfilled')) order by ord) from jsonb_array_elements(source->'sarprasReports')
      with ordinality as rows(v,ord) where has_sarpras), '[]'),
    'shodaqohRows', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(v)
      where key in ('monthly_report_id','nominal','jumlah_kk')) order by ord) from jsonb_array_elements(source->'shodaqohRows')
      with ordinality as rows(v,ord) where has_shodaqoh), '[]'),
    'yearlyShodaqohRows', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(v)
      where key in ('monthly_report_id','nominal','jumlah_kk')) order by ord) from jsonb_array_elements(source->'yearlyShodaqohRows')
      with ordinality as rows(v,ord) where has_shodaqoh and exists (select from year_reports where r->>'id' = v->>'monthly_report_id' and (r->>'month')::date <= report_month)), '[]'),
    'sensusCells', case when 'sensus' = any(selection) then source->'sensusCells' else '[]'::jsonb end,
    'monitoringMasterSensus', coalesce((select jsonb_agg(jsonb_build_object('kelompok_id', c.kelompok_id,
      'category_code', c.category_code, 'count', c.count)) from public.lupg_sensus c
      where has_monitoring and c.category_code in ('ACR','APR','AR')
        and exists (select from jsonb_array_elements(source->'kelompokList') k where k->>'id' = c.kelompok_id::text)), '[]'),
    'monitoringDerivedSensus', coalesce((select jsonb_agg(jsonb_build_object('kelompok_id', c->'kelompok_id',
      'category_code', c->'category_code', 'count', c->'count')) from jsonb_array_elements(source->'sensusCells') c
      where has_monitoring and c->>'category_code' in ('GPN_A','GPN_B')), '[]'),
    'mustinRows', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(n) where key in
      ('id','monthly_report_id','template_code','sort_order','pokok_masalah','keputusan_rencana'))) from mustin), '[]'),
    'mustinTemplates', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(t) where key in ('code','sort_order'))) from jsonb_array_elements(source->'mustinTemplates') t
      where exists (select from mustin where n->>'template_code' = t->>'code')), '[]'),
    'characterTargetItems', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(t) where key in
      ('id','level_code','category_label','material_label','detail_label','sort_order','reference_from','reference_to'))) from targets), '[]'),
    'characterTargetReports', coalesce((select jsonb_agg(jsonb_build_object('monthly_report_id',v->'monthly_report_id',
      'target_item_id',v->'target_item_id','realization_percent',v->'realization_percent')) from jsonb_array_elements(source->'characterTargetReports') v
      where exists (select from targets where t->>'id' = v->>'target_item_id')), '[]'),
    'characterActivities', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(v)
      where key in ('id','level_code','activity_label','sort_order')) order by ord) from jsonb_array_elements(source->'characterActivities')
      with ordinality as rows(v,ord) where has_monitoring), '[]'),
    'characterReports', coalesce((select jsonb_agg(jsonb_build_object('monthly_report_id',v->'monthly_report_id',
      'activity_id',v->'activity_id','status',v->'status')) from jsonb_array_elements(source->'characterReports') v
      where has_monitoring and exists (select from jsonb_array_elements(source->'characterActivities') a
        where a->>'id' = v->>'activity_id')), '[]'),
    'activityPhotos', coalesce((select jsonb_agg(photo order by ord) from jsonb_array_elements(source->'activityPhotos')
      with ordinality as photos(photo, ord) where ('photo:' || (photo->>'id')) = any(selection)), '[]')
  ) into projected;
  return jsonb_set(payload, '{data}', projected);
end;
$$;
revoke all on function public.get_public_lupg_presentation_payload(text) from public, anon, authenticated;
grant execute on function public.get_public_lupg_presentation_payload(text) to anon;
