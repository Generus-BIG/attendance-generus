-- Definer reads protected rows only for an active Desa share. Keep identifiers
-- masked unless follow-up is enabled and expose only eligible census categories.
CREATE OR REPLACE FUNCTION public.get_public_dashboard_payload(p_token text, p_month text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  share_row public.public_dashboard_shares%rowtype;
  month_start timestamptz;
  month_end timestamptz;
  allowed_form_ids uuid[];
  categories_by_form jsonb;
  census_categories text[];
  follow_up_enabled boolean;
  realtime_log_enabled boolean;
BEGIN
  SELECT * INTO share_row FROM public.public_dashboard_shares
  WHERE token = p_token AND is_active = true AND scope = 'desa' LIMIT 1;
  IF share_row.id IS NULL THEN RETURN jsonb_build_object('status', 'unavailable'); END IF;
  month_start := date_trunc('month', COALESCE(to_date(NULLIF(p_month, ''), 'YYYY-MM'), now()::date));
  month_end := month_start + interval '1 month';
  follow_up_enabled := COALESCE((share_row.visible_sections ->> 'followUp')::boolean, false);
  realtime_log_enabled := COALESCE((share_row.visible_sections ->> 'realtimeLog')::boolean, false);

  IF share_row.display_mode = 'forms' THEN
    SELECT COALESCE(array_agg(af.id ORDER BY af.date), ARRAY[]::uuid[]) INTO allowed_form_ids
    FROM public.attendance_forms af
    WHERE af.form_type = 'desa' AND af.id = ANY(share_row.form_ids);
  ELSE
    SELECT COALESCE(array_agg(af.id ORDER BY af.date), ARRAY[]::uuid[]) INTO allowed_form_ids
    FROM public.attendance_forms af
    WHERE af.form_type = 'desa'
      AND (share_row.form_mode = 'all' OR af.id = ANY(share_row.form_ids));
  END IF;

  SELECT jsonb_object_agg(af.id, ARRAY(
    SELECT CASE code WHEN 'A' THEN 'GPN A' WHEN 'B' THEN 'GPN B' WHEN 'Anak Remaja' THEN 'AR' ELSE code END
    FROM unnest(coalesce(af.allowed_categories, ARRAY['A','B','AR'])) AS codes(code)
  )) INTO categories_by_form
  FROM public.attendance_forms af WHERE af.id = ANY(allowed_form_ids);

  SELECT array_agg(DISTINCT category) INTO census_categories
  FROM jsonb_each(categories_by_form) AS f
  CROSS JOIN LATERAL jsonb_array_elements_text(f.value) AS eligible(category);

  RETURN jsonb_build_object(
    'status', 'ok',
    'share', jsonb_build_object(
      'id', share_row.id, 'name', share_row.name, 'token', share_row.token,
      'visibleSections', share_row.visible_sections, 'displayMode', share_row.display_mode,
      'formMode', share_row.form_mode, 'formIds', share_row.form_ids),
    'forms', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', af.id, 'title', af.title, 'date', af.date, 'categories', categories_by_form -> af.id::text) ORDER BY af.date)
      FROM public.attendance_forms af WHERE af.id = ANY(allowed_form_ids)), '[]'::jsonb),
    'records', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', CASE WHEN follow_up_enabled THEN a.id::text ELSE md5(a.id::text) END,
      'form_id', a.form_id,
      'participant_id', CASE WHEN a.participant_id IS NULL THEN NULL
        WHEN follow_up_enabled THEN a.participant_id::text ELSE md5(a.participant_id::text) END,
      'status', a.status, 'timestamp', a.timestamp, 'is_pending', a.is_pending,
      'temp_name', CASE WHEN follow_up_enabled OR realtime_log_enabled THEN a.temp_name END,
      'temp_category', a.temp_category,
      'participant_name', CASE WHEN follow_up_enabled OR realtime_log_enabled THEN p.name END,
      'category_value', CASE COALESCE(cat.value, a.temp_category) WHEN 'A' THEN 'GPN A' WHEN 'B' THEN 'GPN B' WHEN 'Anak Remaja' THEN 'AR' ELSE COALESCE(cat.value, a.temp_category) END,
      'group_value', COALESCE(grp.value, a.temp_group),
      'gender_value', COALESCE(p.gender, a.temp_gender),
      'permission_reason', a.permission_reason,
      'permission_description', CASE WHEN realtime_log_enabled THEN a.permission_description END
    ) ORDER BY a.timestamp)
      FROM public.attendance a
      LEFT JOIN public.participants p ON p.id = a.participant_id
      LEFT JOIN public.lookup_values cat ON cat.id = p.category_id
      LEFT JOIN public.lookup_values grp ON grp.id = p.group_id
      WHERE a.form_id = ANY(allowed_form_ids)
        AND (share_row.display_mode = 'forms'
          OR (a.timestamp >= month_start AND a.timestamp < month_end))
        AND a.is_pending = false
        AND (a.participant_id IS NULL OR p.is_khusus = false)), '[]'::jsonb),
    'censusParticipants', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', CASE WHEN follow_up_enabled THEN p.id::text ELSE md5(p.id::text) END,
      'name', CASE WHEN follow_up_enabled THEN p.name END,
      'group', grp.value, 'category', CASE cat.value WHEN 'A' THEN 'GPN A' WHEN 'B' THEN 'GPN B' WHEN 'Anak Remaja' THEN 'AR' ELSE cat.value END, 'gender', p.gender
    ) ORDER BY grp.value, p.name)
      FROM public.participants p
      LEFT JOIN public.lookup_values cat ON cat.id = p.category_id
      LEFT JOIN public.lookup_values grp ON grp.id = p.group_id
      WHERE p.status_active = true
        AND p.is_khusus = false
        AND CASE cat.value WHEN 'A' THEN 'GPN A' WHEN 'B' THEN 'GPN B' WHEN 'Anak Remaja' THEN 'AR' ELSE cat.value END = ANY(census_categories)
        AND CASE cat.value WHEN 'A' THEN 'GPN A' WHEN 'B' THEN 'GPN B' WHEN 'Anak Remaja' THEN 'AR' ELSE cat.value END IN ('GPN A', 'GPN B', 'AR', 'APR', 'Paud', 'ACR')),
      '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_dashboard_payload(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_dashboard_payload(text, text) TO anon, authenticated;
