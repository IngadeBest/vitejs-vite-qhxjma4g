-- Allow the existing 'all classes' representation for Traillopen.
-- Change only the mandatory-class guard in the installed save function.
-- No settings, rows, permissions or scheduling calculations are rewritten.
BEGIN;
DO $migration$
DECLARE
  definition text;
  class_guard text := $guard$      IF row_data->>'type'='walk' AND (NOT row_data ? 'classes' OR jsonb_array_length(row_data->'classes')=0) THEN
        RAISE EXCEPTION 'Selecteer minimaal één klasse voor Traillopen';
      END IF;
$guard$;
BEGIN
  definition := pg_get_functiondef('public.save_startlijst(uuid,jsonb,jsonb,text)'::regprocedure);
  IF strpos(definition, class_guard) > 0 THEN
    EXECUTE replace(definition, class_guard, '');
  ELSIF strpos(definition, 'Selecteer minimaal één klasse voor Traillopen') > 0 THEN
    RAISE EXCEPTION 'Onverwachte opslagfunctie; controleer de klassevalidatie vóór migratie';
  END IF;
END
$migration$;
COMMIT;
