import { beforeEach, expect, it, vi } from 'vitest';
const db = vi.hoisted(() => ({ rows: [], active: [], readError: null, insertError: null, competition: {id:'w', naam:'Test',status:'open',datum:'2027-10-01',wachtlijst_enabled:true} }));
vi.mock('@supabase/supabase-js', () => ({createClient: () => ({from: table => {
  let inserting, page;
  const q = {select:()=>q,eq:()=>q,or:()=>q,limit:()=>q,order:()=>q,range:(a,b)=>{page=[a,b];return q;},insert: payload=>{inserting=payload;return q;},
    single: async()=>({data:db.competition}),maybeSingle: async()=>({data:null}),
    then: resolve => {
      if(inserting && !db.insertError) db.rows.push({table,...inserting});
      return Promise.resolve({data:table==='wedstrijden'?[db.competition]:page?db.active.slice(page[0],page[1]+1):[],error:inserting?db.insertError:page?db.readError:null}).then(resolve);
    }};return q;
}})}));
let register, waitlist;
beforeEach(async()=>{
  vi.stubEnv('SUPABASE_URL','https://example.supabase.co'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test'); vi.stubEnv('SUPABASE_ANON_KEY','test');
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true})); db.rows=[]; db.active=[]; db.readError=null; db.insertError=null;
  register=(await import('../api/inschrijvingen.js')).default; waitlist=(await import('../api/wachtlijst.js')).default;
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const valid={terms_accepted:true,terms_version:'2026-10-07',wedstrijd_id:'w',klasse:'we1',ruiter:'Test',paard:'Pony',email:'test@example.invalid',geboortedatum_ruiter:'2010-10-08',stal_nodig:false};
async function call(handler, body){const res={code:0,status(n){this.code=n;return this;},json(body){this.body=body;return this;}}; await handler({method:'POST',body},res);return res;}
it.each(['registration','waitlist'])('%s rejects missing birth date server-side',async kind=>{
 const result=await call(kind==='registration'?register:waitlist,{...valid,geboortedatum_ruiter:null});
 expect(result.code).toBe(400); expect(db.rows).toEqual([]);
});
it.each(['registration','waitlist'])('%s validates stall details before inserting',async kind=>{
 const handler=kind==='registration'?register:waitlist;
 expect((await call(handler,{...valid,stal_nodig:true})).code).toBe(400);
 expect((await call(handler,{...valid,stal_nodig:true,stokmaat_cm:170})).code).toBe(400);
 expect(db.rows).toEqual([]);
 expect((await call(handler,{...valid,stal_nodig:true,stokmaat_cm:170,stalmaat:'groot',leeftijd_ruiter:99})).code).toBe(200);
 expect(db.rows[0]).toMatchObject({geboortedatum_ruiter:'2010-10-08',leeftijd_ruiter:16,stokmaat_cm:170,stalmaat:'groot',stal_nodig:true});
});
it('permits no stall without height or size',async()=>{
 expect((await call(register,valid)).code).toBe(200);
 expect(db.rows[0]).toMatchObject({stal_nodig:false,stalmaat:null,stokmaat_cm:null});
});

it.each(['registration','waitlist'])('%s rejects absent, unchecked, nonboolean or stale acceptance',async kind=>{
 const handler=kind==='registration'?register:waitlist;
 for (const patch of [{terms_accepted:undefined},{terms_accepted:false},{terms_accepted:'true'},{terms_version:'old'},{terms_version:undefined}]) {
   const result=await call(handler,{...valid,...patch}); expect(result.code).toBe(400); expect(result.body.error).toBe('TERMS_REQUIRED');
 }
 expect(db.rows).toEqual([]);
});
it.each(['registration','waitlist'])('%s records the version and server time, ignoring a supplied timestamp',async kind=>{
 const before=Date.now(); const handler=kind==='registration'?register:waitlist;
 expect((await call(handler,{...valid,terms_accepted_at:'1999-01-01T00:00:00Z'})).code).toBe(200);
 expect(db.rows[0]).toMatchObject({terms_accepted:true,terms_version:'2026-10-07'});
 const timestamp=Date.parse(db.rows[0].terms_accepted_at); expect(timestamp).toBeGreaterThanOrEqual(before); expect(timestamp).toBeLessThanOrEqual(Date.now());
});

it('accepts a different rider/horse using the same email, but rejects the actual duplicate beyond the first ten',async()=>{
 db.active=Array.from({length:15},(_,i)=>({...valid,id:String(i),ruiter:`Other ${i}`,paard:`Horse ${i}`}));
 expect((await call(register,valid)).code).toBe(200);
 db.rows=[];db.active[14]={...valid,klasse:'WE1'};
 expect((await call(register,valid)).code).toBe(409);expect(db.rows).toHaveLength(0);
});
it('never acknowledges a failed duplicate read or failed insert',async()=>{
 db.readError=new Error('read failed');expect((await call(register,valid)).code).toBe(503);expect(db.rows).toHaveLength(0);
 db.readError=null;db.insertError=new Error('insert failed');expect((await call(register,valid)).code).toBe(500);expect(db.rows).toHaveLength(0);
 expect(fetch).not.toHaveBeenCalled();
});
