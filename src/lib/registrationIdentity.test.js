import {it,expect} from 'vitest';
import {sameRegistration,activeRegistrations} from './registrationIdentity';
const a={ruiter:'Test Ruiter',paard:'Paard A',email:'shared@example.invalid',klasse:'WE2',rubriek:'Algemeen'};
it('matches combination, class aliases and youth without treating email as identity',()=>{
 expect(sameRegistration(a,{...a,ruiter:' test  ruiter ',klasse:'we2'})).toBe(true);
 expect(sameRegistration(a,{...a,paard:'Paard B'})).toBe(false);
 expect(sameRegistration(a,{...a,ruiter:'Ander familielid'})).toBe(false);
 expect(sameRegistration(a,{...a,rubriek:'Jeugd'})).toBe(false);
 expect(sameRegistration({...a,klasse:'WE2 - Jeugd'},{...a,rubriek:'Jeugd'})).toBe(true);
});
it('reads past the first ten and past the server page limit with explicit active status',async()=>{
 const rows=Array.from({length:501},(_,i)=>({...a,id:String(i)})),filters=[];
 const client={from:()=>{let start,end;const q={select:()=>q,eq:(...v)=>{filters.push(v);return q;},or:v=>{filters.push(v);return q;},order:()=>q,range:(a,b)=>{start=a;end=b;return q;},then:r=>Promise.resolve({data:rows.slice(start,end+1)}).then(r)};return q;}};
 expect(await activeRegistrations(client,'event')).toHaveLength(501);
 expect(filters).toContain('deelnemer_status.is.null,deelnemer_status.eq.actief');
 expect(filters).toContainEqual(['wedstrijd_id','event']);
});
it('fails rather than interpreting a read error as no registrations',async()=>{
 const q={select:()=>q,eq:()=>q,or:()=>q,order:()=>q,range:()=>q,then:r=>Promise.resolve({error:new Error('offline')}).then(r)};
 await expect(activeRegistrations({from:()=>q},'event')).rejects.toThrow('offline');
});
