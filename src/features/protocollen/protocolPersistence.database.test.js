// @vitest-environment node
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {beforeAll,afterAll,it,expect} from 'vitest';
import {saveProtocol} from './protocolPersistence.js';
import {obstacleLabel} from '../../rules/weh/obstacles.js';
let db;
const admin='00000000-0000-0000-0000-000000000001',wedstrijd='00000000-0000-0000-0000-000000000002';
const legacy=['Gang met hoed/beker: omzetten, recht of slalom achterwaarts','3 vaten','Garrocha ABC','Round pen rechts','Slalom','Brug','Tafel met kan','Poort achterwaarts'];
const client=()=>({rpc:async(name,args)=>{
 try { const result=await db.query('SELECT public.save_protocol_items($1,$2,$3,$4) AS items',[args.p_wedstrijd_id,args.p_klasse,JSON.stringify(args.p_items),args.p_expected==null?null:JSON.stringify(args.p_expected)]);return {data:result.rows[0].items}; }
 catch(error){return {error};}
}});
const read=async()=> (await db.query('SELECT * FROM public.wedstrijden WHERE id=$1',[wedstrijd])).rows[0];
beforeAll(async()=>{
 db=new PGlite();await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE public.admins(user_id uuid PRIMARY KEY);
 CREATE TABLE public.wedstrijden(id uuid PRIMARY KEY,naam text,startlijst_config jsonb,protocol_config jsonb NOT NULL DEFAULT '{}'::jsonb);
 GRANT USAGE ON SCHEMA public,auth TO authenticated;GRANT SELECT ON public.admins TO authenticated;GRANT SELECT,UPDATE ON public.wedstrijden TO authenticated;`);
 await db.exec(readFileSync(new URL('../../../supabase/migrations/20260924080558_central_protocol_items.sql',import.meta.url),'utf8'));
 await db.query('INSERT INTO public.admins VALUES($1)',[admin]);
 await db.query('INSERT INTO public.wedstrijden VALUES($1,$2,$3,$4)',[wedstrijd,'Behouden wedstrijd',JSON.stringify({interval:7,rowOrder:['id1','id2'],pauses:[{label:'Pauze',duration:10}]}),JSON.stringify({we2:legacy,we4:['Gang met beker omzetten+achterwaarts']})]);
 await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[admin]);await db.exec('SET ROLE authenticated');
},30000);
afterAll(async()=>db?.close());
it('loads legacy arrays, saves unchanged and reloads through a separate client without migrating data',async()=>{
 const before=await read();expect(obstacleLabel(before.protocol_config.we2[0],'we2')).toBe('Rechte gang met beker – achterwaarts');
 expect(await saveProtocol(client(),wedstrijd,'WE2',legacy,legacy)).toEqual(legacy);
 expect(await read()).toEqual(before);
 const next=[legacy[1],legacy[0],...legacy.slice(2)];await saveProtocol(client(),wedstrijd,'we2',next,legacy);
 expect((await read()).protocol_config.we2).toEqual(next);
 expect((await read()).protocol_config.we4).toEqual(before.protocol_config.we4);
 expect((await read()).startlijst_config).toEqual(before.startlijst_config);
});
it('keeps optimistic locking and preserves saved data after invalid variants or stale writes',async()=>{
 const before=await read();
 await expect(saveProtocol(client(),wedstrijd,'we2',legacy,legacy)).rejects.toThrow('inmiddels gewijzigd');
 await expect(saveProtocol(client(),wedstrijd,'we4',['Gang met beker omzetten+achterwaarts'],before.protocol_config.we4)).rejects.toThrow('niet eenduidig');
 expect(await read()).toEqual(before);
});
it('retains the original RPC string validation and admin authorization',async()=>{
 const before=await read();
 const bad=await client().rpc('save_protocol_items',{p_wedstrijd_id:wedstrijd,p_klasse:'we2',p_items:[{obstacleId:'bridge'}],p_expected:before.protocol_config.we2});expect(bad.error.message).toContain('Ongeldige hindernis');
 await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
 await expect(saveProtocol(client(),wedstrijd,'we2',legacy,before.protocol_config.we2)).rejects.toThrow('Geen beheerrechten');
 expect(await read()).toEqual(before);
});
