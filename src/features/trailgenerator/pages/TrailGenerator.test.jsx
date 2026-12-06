import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import TrailGenerator,{shapeType} from './TrailGenerator';
import {CLASSES} from '@/rules/weh/classes';
import {obstacleOptions} from '@/rules/weh/obstacles';
let root,container;
beforeEach(()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 container=document.createElement('div');document.body.append(container);root=createRoot(container);
 vi.spyOn(SVGElement.prototype,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:760,height:500});
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();vi.restoreAllMocks();});
async function click(label){await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent===label).click());}
async function add(name){
 const entry=[...container.querySelectorAll('[draggable]')].find(el=>el.textContent===name);
 await act(async()=>{const e=new Event('dragstart',{bubbles:true});e.dataTransfer={};entry.dispatchEvent(e);});
 await act(async()=>{const e=new Event('drop',{bubbles:true});e.clientX=100;e.clientY=100;e.dataTransfer={};container.querySelector('svg').dispatchEvent(e);});
}
it('uses the central catalog for all eight separate class tabs',async()=>{
 await act(async()=>root.render(<TrailGenerator/>));
 for(const c of CLASSES){await click(c.naam);expect([...container.querySelectorAll('[draggable]')].map(el=>el.textContent)).toEqual(obstacleOptions(c.code));}
});
it('keeps per-class drawings and displays validation while selecting and deleting',async()=>{
 await act(async()=>root.render(<TrailGenerator/>));await add('Gang met beker omzetten – voorwaarts');
 const pdf=()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Exporteer PDF');expect(pdf().disabled).toBe(true);
 expect(container.textContent).toContain('Parcours nog niet compleet');
 for(const n of ['Slalom','Brug','3 Tonnen','Parallelslalom','Rechte gang met bel'])await add(n);
 expect(pdf().disabled).toBe(false);
 await click('Young Riders');expect(container.textContent).toContain('Slalom achterwaarts');expect(container.querySelectorAll('button[title="Verwijder"]')).toHaveLength(0);
 await add('Slalom achterwaarts');expect(pdf().disabled).toBe(false);expect(container.textContent).toContain('Nog te bevestigen');
 await click('Introductieklasse (WE0)');expect(container.querySelectorAll('button[title="Verwijder"]')).toHaveLength(6);
 await act(async()=>container.querySelector('button[title="Verwijder"]').click());expect(pdf().disabled).toBe(true);
});
it('uses obstacle identity rather than overlapping name substrings for drawings',()=>{
 expect(shapeType('Slalom')).toBe('slalom');expect(shapeType('Parallelslalom')).toBe('parallelslalom');
 expect(shapeType('Slalom achterwaarts')).toBe('cupgang');expect(shapeType('Rechte gang met beker – achterwaarts')).toBe('cupgang');
 expect(shapeType('L-gang met bel')).toBe('lgang');expect(shapeType('Rechte gang met bel')).toBe('gang');
 expect(shapeType('3 Tonnen')).toBe('vaten3');expect(shapeType('2 tonnen voorwaarts+achterwaarts')).toBe('acht');
});
