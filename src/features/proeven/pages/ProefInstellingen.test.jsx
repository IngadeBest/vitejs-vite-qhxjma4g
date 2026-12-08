import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import ProefInstellingen from './ProefInstellingen';
const db=vi.hoisted(()=>({tests:[],writes:[]}));
vi.mock('@/features/wedstrijden/context/WedstrijdContext',()=>({useWedstrijdContext:()=>({wedstrijden:[{id:'w',naam:'Fictieve wedstrijd',datum:'2026-12-12'}],selectedWedstrijdId:'w',selectedWedstrijd:{id:'w',protocol_config:{we1:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','Rechte gang met bel']}},setSelectedWedstrijdId:vi.fn()})}));
vi.mock('@/lib/supabaseClient',()=>({supabase:{from:(table)=>{
 const q={select:()=>q,order:()=>q,eq:()=>q,maybeSingle:async()=>({data:{protocol_config:{we1:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','Rechte gang met bel','Brug']}},error:null}),then:r=>Promise.resolve({data:db.tests,error:null}).then(r),insert:v=>{db.writes.push(v[0]);return q;},update:v=>{db.writes.push(v);return q;}};return q;
}}}));
let root,host;
beforeEach(async()=>{globalThis.IS_REACT_ACT_ENVIRONMENT=true;db.tests=[];db.writes=[];vi.stubGlobal('alert',vi.fn());host=document.createElement('div');root=createRoot(host);await act(async()=>root.render(<ProefInstellingen/>));});
afterEach(async()=>{await act(async()=>root.unmount());vi.unstubAllGlobals();});
async function change(el,value){await act(async()=>{Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
async function click(label){await act(async()=>[...host.querySelectorAll('button')].find(x=>x.textContent===label).click());}
it('automatically fills and stores each official maximum and version',async()=>{
 for(const [klasse,max] of [['Introductieklasse (WE0)',270],['WE1',300],['WE2',280],['WE2+',300],['WE3',270],['WE4',270],['Junioren',240],['Young Riders',300]]){
  await change(host.querySelector('[name="klasse"]'),klasse);
  expect(host.querySelector('[name="max_score"]').value).toBe(String(max));expect(host.querySelector('[name="max_score"]').readOnly).toBe(true);
  await change(host.querySelector('[name="naam"]'),'Officiële proef');await click('Toevoegen');
  expect(db.writes.at(-1)).toMatchObject({klasse,max_score:max,scoring_config:{maximum:max,rulesVersion:'2026-v10'}});
 }
});
it('derives style maximum from the fresh saved course, not stale context, including one ABC mark',async()=>{
 await change(host.querySelector('[name="onderdeel"]'),'Stijltrail');
 expect(host.querySelector('[name="max_score"]').value).toBe('110');
});
it('only permits a custom maximum with an explicit advanced choice and reason',async()=>{
 const check=[...host.querySelectorAll('input[type="checkbox"]')].find(e=>e.parentElement.textContent.includes('Afwijkende proef'));
 await act(async()=>check.click());
 await change(host.querySelector('[aria-label="Afwijkend maximum"]'),'200');await change(host.querySelector('[name="naam"]'),'Eigen proef');
 await click('Toevoegen');expect(db.writes).toHaveLength(0);
 await change(host.querySelector('[aria-label="Toelichting afwijkende proef"]'),'Training');await click('Toevoegen');
 expect(db.writes[0]).toMatchObject({max_score:200,scoring_config:{custom:true,reason:'Training',officialMaximum:300}});
});
it('retains the historical maximum when editing a saved test',async()=>{
 db.tests=[{id:7,wedstrijd_id:'w',naam:'Oud',klasse:'WE0',onderdeel:'Dressuur',max_score:200}];
 await act(async()=>root.unmount());root=createRoot(host);await act(async()=>root.render(<ProefInstellingen/>));
 await click('Bewerken');expect(host.querySelector('[name="max_score"]').value).toBe('200');
 await click('Bijwerken');expect(db.writes[0]).toMatchObject({max_score:200});expect(db.writes[0]).not.toHaveProperty('scoring_config');
});
