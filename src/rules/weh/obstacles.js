import { CLASSES, requireClass, normalizeComponent } from './classes.js';
import { styleRules } from './styleTrail.js';
const all = CLASSES.map(c=>c.code), from1 = all.filter(c=>c!=='we0'), from2 = from1.filter(c=>c!=='we1');
// Family IDs are stable; course occurrences and direction variants have separate identities.
const rows = [
 ['two_barrels','Acht om twee vaten',['2 tonnen','Acht om twee vaten/2 tonnen'],all,[70]],
 ['bridge','Brug',[],all,[71]],
 ['parallel_slalom','Parallelslalom',['Parallel slalom','Slalom tussen parallelle palen','Parellelslalom'],all,[72]],
 ['jump','Sprong over strobalen of een kruisje',['Sprong'],from1,[73]],
 ['pen','Live stock Roundpen',['Live stock pen','Round pen','Pen'],all,[74,75]],
 ['slalom','Slalom',['Enkele slalom'],all,[76]],
 ['three_barrels','3 Tonnen',['3 vaten','Drie vaten'],all,[77]],
 ['gate','Poort',['Poort voorwaarts'],from1,[78]],
 ['bell_corridor','Rechte gang of L met bel',['Gang met bel','Rechte gang met bel','Belgang'],all,[79]],
 ['jug_table','Tafel met kruik, fles of kan',['Tafel met kan','Tafel met kruik'],all,[80,81]],
 ['cup_corridor','Gang met hoed/beker: omzetten, recht of slalom achterwaarts',['Gang met beker omzetten','Gang met beker omzetten+achterwaarts','Slalom achterwaarts'],all,[81,82]],
 ['sideways_pole','Zijwaarts over een balk',['Zijwaarts over balk','Travers balk'],from1,[82]],
 ['garrocha_pickup','Garrocha uit een ton pakken',['Garrocha uit een vat halen','Garrocha uit ton'],from1,[84]],
 ['garrocha_return','Garrocha in een ton zetten',['Garrocha terugzetten in een vat','Garrocha in ton'],from1,[85]],
 ['ring','Ringsteken',[],from1,[86]],
 ['water','Door water rijden',['Greppel met water'],all,[87]],
 ['bank','Afsprong',[],from2,[88]],
 ['cup_transfer','Omhangen van een beker of kledingstuk',['Omhangen van beker of kledingstuk','Omhangen beker','Hoedje omhangen'],all,[89]],
];
export const OBSTACLES = Object.freeze(rows.map(([id,officialName,aliases,allowedClasses,sourcePages])=>Object.freeze({
 id,officialName,officialEnglishName:null,aliases,allowedClasses,allowedCategories:['open','jeugd','senioren','junioren','young_riders'],
 styleTrail:true,speedTrail:id==='jug_table'?'REVIEW REQUIRED':true,sourcePages,
 variants:id==='bridge'?['standard','opposite']:id==='jump'?['standard','cross','upright']:id==='sideways_pole'?['standard','parallel','angle']:id==='two_barrels'?['forward','backward']:id==='pen'?['left','right','both']:id==='gate'?['forward','backward']:id==='bell_corridor'?['straight','l_shape']:id==='cup_corridor'?['transfer_forward','transfer_backward','straight_backward','slalom_backward']:['standard'],
})));
// Bijlage 3 p.86: ophalen, ringsteken en terugzetten mogen samen één cijfer krijgen.
export const COMBINED_OBSTACLES = Object.freeze([Object.freeze({
 id:'garrocha_combined', officialName:'Garrocha uitnemen, ringsteken en terugzetten (ABC)',
 aliases:['Garrocha combinatie','Garrocha ABC','Garrocha: a. uit een ton pakken, b. ringsteken, c. in een ton zetten'], allowedClasses:from1,
 members:['garrocha_pickup','ring','garrocha_return'], variants:['standard'], sourcePages:[86],
 styleTrail:true, speedTrail:true,
})]);
export const OBSTACLE_CATALOG = Object.freeze([...OBSTACLES, ...COMBINED_OBSTACLES]);
// Class-dependent defaults are distinct from explicit choices. Never infer intent from a substring.
export const CUP_VARIANTS = Object.freeze({we0:'transfer_forward',we1:'transfer_backward',we2:'straight_backward',we2p:'straight_backward',we3:'slalom_backward',we4:'slalom_backward',junior:'slalom_backward',yr:'slalom_backward'});
const labels = {
 bridge:{standard:'Brug',opposite:'Brug – andere richting'},
 jump:{standard:'Sprong',cross:'Sprong – kruisje',upright:'Sprong – stijlsprong'},
 sideways_pole:{standard:'Zijwaarts over een balk',parallel:'Zijwaarts over twee parallelle balken',angle:'Zijwaarts over twee balken in een hoek'},
 two_barrels:{forward:'Acht om twee vaten',backward:'2 tonnen voorwaarts+achterwaarts'},
 pen:{left:'Round pen links',right:'Round pen rechts',both:'Round pen links/rechts'},
 gate:{forward:'Poort voorwaarts',backward:'Poort achterwaarts'},
 bell_corridor:{straight:'Rechte gang met bel',l_shape:'L-gang met bel'},
 cup_corridor:{transfer_forward:'Gang met beker omzetten – voorwaarts',transfer_backward:'Gang met beker omzetten – achterwaarts',straight_backward:'Rechte gang met beker – achterwaarts',slalom_backward:'Slalom achterwaarts',legacy_backward:'Gang met beker omzetten+achterwaarts (oude keuze)'},
};
const normalized=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
const aliasMap=new Map();
for(const o of OBSTACLE_CATALOG) for(const alias of [o.id,o.officialName,...o.aliases]) aliasMap.set(normalized(alias),{obstacleId:o.id});
for(const [id,variants] of Object.entries(labels)) for(const [variant,name] of Object.entries(variants)) aliasMap.set(normalized(name),{obstacleId:id,variant});
// The old JSON offered this label for incompatible classes: its intended cup movement is ambiguous.
// Keep it for deliberate correction, never silently turn it into a different exercise.
aliasMap.set(normalized('Gang met beker omzetten+achterwaarts'),{obstacleId:'cup_corridor',variant:'legacy_backward'});
export function allowedVariants(obstacle, klasse, onderdeel='Stijltrail') {
 const c=requireClass(klasse), component=normalizeComponent(onderdeel);
 if(!c.requiredComponents.includes(component)||!['Stijltrail','Speedtrail'].includes(component)||!obstacle.allowedClasses.includes(c.code))return [];
 if(component==='Speedtrail'&&obstacle.speedTrail===false)return [];
 if(obstacle.id==='cup_corridor')return [CUP_VARIANTS[c.code]];
 if(obstacle.id==='two_barrels')return c.code==='we4'&&component==='Stijltrail'?['forward','backward']:['forward'];
 if(obstacle.id==='gate')return c.code==='we1'?['forward']:['forward','backward'];
 if(obstacle.id==='bell_corridor')return ['we0','we1'].includes(c.code)?['straight']:['straight','l_shape'];
 return obstacle.variants;
}
export function resolveObstacle(value, klasse) {
 const c=requireClass(klasse);
 const found=typeof value==='string'?aliasMap.get(normalized(value)):value && typeof value==='object'?{...value}:null;
 const obstacle=OBSTACLE_CATALOG.find(o=>o.id===found?.obstacleId);
 if(!obstacle)return null;
 return {...found,variant:found.variant ?? (obstacle.id==='cup_corridor'?CUP_VARIANTS[c.code]:obstacle.variants[0])};
}
export function obstacleLabel(value, klasse) {
 const r=resolveObstacle(value,klasse),o=OBSTACLE_CATALOG.find(o=>o.id===r?.obstacleId);
 return o ? labels[o.id]?.[r.variant] || o.officialName : typeof value==='string'?value:'Onbekende hindernis';
}
export function obstacleChoices(klasse,onderdeel='Stijltrail') {
 return OBSTACLE_CATALOG.flatMap(o=>allowedVariants(o,klasse,onderdeel).filter(variant=>o.id!=='jump'||variant!=='standard').map(variant=>({obstacleId:o.id,variant,label:obstacleLabel({obstacleId:o.id,variant},klasse)})));
}
export function obstacleOptions(klasse,onderdeel='Stijltrail') { return obstacleChoices(klasse,onderdeel).map(o=>o.label); }
export function validateCourse(klasse, onderdeel, occurrences, {draft=false}={}) {
 const c=requireClass(klasse),component=normalizeComponent(onderdeel),issues=[];
 const add=(code,message,index=null,severity='error')=>issues.push({code,message,index,severity});
 if(!['Stijltrail','Speedtrail'].includes(component)||!c.requiredComponents.includes(component))add('component','Trailonderdeel niet toegestaan voor deze klasse.');
 if(!Array.isArray(occurrences))add('missing','Parcours ontbreekt.');
 else {
  if(component==='Stijltrail') {
   const r=styleRules(klasse);
   if(r.minObstacles==null)add('RR03','Nog te bevestigen: minimum- en maximumaantal hindernissen voor Junioren en Young Riders.',null,'review');
   else if(occurrences.length<r.minObstacles)add('minimum',`Parcours nog niet compleet: ${c.naam} vereist minimaal ${r.minObstacles} hindernissen (nu ${occurrences.length}).`,null,draft?'warning':'error');
   else if(occurrences.length>r.maxObstacles)add('maximum',`${c.naam} staat maximaal ${r.maxObstacles} hindernissen toe (nu ${occurrences.length}).`);
   if(!occurrences.length&&!r.minObstacles)add('empty','Voeg minimaal één hindernis toe.',null,draft?'warning':'error');
  }
  const ids=new Set();
  occurrences.forEach((item,index)=>{
   const r=resolveObstacle(item,klasse),o=OBSTACLE_CATALOG.find(o=>o.id===r?.obstacleId);
   if(!o){add('unknown','Onbekende hindernis. Kies een hindernis uit de catalogus.',index);return;}
   const allowed=allowedVariants(o,klasse,component);
   if(!allowed.length)add('prohibited',`${obstacleLabel(item,klasse)} is niet toegestaan in ${c.naam} ${component}. Verwijder of vervang deze hindernis.`,index);
   else if(!allowed.includes(r.variant)) {
    const correction=allowed.map(variant=>obstacleLabel({obstacleId:o.id,variant},klasse)).join(' of ');
    add(r.variant==='legacy_backward'?'ambiguous':'variant',r.variant==='legacy_backward'
     ? `Deze oude naam is niet eenduidig; bevestig waarheen de beker wordt verplaatst. Kies voor ${c.naam}: ${correction}.`
     : `${obstacleLabel(item,klasse)}: ongeldige uitvoering voor ${c.naam} ${component}. Kies ${correction}.`,index);
   }
   if(component==='Stijltrail'&&o.id==='bank'&&['we2','we2p'].includes(c.code))add('bank_gait','Nog te bevestigen: Afsprong WE2/WE2+. Pagina 88 noemt stap of galop; p.90 noemt alleen stap. Stem de uitvoering af met de jury.',index,'review');
   if(component==='Speedtrail'&&o.speedTrail==='REVIEW REQUIRED')add('RR05','Nog te bevestigen: tafel met kan in Speedtrail. Toelating voorlopig behouden volgens organisatieafspraak; regelboek p.80/90 en bijlage 6 spreken elkaar tegen.',index,'review');
   if(r.occurrenceId){if(ids.has(r.occurrenceId))add('duplicate','Dubbele hindernisidentiteit. Voeg deze uitvoering opnieuw toe vanuit de catalogus.',index);ids.add(r.occurrenceId);}
  });
 }
 // The string wire format is unchanged; expand identities only for validation, never for scoring.
 if(Array.isArray(occurrences)) {
  let carrying=false, pickupIndex=null, carriedObstacles=0;
  const incomplete=draft?'warning':'error';
  occurrences.forEach((item,index)=>{
   const id=resolveObstacle(item,klasse)?.obstacleId;
   if(id==='garrocha_pickup') {
    if(carrying)add('garrocha_order','Zet de garrocha terug voordat je deze opnieuw uitneemt.',index,incomplete);
    carrying=true;pickupIndex=index;carriedObstacles=0;
   } else if(id==='garrocha_return') {
    if(!carrying)add('garrocha_order','Voeg vóór het terugzetten het uitnemen van de garrocha toe.',index,incomplete);
    carrying=false;
   } else if(id==='ring'&&!carrying) add('garrocha_order','Voeg vóór het ringsteken het uitnemen van de garrocha toe, of kies de volledige ABC-combinatie.',index,incomplete);
   else if(id==='garrocha_combined'&&carrying)add('garrocha_order','De ABC-combinatie bevat al uitnemen en terugzetten. Zet de eerdere garrocha eerst terug.',index,incomplete);
   else if(carrying&&id&&id!=='ring'&&c.code!=='we4') {
    carriedObstacles++;
    if(!['we3','junior','yr'].includes(c.code)||!['bridge','pen'].includes(id)||carriedObstacles>1)
     add('garrocha_carried',`${c.naam}: ${['we3','junior','yr'].includes(c.code)?'naast ringsteken mag hoogstens één brug of roundpen':'naast ringsteken mag geen andere hindernis'} met de garrocha worden gereden. Verplaats deze hindernis buiten uitnemen en terugzetten.`,index);
   }
  });
  if(carrying)add('garrocha_order','Voeg na het uitnemen ook het terugzetten van de garrocha toe.',pickupIndex,incomplete);
 }
 const messages=severity=>issues.filter(i=>i.severity===severity).map(i=>`${i.index==null?'':`Hindernis ${i.index+1}: `}${i.message}`);
 const errors=messages('error');
 return {issues,errors,warnings:messages('warning'),review:messages('review'),valid:errors.length===0};
}

// Concise execution / assessment guidance, paraphrased from appendix 3 (printed pages).
// Gait chosen by the rider is guidance, not an extra scored obstacle or an imposed course variant.
const GUIDANCE = {
 two_barrels:['Begin rechts; symmetrische voltes, wissels midden tussen de vaten.','Takt, impuls, symmetrie, houding en kwaliteit/plaats van de wissel.'],
 bridge:['Over de brug in stap; éénmaal per richting mogelijk, als twee afzonderlijke beoordelingen.','Zekere benadering, regelmatige stap en overgangen; weifelen/verkeerde gang geeft onvoldoende.'],
 parallel_slalom:['Halve voltes tussen twee rijen palen; wissels op de middellijn.','Harmonie, precisie, hulpen en wissels; omgevallen paal geeft onvoldoende.'],
 jump:['Kruisje of stijlsprong, maximaal 50 cm; geen oxer of waterbak. Aanrijden in galop.','Springactie, zekerheid, takt, hulpen en midden van de sprong; afwerpen geeft onvoldoende.'],
 pen:['Eén richting of beide richtingen; bij twee richtingen volledig uitrijden vóór de draai.','Vertrouwen, hulpen, takt, stelling/buiging en uitvoering.'],
 slalom:['Minimaal vier palen in één rij; wissels midden tussen de palen.','Hulpen, wissels, stelling/buiging, vloeiendheid en takt.'],
 three_barrels:['Drie tonnen in driehoek; volg de voorgeschreven lijn.','Gewilligheid, hulpen, takt/impuls en vloeiende correcte wissels.'],
 gate:['Openen, passeren en sluiten met behoud van contact; richting volgens gekozen variant.','Vertrouwen, rust, contact en correcte uitvoering; niet loslaten of vluchten.'],
 bell_corridor:['Vierkant halthouden en hoorbaar bellen; uitrijden tot voorbij de markeringen.','Gewilligheid, hulpen, takt, aanleuning, halt en diagonaal achterwaarts; balk afwerpen geeft onvoldoende.'],
 jug_table:['Vierkant halt; kan boven het hoofd heffen en terugzetten; paard blijft stilstaan.','Zeker naderen, stilstand, beheerst optillen/terugzetten; te laag heffen geeft onvoldoende.'],
 cup_corridor:['Beker op de juiste paal; voorste en achterste palen rechtop; volledig door de uitgang.','Zekerheid, vloeiendheid, hulpen/reactie; aanraken verlaagt cijfer, omgooien geeft onvoldoende.'],
 sideways_pole:['Balk tussen voor- en achterbenen; volledig zijwaarts; alle hoeven door in-/uitgang.','Continuïteit en takt, ook in bochten; aanraken verlaagt cijfer, afwerpen geeft onvoldoende.'],
 garrocha_pickup:['Garrocha opnemen zonder ritmeverlies; maximaal één cirkel om de ton.','Zekerheid, ontspanning en hanteren; verstoring of ton om verlaagt cijfer.'],
 garrocha_return:['Garrocha blijft in de ton; bij uitstuiteren opnieuw correct terugzetten.','Zekerheid, ontspanning en hanteren; verkeerd terugzetten/oprapen kan diskwalificatie geven.'],
 ring:['Ring meenemen tot het terugzetten van de garrocha.','Takt, impuls en bedrevenheid; gemiste ring afzonderlijk maximaal 5, in ABC-lijn lager dan 7.'],
 water:['Natuurlijk ogende waterpassage, maximaal 40 cm diep; gang naar keuze.','Vertrouwen en zonder aarzeling doorgaan, zonder overdreven hulpen.'],
 bank:['Helling met afsprong van ongeveer 50 cm.','Rust en vertrouwen; aarzelend springen of veel hulpen verlaagt cijfer.'],
 cup_transfer:['Halt tussen twee palen, beker/kledingstuk omhangen, voorwaarts verlaten.','Vloeiendheid en correct omhangen; palen rechtop en beker correct geplaatst.'],
 garrocha_combined:['Uitnemen, ringsteken en terugzetten als één A-B-C-lijn en één cijfer.','Gezamenlijke beoordeling; gemiste ring geeft lager dan 7 voor de lijn.'],
};
export function obstacleGuidance(value,klasse,onderdeel='Stijltrail') {
 const c=requireClass(klasse),r=resolveObstacle(value,klasse),o=OBSTACLE_CATALOG.find(o=>o.id===r?.obstacleId);
 if(!o)return null;
 const advanced=['we3','we4','junior','yr'].includes(c.code);
 const instructions=[GUIDANCE[o.id][0]];
 const changes=c.code==='we1'?'eenvoudige wissels over stap of draf':c.code==='we2'?'eenvoudige wissels over stap':'vliegende wissels';
 if(['two_barrels','three_barrels','slalom','parallel_slalom'].includes(o.id)) {
  instructions.push((c.code==='we0'||c.code==='we1'&&o.id!=='two_barrels')?'Uitvoering in draf.':`Galop met ${changes}.`);
  instructions.push(['slalom','parallel_slalom'].includes(o.id)?`Paalafstand ${advanced?6:9} m.`:`Afstand vaten ${advanced?3:6} m.`);
  if(o.id==='parallel_slalom')instructions.push(advanced?'Zeven palen; vijf toegestaan in een bak van 20 × 40 m.':'Vijf palen.');
 }
 if(o.id==='bridge')instructions.push(c.code==='we0'?'Benaderen/verlaten in draf, overgang bij de markeringen.':`Benaderen/verlaten in galop; overgang bij de markeringen${c.code==='we1'?', drafpassen toegestaan':', zonder drafpassen'}.`);
 if(o.id==='pen')instructions.push(advanced?'Stap of galop; bij beide richtingen de voorgeschreven pirouette/wissel uitvoeren.':`Stap; tussen beide richtingen in stap blijven${['we2','we2p'].includes(c.code)?', met stappirouette':', halve volte toegestaan'}.`);
 if(o.id==='gate'&&c.code==='we1')instructions.push('Voorwaarts; sluiten is in WE1 niet verplicht.');
 if(o.id==='bell_corridor')instructions.push(c.code==='we0'?'Rechte gang, voorwaarts verlaten.':`${advanced?'Inrijden in stap of galop':'Inrijden in stap'}; achterwaarts verlaten.`);
 if(o.id==='cup_corridor')instructions.push({transfer_forward:'Omzetten tussen de achterste palen; voorwaarts verlaten.',transfer_backward:'Omzetten tussen de achterste palen; achterwaarts verlaten.',straight_backward:'Beker recht achterwaarts meenemen naar de eerste paal aan dezelfde zijde; achterwaarts verlaten.',slalom_backward:'Beker in slalom achterwaarts meenemen naar de eerste paal aan dezelfde zijde; achterwaarts verlaten. Inrijden in stap of galop.'}[r.variant] || 'Kies de correcte niveauvariant.');
 if(o.id==='sideways_pole')instructions.push(c.code==='we1'?'Stap, wijken voor de kuit.':c.code==='we4'?'Stap of galop, appuyementstelling.':'Stap, appuyementstelling.');
 if(['garrocha_pickup','garrocha_return','ring','garrocha_combined'].includes(o.id))instructions.push(c.code==='we1'?'Stap of draf toegestaan; alleen ringsteken met de garrocha.':`Galop. ${c.code==='we4'?'Geen beperking aan andere obstakels met garrocha.':advanced?'Naast ringsteken hoogstens één brug of roundpen met garrocha.':'Alleen ringsteken met de garrocha.'}`);
 if(o.id==='bank')instructions.push(['we2','we2p'].includes(c.code)?'Gang nog te bevestigen: p.88 stap/galop; p.90 stap.':'Benaderen in stap of galop.');
 if(o.id==='cup_transfer')instructions.push(advanced?'Aanrijden in stap of galop.':`Overgang naar stap bij markering${c.code==='we1'?', via draf toegestaan':''}.`);
 if(o.id==='jug_table')instructions.push(c.code==='we0'?'Draf–stap–halt.':c.code==='we1'?'Galop, via draf en/of stap naar halt.':'Galop naar halt, eventueel via stap.');
 if(c.code==='junior')instructions.push('Junioren: omgegooide delen hoeven niet teruggezet; cijfer 0. Gevallen garrocha mag worden teruggegeven; meer dan twee onjuist uitgevoerde hindernissen leidt tot diskwalificatie.');
 if(normalizeComponent(onderdeel)==='Speedtrail')instructions.push('Speedtrail: gang naar keuze binnen veilige, diervriendelijke uitvoering; geen beoordeling van wissels. Straffen/bonus volgens de centrale speedregels.');
 return {instructions,criteria:GUIDANCE[o.id][1],sourcePages:o.sourcePages};
}

// References only: seconds, exceptions and bonus arithmetic remain in speedTrail.js.
export const OBSTACLE_SPEED_EVENTS = Object.freeze({
 two_barrels:['barrel_down'], bridge:['bridge_part_down','bridge_not_taken'],
 parallel_slalom:['slalom_pole_down'],jump:['jump_part_down'],pen:['pen_part_down','pen_left'],
 slalom:['slalom_pole_down'],three_barrels:['barrel_down'],
 gate:['gate_part_down','gate_all_down','gate_unclosed','junior_gate_unclosed'],
 bell_corridor:['bell_part_down','bell_not_rung','corridor_left'],jug_table:['jug_table_down','jug_not_replaced'],
 cup_corridor:['backward_part_down','cup_not_replaced','corridor_left','junior_backward_failed'],
 sideways_pole:['sideways_pole_down','sideways_wrong_leg'],
 garrocha_pickup:['garrocha_pickup_barrel_down','garrocha_not_replaced','junior_garrocha_returned'],
 garrocha_return:['garrocha_return_barrel_down','garrocha_barrel_before_return','garrocha_not_replaced','junior_garrocha_returned'],
 ring:['ring_returned','ring_holder_down','junior_garrocha_returned'],water:['third_refusal'],bank:['third_refusal'],
 cup_transfer:['cup_not_replaced','junior_cup_failed'],
});
