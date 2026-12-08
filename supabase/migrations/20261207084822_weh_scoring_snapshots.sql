-- No backfill: NULL retains the historical maximum and ranking behavior.
alter table public.proeven add column if not exists scoring_config jsonb;
alter table public.proeven add constraint proeven_scoring_config_object
 check (scoring_config is null or (jsonb_typeof(scoring_config) = 'object'
  and scoring_config->>'schemaVersion' = '1'
  and scoring_config->>'rulesVersion' is not null
  and scoring_config->>'scoringRevision' is not null));

-- Keep database authorization unchanged. The existing admin-only proeven RLS
-- governs overrides; score volunteers cannot edit a test definition.
create or replace function public.guard_weh_test_history() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('weh-proef:' || new.id::text, 0));
 if tg_op = 'UPDATE' and
  (new.max_score is distinct from old.max_score or new.scoring_config is distinct from old.scoring_config
   or new.klasse is distinct from old.klasse or new.onderdeel is distinct from old.onderdeel
   or new.wedstrijd_id is distinct from old.wedstrijd_id)
  and exists(select 1 from public.scores where proef_id = old.id) then
   raise exception 'Proef met opgeslagen scores is vergrendeld. Maak een nieuwe proef; historische resultaten blijven behouden.';
 end if;
 if new.scoring_config is not null and
  (new.scoring_config->>'maximum')::numeric is distinct from new.max_score then
  raise exception 'Maximum en proefversie spreken elkaar tegen.';
 end if;
 return new;
end $$;
create trigger guard_weh_test_history before insert or update on public.proeven
 for each row execute function public.guard_weh_test_history();

alter table public.scores drop constraint if exists weh_result_status_valid;
alter table public.scores add constraint weh_result_status_valid check
 (result_status is null or result_status in ('completed','disqualified','eliminated','retired','not_started','pending','hors_concours'));

create or replace function public.guard_weh_score_maximum() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
declare t public.proeven%rowtype;
begin
 -- Serialize test edits with new scores, including concurrent administrator edits.
 perform pg_advisory_xact_lock(hashtextextended('weh-proef:' || new.proef_id::text, 0));
 select * into t from public.proeven where id = new.proef_id;
 if not found then raise exception 'Proef niet gevonden of niet toegankelijk.'; end if;
 if t.scoring_config is not null and new.result_status in ('completed','hors_concours') and lower(t.onderdeel) <> 'speedtrail' then
  if new.score is null or new.score >= 'Infinity'::numeric or new.score = 'NaN'::numeric
    or t.max_score is null or t.max_score <= 0 or new.score > t.max_score or mod(new.score * 2,1) <> 0 then
   raise exception 'Ongeldige totaalscore voor het opgeslagen proefmaximum.';
  end if;
 end if;
 return new;
end $$;
create trigger guard_weh_score_maximum before insert or update on public.scores
 for each row execute function public.guard_weh_score_maximum();
