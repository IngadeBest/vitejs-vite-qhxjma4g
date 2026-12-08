import {it,expect} from 'vitest';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {CLASSES} from '../rules/weh/classes';
import {buildWehProtocolPdf} from '../pdf/wehProtocolPdf';
import {createTestDefinition} from '../rules/weh/testDefinition';
const courses={
 we0:['Acht om twee vaten','Brug','Parallelslalom','Round pen','Slalom','Gang met beker omzetten'],
 we1:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','Rechte gang met bel'],
 we2:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','Rechte gang met bel','Gang met beker omzetten','Sprong'],
 we2p:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','L-gang met bel','Gang met beker omzetten','Sprong'],
 we3:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','L-gang met bel','Slalom achterwaarts','Sprong','Round pen','Tafel met kan'],
 we4:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','L-gang met bel','Slalom achterwaarts','Sprong','Round pen','Tafel met kan','Brug','Slalom'],
 junior:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','L-gang met bel','Slalom achterwaarts','Sprong'],
 yr:['Garrocha ABC','Brug','Slalom','3 tonnen','Poort','L-gang met bel','Slalom achterwaarts','Sprong'],
};
it.each(CLASSES.map(c=>[c.code,c.requiredComponents]))('%s generates every applicable jury protocol with fictitious entries',(klasse,components)=>{
 const dir=process.env.WEH_AUDIT_OUTPUT;
 if(dir)mkdirSync(dir,{recursive:true});
 for(const onderdeel of components){
  const definition=createTestDefinition({klasse,onderdeel,course:courses[klasse]});
  const doc=buildWehProtocolPdf({klasse,onderdeel,scoring_config:definition,stored_maximum:definition.maximum,
   wedstrijd_naam:'Fictieve controle Onstwedde',datum:'12-12-2026',ruiter:`Testcombinatie ${klasse}`,paard:'Testpaard',jury:'Testjury',startnummer:'007'},courses[klasse]);
  const content=doc.output();expect(content).toContain('(Testpaard)');expect(content).toContain('Naam en handtekening jury');
  if(onderdeel!=='Speedtrail')expect(content).toContain(`(${definition.maximum})`);
  if(dir)writeFileSync(join(dir,`${klasse}-${onderdeel}.pdf`),Buffer.from(doc.output('arraybuffer')));
 }
});
