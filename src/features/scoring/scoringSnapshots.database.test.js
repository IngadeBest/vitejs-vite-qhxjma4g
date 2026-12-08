// @vitest-environment node
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {beforeAll,afterAll,it,expect} from 'vitest';
import {createTestDefinition} from '../../rules/weh/testDefinition';
let db;
const file=name=>readFileSync(new URL(`../../../supabase/migrations/${name}`,import.meta.url),'utf8');
const definition=createTestDefinition({klasse:'we0',onderdeel:'Dressuur'});
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE ROLE authenticated; CREATE TABLE proeven(id integer PRIMARY KEY,wedstrijd_id text,klasse text,onderdeel text,max_score numeric,naam text);
 CREATE TABLE scores(id serial PRIMARY KEY,wedstrijd_id text,proef_id integer,ruiter_id integer,score numeric,dq boolean);
 INSERT INTO proeven VALUES(1,'old','WE0','Dressuur',200,'Historische proef'),(2,'new','WE0','Dressuur',270,'Nieuwe proef');
 INSERT INTO scores(wedstrijd_id,proef_id,ruiter_id,score,dq) VALUES('old',1,7,150,false);`);
 await db.exec(file('20260924131811_score_processing.sql'));
 await db.exec(file('20261207084822_weh_scoring_snapshots.sql'));
 await db.query('UPDATE proeven SET scoring_config=$1 WHERE id=2',[JSON.stringify(definition)]);
 await db.exec(`ALTER TABLE proeven ENABLE ROW LEVEL SECURITY; ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
 GRANT SELECT ON proeven TO authenticated; GRANT SELECT,INSERT,UPDATE ON scores TO authenticated; GRANT USAGE ON SEQUENCE scores_id_seq TO authenticated;
 CREATE POLICY test_proeven_read ON proeven FOR SELECT TO authenticated USING(true);
 CREATE POLICY test_scores_access ON scores TO authenticated USING(true) WITH CHECK(true);`);
},30000);
afterAll(async()=>db?.close());
it('does not backfill historical tests, scores, versions or maxima',async()=>{
 const t=(await db.query('SELECT * FROM proeven WHERE id=1')).rows[0];
 const s=(await db.query('SELECT * FROM scores WHERE proef_id=1')).rows[0];
 expect(t).toMatchObject({max_score:'200',scoring_config:null});expect(s).toMatchObject({score:'150',rules_version:null,score_details:null});
});
it('saves and reloads a versioned test and score as a score volunteer without test write permissions',async()=>{
 await db.exec('SET ROLE authenticated');
 await db.query("INSERT INTO scores(wedstrijd_id,proef_id,ruiter_id,score,dq,result_status,score_details) VALUES('new',2,1,202.5,false,'completed',$1)",[JSON.stringify({max:270,inputMode:'net_total',testVersion:definition.testVersion})]);
 const t=(await db.query('SELECT * FROM proeven WHERE id=2')).rows[0];
 const s=(await db.query('SELECT * FROM scores WHERE proef_id=2')).rows[0];
 expect(t.scoring_config).toEqual(definition);expect(s).toMatchObject({score:'202.5',score_details:{max:270,inputMode:'net_total'}});
 await expect(db.query('UPDATE proeven SET max_score=200 WHERE id=2')).rejects.toThrow('permission denied');
 await db.exec('RESET ROLE');
});
it('locks scored historical and new definitions even for the administrator',async()=>{
 for(const id of [1,2]) {
  await expect(db.query('UPDATE proeven SET max_score=300 WHERE id=$1',[id])).rejects.toThrow('vergrendeld');
  await expect(db.query("UPDATE proeven SET klasse='WE1' WHERE id=$1",[id])).rejects.toThrow('vergrendeld');
 }
 await expect(db.query('UPDATE proeven SET scoring_config=$1 WHERE id=1',[JSON.stringify(definition)])).rejects.toThrow('vergrendeld');
 expect((await db.query('SELECT score FROM scores WHERE proef_id=1')).rows[0].score).toBe('150');
});
it('rejects missing, excessive and non-half scores at the database boundary',async()=>{
 for(const score of [null,271,200.25])await expect(db.query("INSERT INTO scores(wedstrijd_id,proef_id,ruiter_id,score,dq,result_status) VALUES('new',2,99,$1,false,'completed')",[score])).rejects.toThrow('Ongeldige totaalscore');
 await db.query("INSERT INTO scores(wedstrijd_id,proef_id,ruiter_id,score,dq,result_status) VALUES('new',2,99,null,false,'retired')");
 expect((await db.query('SELECT result_status,score FROM scores WHERE ruiter_id=99')).rows).toEqual([{result_status:'retired',score:null}]);
});
it('stores an explicit custom maximum without changing any official or historical test',async()=>{
 const custom=createTestDefinition({klasse:'we0',onderdeel:'Dressuur',customMaximum:200,reason:'Oefenproef'});
 await db.query("INSERT INTO proeven(id,wedstrijd_id,klasse,onderdeel,max_score,scoring_config) VALUES(3,'custom','WE0','Dressuur',200,$1)",[JSON.stringify(custom)]);
 await db.query("INSERT INTO scores(wedstrijd_id,proef_id,ruiter_id,score,dq,result_status) VALUES('custom',3,1,150,false,'completed')");
 expect((await db.query('SELECT max_score FROM proeven ORDER BY id')).rows.map(t=>t.max_score)).toEqual(['200','270','200']);
});
