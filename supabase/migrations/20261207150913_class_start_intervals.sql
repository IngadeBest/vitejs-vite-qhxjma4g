-- Additive function upgrade; no existing rows/configuration are rewritten.
-- Includes the previously approved empty-class (= all classes) validation relaxation.
-- Retains admin authorization, transaction rollback, scoped settings and order merge.
-- Apply before deploying the frontend. Safe to reapply.
BEGIN;
CREATE OR REPLACE FUNCTION public.save_startlijst(
  p_wedstrijd_id uuid, p_rows jsonb, p_config jsonb, p_scope text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $function$
DECLARE
  old_config jsonb;
  row_data jsonb;
  entry_id uuid;
  saved_rows jsonb := '[]'::jsonb;
  pauses jsonb := '[]'::jsonb;
  row_order jsonb := '[]'::jsonb;
  settings jsonb;
  seen_ids uuid[] := ARRAY[]::uuid[];
  position integer := 0;
  global_order jsonb;
  merged_order jsonb := '[]'::jsonb;
  ordered_entries jsonb;
  order_item jsonb;
  next_entry integer := 0;
  scopes jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Alleen bevoegde beheerders mogen startlijsten opslaan' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_config) IS DISTINCT FROM 'object'
     OR p_scope IS NULL OR length(p_scope) > 200 THEN
    RAISE EXCEPTION 'Ongeldige startlijst';
  END IF;
  SELECT COALESCE(startlijst_config, '{}'::jsonb) INTO old_config
    FROM public.wedstrijden WHERE id = p_wedstrijd_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wedstrijd niet gevonden of geen beheerrechten'; END IF;
  global_order := old_config->'rowOrder';
  IF jsonb_typeof(global_order) IS DISTINCT FROM 'array' THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'type','entry') ORDER BY volgorde NULLS LAST,klasse,created_at,id),'[]'::jsonb)
      INTO global_order FROM public.inschrijvingen WHERE wedstrijd_id=p_wedstrijd_id AND COALESCE(deelnemer_status,'actief')='actief';
  END IF;
  FOR row_data IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF row_data->>'type' IN ('break', 'walk') THEN
      IF COALESCE(row_data->>'id','') = '' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(saved_rows) r WHERE r->>'id'=row_data->>'id'
      ) THEN RAISE EXCEPTION 'Planningsblok heeft geen unieke id'; END IF;
      IF COALESCE((row_data->>'duration')::numeric,15) <= 0
        OR COALESCE((row_data->>'duration')::numeric,15) <> trunc(COALESCE((row_data->>'duration')::numeric,15)) THEN
        RAISE EXCEPTION 'Planningsblok moet een positieve duur in hele minuten hebben';
      END IF;
      IF row_data ? 'components' THEN
        IF jsonb_typeof(row_data->'components') IS DISTINCT FROM 'array' THEN
          RAISE EXCEPTION 'Ongeldige onderdelen voor planningsblok';
        END IF;
        IF jsonb_array_length(row_data->'components')=0 OR EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(row_data->'components') c WHERE c NOT IN ('dressuur','trail','speed')
        ) THEN RAISE EXCEPTION 'Selecteer geldige onderdelen voor planningsblok'; END IF;
      END IF;
      IF row_data ? 'classes' AND jsonb_typeof(row_data->'classes') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Ongeldige klassen voor planningsblok';
      END IF;
      IF row_data ? 'startMode' AND (jsonb_typeof(row_data->'startMode') IS DISTINCT FROM 'string' OR row_data->>'startMode' NOT IN ('automatic','fixed')) THEN
        RAISE EXCEPTION 'Ongeldige begintijdmodus voor Traillopen';
      END IF;
      IF row_data->>'startMode'='fixed' AND (row_data->>'type'<>'walk' OR COALESCE(row_data->>'fixedStart','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') THEN
        RAISE EXCEPTION 'Traillopen vereist een geldige vaste begintijd';
      END IF;
      IF COALESCE(row_data->>'fixedStart','')<>'' AND row_data->>'fixedStart' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
        RAISE EXCEPTION 'Ongeldige vaste begintijd';
      END IF;
      pauses := pauses || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', row_data->>'id',
        'type', row_data->>'type',
        'label', COALESCE(row_data->>'label', CASE WHEN row_data->>'type'='walk' THEN 'Traillopen' ELSE 'Pauze' END),
        'duration', COALESCE((row_data->>'duration')::integer,15), 'position',position,
        'components', row_data->'components', 'classes', row_data->'classes',
        'startMode', row_data->'startMode', 'fixedStart', row_data->'fixedStart')));
    ELSIF row_data->>'type' = 'entry' THEN
      IF COALESCE(btrim(row_data->>'ruiter'),'') = '' OR COALESCE(btrim(row_data->>'paard'),'') = ''
         OR COALESCE(btrim(row_data->>'klasse'),'') = '' THEN
        RAISE EXCEPTION 'Vul voor iedere deelnemer ruiter, paard en klasse in';
      END IF;
      entry_id := NULLIF(row_data->>'dbId','')::uuid;
      IF entry_id IS NOT NULL THEN
        IF entry_id = ANY(seen_ids) THEN RAISE EXCEPTION 'Deelnemer staat dubbel in startlijst'; END IF;
        UPDATE public.inschrijvingen SET ruiter = btrim(row_data->>'ruiter'), paard = btrim(row_data->>'paard'),
          klasse = row_data->>'klasse', rubriek = COALESCE(NULLIF(row_data->>'rubriek',''),'Algemeen'),
          startnummer = NULLIF(row_data->>'startnummer','')::integer, volgorde = position
        WHERE id = entry_id AND wedstrijd_id = p_wedstrijd_id AND COALESCE(deelnemer_status,'actief') = 'actief';
        IF NOT FOUND THEN RAISE EXCEPTION 'Deelnemer is gewijzigd, afgemeld of niet toegankelijk; laad de startlijst opnieuw'; END IF;
      ELSE
        INSERT INTO public.inschrijvingen(wedstrijd_id,ruiter,paard,klasse,rubriek,startnummer,volgorde)
        VALUES (p_wedstrijd_id,btrim(row_data->>'ruiter'),btrim(row_data->>'paard'),row_data->>'klasse',
          COALESCE(NULLIF(row_data->>'rubriek',''),'Algemeen'),NULLIF(row_data->>'startnummer','')::integer,position)
        RETURNING id INTO entry_id;
      END IF;
      seen_ids := array_append(seen_ids,entry_id);
      row_data := row_data || jsonb_build_object('id',entry_id,'dbId',entry_id,'fromDB',true);
    ELSE
      RAISE EXCEPTION 'Onbekend rijtype';
    END IF;
    saved_rows := saved_rows || jsonb_build_array(row_data);
    row_order := row_order || jsonb_build_array(jsonb_build_object('id',row_data->>'id','type',row_data->>'type'));
    position := position + 1;
  END LOOP;
  -- Allow only scheduling settings; preserve capacity, pricing and unrelated configuration.
  SELECT COALESCE(jsonb_object_agg(key,value),'{}'::jsonb) INTO settings FROM jsonb_each(p_config)
    WHERE key IN ('dressuurStart','trailStart','interval','trailOmbouwtijd','pauzeMinuten','klasseStartTimes',
      'dressuurInterval','trailInterval','speedInterval','speedStart','enabledComponents','classComponents','scheduleVersion','trailMode','classTrailModes','classIntervals');
  IF EXISTS (SELECT 1 FROM jsonb_each(settings) WHERE key IN ('dressuurInterval','trailInterval','speedInterval')
    AND (jsonb_typeof(value) IS DISTINCT FROM 'number' OR value::text::numeric < 1 OR value::text::numeric <> trunc(value::text::numeric))) THEN
    RAISE EXCEPTION 'Startinterval moet een positief geheel aantal minuten zijn';
  END IF;
  IF settings ? 'trailMode' AND (jsonb_typeof(settings->'trailMode') IS DISTINCT FROM 'string' OR settings->>'trailMode' NOT IN ('separate','combined')) THEN
    RAISE EXCEPTION 'Ongeldige planningswijze voor trailonderdelen';
  END IF;
  IF settings ? 'classTrailModes' THEN
    IF jsonb_typeof(settings->'classTrailModes') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Ongeldige planningswijze per klasse';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_each(settings->'classTrailModes') WHERE btrim(key)='' OR jsonb_typeof(value) IS DISTINCT FROM 'string' OR value #>> '{}' NOT IN ('separate','combined')) THEN
      RAISE EXCEPTION 'Ongeldige planningswijze per klasse';
    END IF;
  END IF;
  IF settings ? 'classIntervals' THEN
    IF jsonb_typeof(settings->'classIntervals') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Ongeldige intervallen per klasse';
    END IF;
    FOR order_item IN SELECT value FROM jsonb_each(settings->'classIntervals') LOOP
      IF jsonb_typeof(order_item) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Ongeldige intervallen per klasse';
      END IF;
      FOR row_data IN SELECT jsonb_build_object('key',key,'value',value) FROM jsonb_each(order_item) LOOP
        IF row_data->>'key' NOT IN ('dressuur','trail','speed') OR jsonb_typeof(row_data->'value') IS DISTINCT FROM 'number' THEN
          RAISE EXCEPTION 'Ongeldig interval per klasse';
        END IF;
        IF (row_data->>'value')::numeric < 1 OR (row_data->>'value')::numeric <> trunc((row_data->>'value')::numeric) THEN
          RAISE EXCEPTION 'Interval per klasse moet een positief geheel aantal minuten zijn';
        END IF;
      END LOOP;
    END LOOP;
  END IF;
  settings := settings || jsonb_build_object('pauses',pauses,'rowOrder',row_order);
  -- A filtered reorder replaces only its participants' slots in the global list.
  -- It must also be visible after clearing the filter, without disturbing other classes.
  IF p_scope = '["",""]' THEN
    global_order := row_order;
  ELSE
    SELECT COALESCE(jsonb_agg(value),'[]'::jsonb) INTO ordered_entries FROM jsonb_array_elements(row_order)
      WHERE value->>'type'='entry';
    FOR order_item IN SELECT value FROM jsonb_array_elements(global_order) LOOP
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(ordered_entries) e WHERE e.value->>'id'=order_item->>'id') THEN
        merged_order := merged_order || jsonb_build_array(ordered_entries->next_entry);
        next_entry := next_entry+1;
      ELSE
        merged_order := merged_order || jsonb_build_array(order_item);
      END IF;
    END LOOP;
    WHILE next_entry < jsonb_array_length(ordered_entries) LOOP
      merged_order := merged_order || jsonb_build_array(ordered_entries->next_entry);
      next_entry := next_entry+1;
    END LOOP;
    global_order := merged_order;
  END IF;
  -- Invalidate stale overlapping order overrides; retain each filter's timing/pauses.
  SELECT COALESCE(jsonb_object_agg(key,value-'rowOrder'),'{}'::jsonb) INTO scopes
    FROM jsonb_each(COALESCE(old_config->'startlijstScopes','{}'::jsonb));
  old_config := jsonb_set(old_config, '{startlijstScopes}',
    scopes || jsonb_build_object(p_scope,settings));
  IF p_scope = '["",""]' THEN old_config := old_config || settings; END IF;
  old_config := old_config || jsonb_build_object('rowOrder',global_order);
  UPDATE public.inschrijvingen i SET volgorde=(r.ordinality-1)::integer
    FROM jsonb_array_elements(global_order) WITH ORDINALITY r(value,ordinality)
    WHERE i.wedstrijd_id=p_wedstrijd_id AND i.id::text=r.value->>'id' AND r.value->>'type'='entry';
  UPDATE public.wedstrijden SET startlijst_config = old_config WHERE id = p_wedstrijd_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Configuratie niet opgeslagen'; END IF;
  RETURN saved_rows;
END
$function$;

REVOKE ALL ON FUNCTION public.save_startlijst(uuid,jsonb,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_startlijst(uuid,jsonb,jsonb,text) TO authenticated;
COMMIT;
