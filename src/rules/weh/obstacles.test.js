import {describe,it,expect} from 'vitest';
import {CLASSES} from './classes.js';
import {OBSTACLE_CATALOG,OBSTACLES,COMBINED_OBSTACLES,CUP_VARIANTS,obstacleOptions,obstacleChoices,resolveObstacle,obstacleLabel,validateCourse,obstacleGuidance} from './obstacles.js';
import {obstacleSpeedRules} from './speedTrail.js';
import generatedCatalog from '../../data/obstakels.json';
import {buildProtocolPdf,generatePdfBlob} from '../../pdf/buildPdf.js';
import {buildWehProtocolPdf} from '../../pdf/wehProtocolPdf.js';
import {styleMaximum} from './styleTrail.js';
const legacy='Gang met hoed/beker: omzetten, recht of slalom achterwaarts';
const cases=[['we0','transfer_forward','Gang met beker omzetten – voorwaarts'],['we1','transfer_backward','Gang met beker omzetten – achterwaarts'],['we2','straight_backward','Rechte gang met beker – achterwaarts'],['we2p','straight_backward','Rechte gang met beker – achterwaarts'],...['we3','we4','junior','yr'].map(c=>[c,'slalom_backward','Slalom achterwaarts'])];
const complete=(c,items)=>[...items,...Array(Math.max(0,(CLASSES.find(k=>k.code===c).min||8)-items.length)).fill('Slalom')];
const courseFor=(c,choice)=>complete(c,choice.obstacleId==='garrocha_pickup'?[choice,'Ringsteken','Garrocha in een ton zetten']:choice.obstacleId==='garrocha_return'?['Garrocha uit een ton pakken','Ringsteken',choice]:choice.obstacleId==='ring'?['Garrocha uit een ton pakken',choice,'Garrocha in een ton zetten']:[choice]);
describe('WEH v10: independently verified class matrix (appendices 3/4)',()=>{
 it.each(cases)('%s offers its precise cup variant and interprets old generic names',(c,variant,name)=>{
  const choices=obstacleChoices(c).filter(o=>o.obstacleId==='cup_corridor');
  expect(choices).toEqual([{obstacleId:'cup_corridor',variant,label:name}]);
  for(const old of [legacy,'cup_corridor','Gang met beker omzetten']) {
   expect(resolveObstacle(old,c)).toEqual({obstacleId:'cup_corridor',variant});
   expect(obstacleLabel(old,c)).toBe(name);
  }
  expect(obstacleOptions(c)).not.toContain(legacy);
  expect(validateCourse(c,'stijl',complete(c,[legacy])).valid).toBe(true);
 });
 it.each(CLASSES.map(c=>[c.code]))('%s every offered variant validates and builds a real PDF',c=>{
  const choices=obstacleChoices(c);
  expect(new Set(choices.map(o=>o.label)).size).toBe(choices.length);
  expect(new Set(choices.map(o=>`${o.obstacleId}:${o.variant}`)).size).toBe(choices.length);
  for(const choice of choices){
   expect(resolveObstacle(choice.label,c)).toEqual({obstacleId:choice.obstacleId,variant:choice.variant});
   const course=courseFor(c,choice);
   expect(validateCourse(c,'stijl',course).errors,choice.label).toEqual([]);
   expect(buildProtocolPdf({klasse:c,onderdeel:'stijl'},course).output('blob').size).toBeGreaterThan(1000);
   expect(obstacleGuidance(choice,c).criteria).toBeTruthy();
  }
  const prohibited=c==='we0'?['jump','gate','sideways_pole','garrocha_pickup','garrocha_return','ring','bank','garrocha_combined']:c==='we1'?['bank']:[];
  expect([...new Set(choices.map(o=>o.obstacleId))].sort()).toEqual(OBSTACLE_CATALOG.map(o=>o.id).filter(id=>!prohibited.includes(id)).sort());
  expect(choices.filter(o=>o.obstacleId==='bell_corridor').map(o=>o.variant)).toEqual(['we0','we1'].includes(c)?['straight']:['straight','l_shape']);
  expect(choices.some(o=>o.obstacleId==='two_barrels'&&o.variant==='backward')).toBe(c==='we4');
  expect(choices.filter(o=>o.obstacleId==='gate').map(o=>o.variant)).toEqual(c==='we0'?[]:c==='we1'?['forward']:['forward','backward']);
  expect(generatedCatalog[CLASSES.find(k=>k.code===c).labelKey]).toEqual(obstacleOptions(c));
 });
 it.each(cases)('%s retains explicit invalid cup variants for correction',(c,expected)=>{
  for(const variant of ['transfer_forward','transfer_backward','straight_backward','slalom_backward'].filter(v=>v!==expected)){
   const item={obstacleId:'cup_corridor',variant};
   expect(resolveObstacle(item,c).variant).toBe(variant);
   const result=validateCourse(c,'stijl',complete(c,[item]));
   expect(result.issues).toContainEqual(expect.objectContaining({code:'variant',index:0,severity:'error'}));
   expect(result.errors.join(' ')).not.toMatch(/straight_backward|slalom_backward|cup_corridor/);
   expect(()=>buildProtocolPdf({klasse:c,onderdeel:'stijl'},complete(c,[item]))).toThrow('Kies');
  }
 });
 it('flags the ambiguous old backward label instead of silently reinterpreting it',()=>{
  expect(resolveObstacle('Gang met beker omzetten+achterwaarts','we4').variant).toBe('legacy_backward');
  expect(validateCourse('we4','stijl',complete('we4',['Gang met beker omzetten+achterwaarts'])).valid).toBe(false);
  expect(resolveObstacle({obstacleId:'cup_corridor'},'we2').variant).toBe('straight_backward');
 });
 it.each(CLASSES.map(c=>[c.code]))('%s filters Speedtrail without changing agreed uncertain rules',c=>{
  const choices=obstacleChoices(c,'speed');
  if(['we0','we1'].includes(c)){expect(choices).toEqual([]);return;}
  for(const choice of choices)expect(validateCourse(c,'speed',courseFor(c,choice)).errors,choice.label).toEqual([]);
  expect(choices.some(o=>o.obstacleId==='two_barrels'&&o.variant==='backward')).toBe(false);
  expect(validateCourse(c,'speed',['Tafel met kan'])).toMatchObject({valid:true,review:[expect.stringContaining('Nog te bevestigen')]});
  expect(obstacleSpeedRules('Ringsteken',c).find(r=>r.id==='ring_holder_down').seconds).toBe(5);
  expect(obstacleSpeedRules('Garrocha ABC',c).find(r=>r.id==='ring_returned').kind).toBe('bonus');
 });
 it('has eighteen families and one scored ABC combination, without conflating the slaloms and cups',()=>{
  expect(OBSTACLES).toHaveLength(18);expect(COMBINED_OBSTACLES).toHaveLength(1);
  const names=['Slalom','Parallelslalom','Slalom achterwaarts','Rechte gang met bel','L-gang met bel','Omhangen van een beker of kledingstuk'];
  expect(names.map(n=>resolveObstacle(n,'we4'))).toEqual([{obstacleId:'slalom',variant:'standard'},{obstacleId:'parallel_slalom',variant:'standard'},{obstacleId:'cup_corridor',variant:'slalom_backward'},{obstacleId:'bell_corridor',variant:'straight'},{obstacleId:'bell_corridor',variant:'l_shape'},{obstacleId:'cup_transfer',variant:'standard'}]);
 });
 it('distinguishes unfinished drafts, hard errors and unresolved source conflicts',()=>{
  expect(validateCourse('we2','stijl',['Brug'],{draft:true})).toMatchObject({valid:true,warnings:[expect.stringContaining('nog niet compleet')]});
  expect(validateCourse('we2','stijl',['Brug']).valid).toBe(false);
  expect(validateCourse('we0','stijl',['Sprong'],{draft:true}).valid).toBe(false);
  expect(validateCourse('we2','stijl',complete('we2',['Afsprong'])).review).toEqual([expect.stringContaining('Pagina 88')]);
  expect(validateCourse('yr','stijl',['Slalom achterwaarts'])).toMatchObject({valid:true,review:[expect.stringContaining('minimum- en maximum')]});
 });
 it('checks garrocha order and carried obstacles while permitting incomplete drafts',()=>{
  expect(validateCourse('we2','stijl',['Ringsteken'],{draft:true}).valid).toBe(true);
  expect(validateCourse('we2','stijl',complete('we2',['Ringsteken'])).valid).toBe(false);
  const carried=['Garrocha uit een ton pakken','Brug','Ringsteken','Garrocha in een ton zetten'];
  expect(validateCourse('we2','stijl',complete('we2',carried)).valid).toBe(false);
  for(const c of ['we3','we4','junior','yr'])expect(validateCourse(c,'stijl',complete(c,carried)).valid).toBe(true);
  expect(validateCourse('we3','stijl',complete('we3',[...carried.slice(0,2),'Round pen links',...carried.slice(2)])).valid).toBe(false);
 });
 it.each(cases)('%s renders legacy names correctly in individual, blob and batch protocols',async(c,variant,name)=>{
  const items=complete(c,[legacy,'Brug','3 vaten']);const original=JSON.stringify(items);
  const protocol={klasse:c,onderdeel:'stijl',wedstrijd_naam:'Bestaande wedstrijd',ruiter:'Ruiter Een',paard:'Paard Een',startnummer:17};
  const doc=buildProtocolPdf(protocol,items);
  const content=doc.internal.pages.flat().join('\n');
  expect(content).toContain(name.split(' – ')[0]);
  expect(content).not.toContain('Gang met hoed/beker:');
  expect(content).toContain(`(${styleMaximum(c,items.length)}) Tj`);
  expect(content).toContain('(Ruiter Een) Tj');expect(content).toContain('(017) Tj');
  expect((await generatePdfBlob(protocol,items)).type).toBe('application/pdf');
  doc.addPage();buildWehProtocolPdf({...protocol,ruiter:'Ruiter Twee',startnummer:18},items,doc);
  expect(doc.internal.pages.flat().join('\n')).toContain('(Ruiter Twee) Tj');
  expect(JSON.stringify(items)).toBe(original);
 });
});
