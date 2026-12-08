import { describe, expect, it, vi } from 'vitest';
import { configForScope, saveStartlijst, sortStartlijst, startlijstScope, formatStartnummer } from './startlijstPersistence';

describe('startlijst persistence', () => {
  it('restores zeroes for numbers returned by the database', async () => {
    expect(formatStartnummer(null)).toBe('');
    expect(formatStartnummer(1)).toBe('001');
    expect(formatStartnummer(20)).toBe('020');
    expect(formatStartnummer(101)).toBe('101');
    const client = { rpc: async () => ({ data: [{ type: 'entry', startnummer: 7 }], error: null }) };
    expect((await saveStartlijst(client, 'w', [{}], {}, ''))[0].startnummer).toBe('007');
  });
  it('restores explicit cross-class order after a fresh load', () => {
    const rows = [{ id: 'a', klasse: 'WE0', volgorde: 1 }, { id: 'b', klasse: 'WE4', volgorde: 0 }];
    expect(sortStartlijst(rows).map(r => r.id)).toEqual(['b', 'a']);
    expect(sortStartlijst(rows, { rowOrder: [{ id: 'a' }, { id: 'b' }] }).map(r => r.id)).toEqual(['a', 'b']);
  });
  it('places unranked newcomers after saved participants', () => {
    expect(sortStartlijst([{ id: 'new', volgorde: null }, { id: 'old', volgorde: 0 }]).map(r => r.id))
      .toEqual(['old', 'new']);
  });
  it('keeps filtered pause configurations separate', () => {
    const scope = startlijstScope('WE1', 'Algemeen');
    const config = { totaalMaximum: 50, pauses: [{ id: 'all' }], startlijstScopes: { [scope]: { pauses: [{ id: 'one' }] } } };
    expect(configForScope(config, scope)).toMatchObject({ totaalMaximum: 50, pauses: [{ id: 'one' }] });
    expect(config.pauses).toEqual([{ id: 'all' }]);
  });
  it('uses returned permanent IDs on the next save instead of reinserting', async () => {
    const saved = [{ id: 'uuid', dbId: 'uuid', fromDB: true, type: 'entry' }];
    const client = { rpc: vi.fn().mockResolvedValue({ data: saved, error: null }) };
    const result = await saveStartlijst(client, 'wedstrijd', [{ id: 'temp', type: 'entry' }], {}, '["",""]');
    await saveStartlijst(client, 'wedstrijd', result, {}, '["",""]');
    expect(client.rpc.mock.calls[1][1].p_rows[0].dbId).toBe('uuid');
  });
  it('never claims success on a permission error or missing acknowledgement', async () => {
    const error = { message: 'permission denied', code: '42501' };
    await expect(saveStartlijst({ rpc: async () => ({ error }) }, 'w', [], {}, '')).rejects.toBe(error);
    await expect(saveStartlijst({ rpc: async () => ({ data: null }) }, 'w', [], {}, '')).rejects.toThrow('bevestigd');
  });
});

it('retains a legacy scoped interval after upgrading the global timeline', () => {
  const config = { interval: 7, dressuurInterval: 7, trailInterval: 6, trailOmbouwtijd: 0,
    startlijstScopes: { scope: { interval: 9, trailOmbouwtijd: 2 } } };
  expect(configForScope(config, 'scope')).toMatchObject({ dressuurInterval: 9, trailInterval: 11 });
});

it('does not report success when an old RPC silently discards new interval fields', async () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { startlijst_config: { interval: 7 } } }) };
  const client = { rpc: async () => ({ data: [] }), from: () => query };
  await expect(saveStartlijst(client, 'w', [], { dressuurInterval: 7, trailInterval: 6, speedInterval: 3 }, '["",""]')).rejects.toThrow('startlijstmigratie');
});

it('verifies fixed block settings from the requested rows even if an old RPC drops them from its reply',async()=>{
 const requested={id:'w',type:'walk',label:'Traillopen',duration:20,startMode:'fixed',fixedStart:'12:30',components:['trail'],classes:[]};
 const {startMode,fixedStart,...stripped}=requested;
 const config={dressuurInterval:7,trailMode:'combined',classTrailModes:{WE3:'separate'}};
 const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:{startlijst_config:{...config,pauses:[stripped]}}})};
 const client={rpc:async()=>({data:[stripped]}),from:()=>query};
 await expect(saveStartlijst(client,'w',[requested],config,'["",""]')).rejects.toThrow('startlijstmigratie');
});
it('uses scope-specific modes without changing the general mode or another day',()=>{
 const saturday={trailMode:'combined',classTrailModes:{WE3:'separate'},startlijstScopes:{WE2:{trailMode:'separate',classTrailModes:{WE2:'combined'}}}};
 const sunday={trailMode:'separate'};
 expect(configForScope(saturday,'WE2')).toMatchObject({trailMode:'separate',classTrailModes:{WE2:'combined'}});
 expect(configForScope(saturday,'')).toMatchObject({trailMode:'combined',classTrailModes:{WE3:'separate'}});
 expect(configForScope(sunday,'')).toEqual(sunday);
});

it('detects an RPC that stores general timing but silently drops class intervals',async()=>{
 const general={dressuurInterval:7,trailInterval:6,speedInterval:3};
 const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:{startlijst_config:{...general,rowOrder:[],pauses:[]}}})};
 const client={rpc:async()=>({data:[]}),from:()=>query};
 await expect(saveStartlijst(client,'w',[],{...general,classIntervals:{WE4:{trail:10,speed:5}}},'["",""]')).rejects.toThrow('startlijstmigratie');
});
