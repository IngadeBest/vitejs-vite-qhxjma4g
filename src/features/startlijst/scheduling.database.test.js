// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
let db;
const file = path => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const admin = '00000000-0000-0000-0000-000000000001';
const wedstrijd = '00000000-0000-0000-0000-000000000002';
const scope = '["",""]';
const entry = id => ({ id, type: 'entry', ruiter: id, paard: `Paard ${id}`, klasse: 'WE2', startnummer: '007' });
const config = { interval: 7, trailOmbouwtijd: 2, totaalMaximum: 50, capacities: { WE2: 20 }, pauses: [{ id: 'legacy', duration: 15, position: 0 }] };
const save = async (rows, settings = {}, selectedScope = scope) => (await db.query('SELECT public.save_startlijst($1,$2,$3,$4) AS saved', [wedstrijd, JSON.stringify(rows), JSON.stringify(settings), selectedScope])).rows[0].saved;
const readConfig = async () => (await db.query('SELECT startlijst_config FROM public.wedstrijden WHERE id=$1', [wedstrijd])).rows[0].startlijst_config;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;
    CREATE TABLE public.admins(user_id uuid PRIMARY KEY);
    CREATE TABLE public.wedstrijden(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), naam text, organisator_email text, status text, allowed_klassen jsonb, wachtlijst_enabled boolean, startlijst_config jsonb);
    CREATE TABLE public.inschrijvingen(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedstrijd_id uuid, wedstrijd text, ruiter text, paard text, klasse text, rubriek text, startnummer integer, volgorde integer, created_at timestamptz DEFAULT now(), deelnemer_status text DEFAULT 'actief', afgemeld_at timestamptz, afgemeld_reden text, email text, telefoon text, weh_lid boolean, leeftijd_ruiter integer, geslacht_paard text, omroeper text, opmerkingen text);
    CREATE TABLE public.startlijsten(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE public.wachtlijst(id serial PRIMARY KEY, wedstrijd_id uuid, klasse text, ruiter text, paard text, email text, telefoon text, weh_lid boolean, leeftijd_ruiter integer, geslacht_paard text, omroeper text, opmerkingen text);
  `);
  await db.exec(file('migrations/20260918092712_fix_startlijst_admin_transactions.sql'));
  await db.query('INSERT INTO public.wedstrijden(id,startlijst_config) VALUES($1,$2)', [wedstrijd, JSON.stringify(config)]);
  await db.exec(file('migrations/20261206110000_independent_startlijst_scheduling.sql'));
  await db.exec(file('migrations/20261206120000_allow_all_classes_for_trail_walks.sql'));
  await db.exec(file('migrations/20261206120000_allow_all_classes_for_trail_walks.sql'));
  await db.exec(file('migrations/20261206130000_fixed_walks_and_combined_trails.sql'));
  await db.exec(file('migrations/20261206130000_fixed_walks_and_combined_trails.sql'));
  await db.exec(file('supabase/migrations/20261207150913_class_start_intervals.sql'));
  await db.exec(file('supabase/migrations/20261207150913_class_start_intervals.sql'));
  await db.query('INSERT INTO public.wedstrijden(id,startlijst_config) VALUES($1,$2)', ['00000000-0000-0000-0000-000000000003', JSON.stringify({trailStart:'10:00',trailMode:'separate',pauses:[]})]);
  await db.query('INSERT INTO public.admins VALUES($1)', [admin]);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [admin]);
  await db.exec('SET ROLE authenticated');
}, 30000);
afterAll(async () => { await db?.close(); });

it('applies the migration without rewriting existing competition data', async () => {
  expect(await readConfig()).toEqual(config);
});
it('persists new settings, distinct block types, metadata and order atomically', async () => {
  const settings = { dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', dressuurInterval: 7, trailInterval: 6, speedInterval: 3,
    enabledComponents: ['dressuur', 'trail', 'speed'], classComponents: { WE0: ['dressuur'] }, klasseStartTimes: { WE2: { speed: '12:00' } } };
  const rows = [entry('a'), { id: 'walk1', type: 'walk', label: 'Verkennen', duration: 12, components: ['trail'], classes: ['WE2', 'WE3'] },
    entry('b'), { id: 'pause', type: 'break', duration: 15 }, { id: 'walk2', type: 'walk', duration: 5, classes: ['WE2'], components: ['speed'] }];
  const saved = await save(rows, settings);
  expect(saved[0].dbId).toBeTruthy();
  expect(saved[2].dbId).toBeTruthy();
  const stored = await readConfig();
  expect(stored).toMatchObject({ ...settings, totaalMaximum: 50, capacities: { WE2: 20 } });
  expect(stored.pauses).toEqual([
    { ...rows[1], position: 1 }, { ...rows[3], label: 'Pauze', position: 3 }, { ...rows[4], label: 'Traillopen', position: 4 },
  ]);
  expect(stored.rowOrder.map(r => r.id)).toEqual(saved.map(r => r.id));
  await save([saved[2], saved[1], saved[0], saved[3], saved[4]], settings);
  expect((await db.query('SELECT count(*)::integer AS n FROM public.inschrijvingen')).rows[0].n).toBe(2);
});
it('rolls back earlier entry edits on invalid block metadata', async () => {
  const stored = await readConfig();
  const participant = (await db.query('SELECT * FROM public.inschrijvingen LIMIT 1')).rows[0];
  await expect(save([{ ...participant, type: 'entry', dbId: participant.id, ruiter: 'must rollback' },
    { id: 'bad', type: 'walk', duration: 0, classes: ['WE2'] }])).rejects.toThrow('duur');
  expect(await readConfig()).toEqual(stored);
  expect((await db.query('SELECT ruiter FROM public.inschrijvingen WHERE id=$1', [participant.id])).rows[0].ruiter).toBe(participant.ruiter);
});
it('removes blocks without deleting participant records and keeps filtered order repair', async () => {
  const entries = (await db.query('SELECT * FROM public.inschrijvingen ORDER BY volgorde')).rows.map(r => ({ ...r, type: 'entry', dbId: r.id }));
  await save(entries);
  expect((await readConfig()).pauses).toEqual([]);
  await save([...entries].reverse(), {}, '["we2",""]');
  expect((await readConfig()).rowOrder.map(r => r.id)).toEqual([...entries].reverse().map(r => r.id));
  await save([entries[0]]);
  expect((await db.query('SELECT count(*)::integer AS n FROM public.inschrijvingen')).rows[0].n).toBe(2);
});
it('still rejects anonymous and non-admin callers', async () => {
  await db.query("SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000099',false)");
  await expect(save([])).rejects.toThrow('bevoegde beheerders');
  await db.exec('RESET ROLE; SET ROLE anon');
  await expect(save([])).rejects.toThrow('permission denied');
  await db.exec('RESET ROLE; SET ROLE authenticated');
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [admin]);
});
it('passes the previous transaction/RLS regression script unchanged', async () => {
  await db.exec('RESET ROLE; BEGIN');
  try { await db.exec(file('scripts/test-startlijst-rls.sql')); }
  finally { await db.exec('ROLLBACK'); }
});

it('stores walks for all classes using an empty selection', async () => {
  await db.exec('SET ROLE authenticated');
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [admin]);
  const block = { id: 'all-classes', type: 'walk', label: 'Traillopen', duration: 15, classes: [], components: ['dressuur', 'trail', 'speed'] };
  await save([block]);
  expect((await readConfig()).pauses).toEqual([{ ...block, position: 0 }]);
});

it('stores fixed walks and class planning modes in global and scoped configs without rewriting other data',async()=>{
 const entries=(await db.query('SELECT * FROM public.inschrijvingen ORDER BY volgorde')).rows.map(r=>({...r,type:'entry',dbId:r.id}));
 const block={id:'fixed',type:'walk',label:'Verkennen',duration:20,startMode:'fixed',fixedStart:'12:30',classes:[],components:['trail','speed']};
 const settings={trailMode:'combined',classTrailModes:{WE3:'separate'},trailStart:'13:00',trailInterval:6,speedInterval:3};
 const before=await readConfig();
 const saved=await save([block,...entries],settings);const global=await readConfig();
 expect(global).toMatchObject({...settings,pauses:[{...block,position:0}],capacities:before.capacities});
 expect(saved[0]).toEqual(block);expect(global.startlijstScopes[scope]).toMatchObject(settings);
 const selectedScope='["WE2",""]';
 await save([block,...entries],{...settings,trailMode:'separate',classTrailModes:{WE2:'combined'}},selectedScope);
 const stored=await readConfig();expect(stored.trailMode).toBe('combined');expect(stored.classTrailModes).toEqual({WE3:'separate'});
 expect(stored.startlijstScopes[selectedScope]).toMatchObject({trailMode:'separate',classTrailModes:{WE2:'combined'},pauses:[{...block,position:0}]});
 // A block move changes its position, never its fixed time; automatic mode retains the saved choice.
 await save([...entries,{...block,startMode:'automatic'}],settings);
 expect((await readConfig()).pauses[0]).toMatchObject({startMode:'automatic',fixedStart:'12:30',position:entries.length});
});
it('rolls back invalid fixed times and planning modes atomically',async()=>{
 const before=await readConfig(),count=(await db.query('SELECT count(*)::integer AS n FROM public.inschrijvingen')).rows[0].n;
 for(const row of [{id:'bad',type:'walk',duration:10,startMode:'fixed',fixedStart:'25:00'},{id:'bad',type:'break',duration:10,startMode:'fixed',fixedStart:'12:00'}])
  await expect(save([entry('temporary'),row],{trailMode:'combined'})).rejects.toThrow('begintijd');
 await expect(save([entry('temporary')],{classTrailModes:{WE2:'typo'}})).rejects.toThrow('planningswijze');
 expect(await readConfig()).toEqual(before);expect((await db.query('SELECT count(*)::integer AS n FROM public.inschrijvingen')).rows[0].n).toBe(count);
});

it('keeps Saturday and Sunday configurations isolated',async()=>{
 const saturday=await readConfig();
 const sunday='00000000-0000-0000-0000-000000000003';
 expect((await db.query('SELECT startlijst_config FROM public.wedstrijden WHERE id=$1',[sunday])).rows[0].startlijst_config).toEqual({trailStart:'10:00',trailMode:'separate',pauses:[]});
 await db.query('SELECT public.save_startlijst($1,$2,$3,$4)',[sunday,JSON.stringify([entry('Sunday rider')]),JSON.stringify({trailStart:'14:00',trailMode:'combined'}),scope]);
 expect(await readConfig()).toEqual(saturday);
});

it('persists and removes class intervals, validates atomically and preserves registration details',async()=>{
 const entries=(await db.query('SELECT * FROM public.inschrijvingen WHERE wedstrijd_id=$1',[wedstrijd])).rows.map(r=>({...r,type:'entry',dbId:r.id}));
 const before=(await db.query('SELECT * FROM public.inschrijvingen ORDER BY id')).rows;
 const classIntervals={WE4:{dressuur:9,trail:10,speed:5},WE2:{trail:8,speed:4},WE1:{trail:6}};
 await save(entries,{classIntervals});expect((await readConfig()).classIntervals).toEqual(classIntervals);
 for(const invalid of [{WE2:{trail:0}},{WE2:{speed:1.5}},{WE2:{trail:'8'}},{WE2:[]},{WE2:{unknown:4}}])
  await expect(save([entry('Must rollback')],{classIntervals:invalid})).rejects.toThrow(/nterval/);
 expect((await db.query('SELECT * FROM public.inschrijvingen ORDER BY id')).rows.map(({volgorde,...r})=>r)).toEqual(before.map(({volgorde,...r})=>r));
 const selectedScope='["WE2",""]';
 await save(entries,{classIntervals:{WE2:{trail:9}}},selectedScope);
 expect((await readConfig()).classIntervals).toEqual(classIntervals);
 expect((await readConfig()).startlijstScopes[selectedScope].classIntervals).toEqual({WE2:{trail:9}});
 await save(entries,{classIntervals:{}});expect((await readConfig()).classIntervals).toEqual({});
});
