import {describe,it,expect} from 'vitest';
import {dressageTest,dressageMaximum} from './dressage';
import {createTestDefinition} from './testDefinition';
import {calculateProtocol,calculatorRows} from '../../features/scoring/protocolCalculator';
import {validateTotal} from './validation';
import {calculateSpeed} from './speedTrail';
import {scoreStyle} from './styleTrail';
import {calculateStandings} from './rankings';
import {SCORING_REVISION} from './metadata';
import {buildWehProtocolPdf} from '../../pdf/wehProtocolPdf';
import {buildResults} from '../../../server/publicResults';
// Independently read from the eight official PDFs downloaded 07-12-2026.
const references=[['we0',21,6,270,202.5],['we1',24,6,300,225],['we2',22,6,280,210],['we2p',24,6,300,225],['we3',22,5,270,202.5],['we4',22,5,270,202.5],['junior',19,5,240,180],['yr',21,5,300,225]];
describe('WEH source references 7 December 2026',()=>{
 it.each(references)('%s keeps the verified exercises, maximum, coefficients and actual PDF',(klasse,exercises,general,max,sevenHalf)=>{
  const test=dressageTest(klasse), snapshot=createTestDefinition({klasse,onderdeel:'Dressuur'});
  expect(test.items.filter(x=>x.kind==='exercise')).toHaveLength(exercises);
  expect(test.items.filter(x=>x.kind==='general')).toHaveLength(general);
  expect(new Set(test.items.map(x=>x.number)).size).toBe(exercises+general);
  expect(dressageMaximum(klasse,test.version)).toBe(max);
  expect(snapshot.maximum).toBe(max);
  const rows=calculatorRows({klasse,onderdeel:'Dressuur',max_score:max,scoring_config:snapshot});
  expect(calculateProtocol(rows,rows.map(()=>'7,5'),'5')).toMatchObject({raw:sevenHalf,score:sevenHalf-5,max});
  const pdf=buildWehProtocolPdf({klasse,onderdeel:'Dressuur',scoring_config:snapshot,stored_maximum:max,ruiter:'Test',startnummer:'007'}).output();
  expect(pdf).toContain(`(${max})`);expect(pdf).toContain(test.version);expect(pdf).toContain('(007)');
 });
 it('refuses unknown future versions and preserves independent historical snapshots',()=>{
  expect(()=>dressageMaximum('we0','2027')).toThrow('Onbekende proefversie');
  const saved=createTestDefinition({klasse:'we0',onderdeel:'Dressuur'});
  saved.items[0].text='Historische oefening';
  expect(dressageTest('we0').items[0].text).not.toBe('Historische oefening');
  const pdf=buildWehProtocolPdf({klasse:'we0',onderdeel:'Dressuur',scoring_config:saved}).output();
  expect(pdf).toContain('Historische oefening');
  expect(validateTotal({klasse:'we0',onderdeel:'Dressuur',max_score:200,score:150}).valid).toBe(true);
 });
 it('keeps an explicit custom maximum separate from official marks',()=>{
  expect(()=>createTestDefinition({klasse:'we0',onderdeel:'Dressuur',customMaximum:200})).toThrow('toelichting');
  const custom=createTestDefinition({klasse:'we0',onderdeel:'Dressuur',customMaximum:200,reason:'Aangepaste oefenproef'});
  expect(custom).toMatchObject({maximum:200,officialMaximum:270,custom:true});
  expect(()=>calculatorRows({klasse:'we0',onderdeel:'Dressuur',scoring_config:custom})).toThrow('Afwijkende proef');
  expect(()=>buildWehProtocolPdf({klasse:'we0',onderdeel:'Dressuur',scoring_config:custom})).toThrow('Afwijkende proef');
  expect(validateTotal({klasse:'we0',onderdeel:'Dressuur',max_score:200,scoring_config:custom,score:150}).valid).toBe(true);
  for(const score of [null,undefined,NaN,201,'75%',150.25])expect(validateTotal({klasse:'we0',onderdeel:'Dressuur',max_score:200,score}).valid).toBe(false);
 });
 it('uses the saved course as one assessment per obstacle including ABC',()=>{
  const definition=createTestDefinition({klasse:'we1',onderdeel:'Stijltrail',course:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','Rechte gang met bel']});
  expect(definition.maximum).toBe(100);expect(definition.items).toHaveLength(10);
  const rows=calculatorRows({klasse:'we1',onderdeel:'Stijltrail',scoring_config:definition,max_score:100},{we1:['Brug']});
  expect(rows).toHaveLength(10);expect(rows[0].label).toContain('Garrocha');
 });
 it('applies the Junior three-zero rule only to obstacle marks (v10 p27)',()=>{
  expect(scoreStyle('junior',[0,0,0,7,7,7,7,7],[7,7,7,7,7]).status).toBe('disqualified');
  expect(scoreStyle('junior',[0,0,7,7,7,7,7,7],[0,0,0,0,0]).status).toBe('completed');
  const test={klasse:'junior',onderdeel:'Stijltrail',max_score:130};
  const rows=calculatorRows(test);
  expect(calculateProtocol(rows,rows.map((r,i)=>i<3?'0':'7'),'0',test).status).toBe('disqualified');
 });
});
const participants=[1,2,3,4].map(id=>({id,klasse:'WE2',naam:`Test ${id}`}));
const tests=['Dressuur','Stijltrail','Speedtrail'].map((onderdeel,id)=>({id,klasse:'WE2',onderdeel,max_score:id===0?280:id===1?150:null}));
const revised=tests.map(t=>({...t,scoring_config:{scoringRevision:SCORING_REVISION}}));
const score=(ruiter_id,proef_id,value,status='completed')=>({ruiter_id,proef_id,score:value,result_status:status});
describe('versioned ranking references: §2.4 and appendix 2',()=>{
 it('ranks one DQ before two DQs regardless of points, for old and new tests',()=>{
  const scores=[score(1,0,200),score(1,1,null,'disqualified'),score(1,2,70),score(2,0,210),score(2,1,null,'disqualified'),score(2,2,null,'disqualified'),score(3,0,205),score(3,1,100),score(3,2,60),score(4,0,202),score(4,1,95),score(4,2,65)];
  const args={klasse:'WE2',participants,scores};
  for (const snapshot of [tests,revised,[tests[0],...revised.slice(1)]]) {
   expect(calculateStandings({...args,tests:snapshot}).eindstand.filter(r=>r.id<3).map(r=>r.id)).toEqual([1,2]);
  }
 });
 it('ranks two finishes with NS above two DQs, and elimination last',()=>{
  const scores=[score(1,0,200),score(1,1,null,'disqualified'),score(1,2,null,'disqualified'),score(2,0,210),score(2,1,null,'not_started'),score(2,2,60),score(3,0,null,'eliminated')];
  const r=calculateStandings({klasse:'WE2',participants:participants.slice(0,3),tests:revised,scores});
  expect(r.eindstand.map(x=>x.id)).toEqual([2,1,3]);expect(r.preliminary).toBe(false);
 });
 it('represents voluntary retirement without inventing zero or subsequent elimination',()=>{
  const scores=[score(1,0,null,'retired'),score(1,1,100),score(1,2,60)];
  const r=calculateStandings({klasse:'WE2',participants:participants.slice(0,1),tests:revised,scores});
  expect(r.eindstand[0].onderdelen.Dressuur).toMatchObject({status:'retired',scoreLabel:'VV',plaatsingspunten:0});
  expect(r.dressageStarterCount).toBe(1);expect(r.preliminary).toBe(false);
 });
 it('keeps the public and administrative ranking and percentages identical',()=>{
  const scores=participants.flatMap((p,i)=>[score(p.id,0,210-i*7),score(p.id,1,105-i*5),score(p.id,2,60+i)]);
  const args={klasse:'WE2',participants,tests:revised,scores};
  const admin=calculateStandings(args);
  const pub=buildResults({entries:participants.map(p=>({...p,startnummer:p.id,ruiter:p.naam})),tests:revised,scores});
  expect(pub.hasErrors).toBe(false);
  expect(pub.sections[0].rows[0].score).toBe('210 (75.0%)');
  expect(pub.totals[0].rows.map(r=>r.score)).toEqual(admin.eindstand.map(r=>`${r.totaalpunten} punten`));
 });
});

describe('speed disqualification omissions from appendix 6',()=>{
 it.each(['jug_not_replaced','garrocha_barrel_before_return'])('%s does not produce a classified final time',id=>{
  expect(calculateSpeed('we2',60,[{id}])).toMatchObject({status:'disqualified',finalTime:null});
 });
});

it('separates VV, DQ and NS with equal points and leaves missing input provisional', () => {
 const scores = ['not_started','retired','disqualified'].flatMap((status,i) => [
  score(i+1,0,200), score(i+1,1,null,status), score(i+1,2,60),
 ]);
 const args = {klasse:'WE2',participants:participants.slice(0,3),tests,scores};
 const {eindstand} = calculateStandings(args);
 expect(eindstand.map(r => [r.onderdelen.Stijltrail.scoreLabel,r.plaats])).toEqual([
  ['VV','1'],['DQ','1'],['NS','3'],
 ]);
 const live = calculateStandings({...args,scores:scores.filter(s => s.ruiter_id!==1 || s.proef_id!==1)});
 expect(live.preliminary).toBe(true);
 expect(live.eindstand.find(r => r.id===1).onderdelen.Stijltrail.status).toBe('pending');
});
