import { resultClassKey } from '../rules/weh/classes.js';
const clean = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('nl');
// A shared email is not a combination identity (families and multiple horses).
export function sameRegistration(a, b) {
  return clean(a.ruiter) !== '' && clean(a.paard) !== '' && clean(a.ruiter) === clean(b.ruiter) &&
    clean(a.paard) === clean(b.paard) && resultClassKey(a.klasse, a.rubriek) === resultClassKey(b.klasse, b.rubriek);
}
export async function activeRegistrations(client, wedstrijdId) {
  const rows = [], size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await client.from('inschrijvingen').select('id,ruiter,paard,klasse,rubriek')
      .eq('wedstrijd_id', wedstrijdId).or('deelnemer_status.is.null,deelnemer_status.eq.actief')
      .order('id', { ascending: true }).range(from, from + size - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Inschrijvingen konden niet worden gecontroleerd.');
    rows.push(...data);
    if (data.length < size) return rows;
  }
}
