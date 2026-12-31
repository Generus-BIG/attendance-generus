-- Keep the existing definer and execute grants: public callers may search only
-- active participants in the active form's scope, never the underlying tables.
CREATE OR REPLACE FUNCTION public.search_form_participants(
  p_form_id uuid,
  p_query text DEFAULT ''
)
RETURNS TABLE (id uuid, name text, gender text, group_name text, category_name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH query AS (
    SELECT lower(btrim(regexp_replace(coalesce(p_query,''), '[[:space:]]+', ' ', 'g'))) AS term
  ), eligible AS MATERIALIZED (
    SELECT p.id, p.name, p.gender, grp.value AS group_name, cat.value AS category_name,
           lower(btrim(regexp_replace(p.name, '[[:space:]]+', ' ', 'g'))) AS search_name
    FROM public.attendance_forms af
    JOIN public.participants p
      ON p.status_active = true
     AND (af.form_type <> 'kelompok' OR p.group_id = af.kelompok_id)
    JOIN public.lookup_values grp ON grp.id = p.group_id
    JOIN public.lookup_values cat ON cat.id = p.category_id
    WHERE af.id = p_form_id
      AND af.is_active = true
      AND (CASE cat.value
        WHEN 'GPN A' THEN 'A'
        WHEN 'GPN B' THEN 'B'
        WHEN 'Anak Remaja' THEN 'AR'
        ELSE cat.value
      END) = ANY(COALESCE(af.allowed_categories, ARRAY['A', 'B', 'AR']::text[]))
  )
  SELECT e.id, e.name, e.gender, e.group_name, e.category_name
  FROM eligible e CROSS JOIN query q
  WHERE strpos(e.search_name, q.term) > 0
  -- Rank before limiting so a common name cannot bury an exact match.
  ORDER BY (e.search_name = q.term) DESC, (strpos(e.search_name, q.term) = 1) DESC,
           e.name, e.id
  LIMIT 20;
$$;
