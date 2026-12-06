import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import PlanningBlockEditor from './PlanningBlockEditor';

let root, container;
afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
});

it.each(['break', 'walk'])('keeps %s settings and callbacks unchanged when expanding and collapsing', async type => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div'); document.body.append(container);
  root = createRoot(container);
  const row = { id: 'block', type, duration: 15, label: 'Verkennen', components: ['trail'], classes: ['WE2'] };
  const before = JSON.stringify(row);
  const onChange = vi.fn(), onMove = vi.fn();
  await act(async () => root.render(<PlanningBlockEditor row={row} classes={['WE0', 'WE2']} position={2} total={5} onChange={onChange} onMove={onMove} />));
  const button = container.querySelector('button');
  const panel = container.querySelector('[hidden]');
  expect(button.textContent).toBe('Toon geavanceerde instellingen');
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(panel.hidden).toBe(true);
  expect(container.querySelector('.sl-block-summary').textContent).toBe('Onderdelen: Stijltrail · Klassen: WE2');
  const values = () => [...container.querySelectorAll('input')].map(input => [input.checked, input.value]);
  const originalValues = values();
  await act(async () => button.click());
  expect(panel.hidden).toBe(false);
  expect(button.textContent).toBe('Verberg geavanceerde instellingen');
  await act(async () => button.click());
  expect(panel.hidden).toBe(true);
  await act(async () => button.click());
  expect(values()).toEqual(originalValues);
  expect(JSON.stringify(row)).toBe(before);
  expect(onChange).not.toHaveBeenCalled();
  expect(onMove).not.toHaveBeenCalled();
});

it('shows no exception summary for all components and no specific classes', async () => {
  container = document.createElement('div'); document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<PlanningBlockEditor row={{ type: 'walk', components: ['dressuur', 'trail', 'speed'], classes: [] }} classes={['WE0']} position={0} total={1} onChange={vi.fn()} onMove={vi.fn()} />));
  expect(container.querySelector('.sl-block-summary')).toBeNull();
  expect(container.querySelector('[hidden]')).not.toBeNull();
});

it('shows fixed-time controls and the calculated end outside advanced settings without clearing the stored choice',async()=>{
 container=document.createElement('div');document.body.append(container);root=createRoot(container);
 let row={id:'w',type:'walk',duration:20,startMode:'fixed',fixedStart:'12:30',components:['trail','speed'],classes:[]};
 const render=()=>root.render(<PlanningBlockEditor row={row} classes={['WE2']} position={0} total={2} onChange={patch=>{row={...row,...patch};render();}} onMove={vi.fn()}/>);
 await act(async()=>render());
 expect(container.querySelector('[aria-label="Traillopen vaste begintijd"]').closest('[hidden]')).toBeNull();
 expect(container.querySelector('[aria-label="Traillopen eindtijd"]').textContent).toContain('12:50');
 const select=container.querySelector('select');
 await act(async()=>{select.value='automatic';select.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(row.fixedStart).toBe('12:30');expect(container.querySelector('[aria-label="Traillopen vaste begintijd"]')).toBeNull();
 await act(async()=>{select.value='fixed';select.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(container.querySelector('[aria-label="Traillopen vaste begintijd"]').value).toBe('12:30');
 expect(container.querySelector('[hidden]')).toBeTruthy();
});
