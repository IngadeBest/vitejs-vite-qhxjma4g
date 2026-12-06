# Startlijstuitbreiding — 6 december 2026

Geïmplementeerd in de lokale Working Point-checkout, op basis van commit `b75f643d8948f598f2bca5e8d258f2fdd8b2a38e`. De gebruiker heeft bevestigd dat de Supabase-migratie via de SQL-editor is uitgevoerd en heeft de frontend-uitrol geautoriseerd. De frontend wordt via de bestaande main/Vercel-koppeling uitgerold. Er zijn vanuit deze uitvoering geen productiewedstrijdgegevens gewijzigd.

## Gedrag

- Dressuur, Stijltrail en Speedtrail hebben afzonderlijke starttijden en positieve intervallen in hele minuten. Onderdelen kunnen worden uitgeschakeld voor de wedstrijd en per klasse. De bestaande WEH-klasseregels sluiten Speedtrail uit voor WE0/WE1.
- Afwijkende starttijden per klasse werken voor alle drie de onderdelen. De standaardinstellingen staan uitsluitend in de startlijsteditor.
- Traillopen is een zelfstandig `walk`-blok, met standaardomschrijving Traillopen, één of meerdere klassen, duur, onderdelen en positie. Het blok kan worden versleept, via het positieveld worden verplaatst, aangepast en verwijderd. De geselecteerde onderdelen schuiven door; deelnemernummers blijven intact.
- Pauzes blijven `break`-blokken. Oude pauzes zonder onderdelenkeuze behouden hun werking voor alle toepasselijke onderdelen. Nieuwe pauzes kunnen beperkt worden tot geselecteerde onderdelen.
- Beide bloktypen tonen begin- en eindtijden. Traillopen heeft een subtiele groenblauwe achtergrond en een expliciet tekstlabel, ook in exports zonder kleur.
- Zoek- en klassefilters op de gezamenlijke planning berekenen de tijden niet opnieuw. Bestaande afzonderlijk opgeslagen klasse-/rubriekconfiguraties blijven leesbaar en afzonderlijk opgeslagen. Planningsblokken blijven zichtbaar bij relevante klassefilters.
- De gedeelde tijdsberekening voedt de administratieve tabel, mobiele kaarten, klasse-/gecombineerde weergave, PDF, Excel, CSV, afbeeldingexport en printoverzicht.
- Waarschuwingen signaleren overlappende tijdvakken voor dezelfde ruiter/paardcombinatie en klassen die vóór de vorige planning beginnen. Het interval dient hierbij als geschatte bezettingsduur, omdat afzonderlijke ritduren ontbreken.

In deze repository bestaan geen afzonderlijke openbare startlijstpagina, persoonlijke starttijdenpagina of startlijstweergave per wedstrijdonderdeel. De aanwezige openbare route betreft **uitslagen**, niet startlijsten. Die route en publicatie-instellingen zijn ongewijzigd. De bestaande deelbare startlijstexports zijn wel aangepast.

## Opslag en compatibiliteit

Nieuwe configuratievelden: `dressuurInterval`, `trailInterval`, `speedInterval`, `speedStart`, `enabledComponents`, `classComponents` en `scheduleVersion`. `trail` blijft de interne sleutel voor Stijltrail, zodat bestaande opgeslagen gegevens bruikbaar blijven. `klasseStartTimes` ondersteunt tevens `speed`.

De leeslaag behoudt het oude `interval` als dressuurinterval en `interval + trailOmbouwtijd` als trailinterval. Ook `stijltrailStart` en het oudere `trailOffset` worden ondersteund. Speedtrail krijgt bij bestaande wedstrijden geen verzonnen starttijd. Oude afwijkende klasse-instellingen en pauzes worden niet bij het openen herschreven. De nieuwe versie voorkomt bij nieuw ingestelde planningen dat een terugkerende klasse haar starttijd opnieuw reset.

Blokken worden met type, klassen en onderdelen opgeslagen in de bestaande `pauses`-collectie; `rowOrder` bewaart de volgorde. Dit hergebruikt de bestaande transactionele opslag en scope-afhandeling. De migratie verwijdert geen inschrijvingen, startnummers, pauzes of configuraties. De bestaande reparaties voor adminrechten, permanente inschrijvings-ID's, transactionele rollback en gefilterde volgorde blijven behouden.

Na de RPC leest de frontend de configuratie terug. Wanneer een oudere RPC nieuwe velden stilzwijgend negeert, verschijnt geen onterechte succesmelding. Ook het opslaan van algemene wedstrijdinstellingen bewaart de actuele startlijstconfiguratie in plaats van deze te vervangen door enkele oude velden.

## Gewijzigde bestanden

| Bestand | Wijziging |
| --- | --- |
| `src/features/startlijst/scheduling.js` | Gedeelde berekening, oude instellingen normaliseren, toepasselijke onderdelen, blokken, validatie en overlapwaarschuwingen. |
| `src/features/startlijst/PlanningBlockEditor.jsx` | Herbruikbare onderdelen-, klassen- en positiekeuze voor beide bloktypen. |
| `src/features/startlijst/pages/Startlijst.jsx` | Onafhankelijke instellingen, Traillopen, klassefilters, herladen, waarschuwingen en alle aanwezige exports/weergaven. |
| `src/features/startlijst/pages/Startlijst.css` | Subtiele blokstijl, instellingenvelden en mobiele breedtecorrectie. |
| `src/features/startlijst/startlijstPersistence.js` | Behoud oude scope-intervallen en verificatie door teruglezen na opslaan. |
| `src/features/wedstrijden/pages/WedstrijdenBeheer.jsx` | Actuele planning bewaren bij opslaan van wedstrijdinstellingen. |
| `migrations/20261206110000_independent_startlijst_scheduling.sql` | Vervangt uitsluitend `public.save_startlijst(uuid,jsonb,jsonb,text)`; breidt configuratiewhitelist, blokvalidatie en blokopslag uit. |
| `src/features/startlijst/scheduling.test.js` | Reken-, toepasselijkheids-, filter-, overlap- en compatibiliteitsscenario's. |
| `src/features/startlijst/scheduling.database.test.js` | Echte PostgreSQL-functietests via PGlite, inclusief het bestaande SQL-regressiescript. |
| `src/features/startlijst/pages/Startlijst.test.jsx` | Opslaan/herladen, onafhankelijke intervallen, filters, Traillopen, verslepen, onderdelen wijzigen en print. |
| `src/features/startlijst/pages/Startlijst.exports.test.jsx` | PDF, werkelijk Excelbestand teruglezen, CSV en canvasexport. |
| `src/features/startlijst/startlijstPersistence.test.js` | Oude scope-intervallen en detectie van ontbrekende migratie. |
| `package.json`, `package-lock.json` | PGlite als ontwikkelafhankelijkheid voor database-integratietests. |
| `docs/startlijst-uitbreiding-20261206.md` | Dit uitvoerings- en validatieverslag. |

## Uitgevoerde controles

- `npm run test:run`: **265 tests geslaagd in 29 testbestanden**.
- Startlijstsubset: **42 tests geslaagd in 6 testbestanden**.
- De SQL-migratie is uitgevoerd in een geïsoleerde PGlite/PostgreSQL-database. Tests bevestigen ongewijzigde bestaande configuratie, nieuwe instellingen, meerdere blokken, permanente deelnemers-ID's, volgorde, blokverwijdering zonder deelnemersverwijdering, rollback bij ongeldige invoer en weigering van anonieme/niet-beheerders.
- Het bestaande `scripts/test-startlijst-rls.sql` is ongewijzigd geslaagd tegen de nieuwe opslagfunctie: inclusief afmelden, heractiveren, wachtlijstpromotie, transactionele rollback en toegangsrechten.
- Getest: intervallen 7/6/3; korter en langer trailinterval; wedstrijd zonder Speedtrail; WE0/WE1 zonder Speedtrail; meerdere momenten Traillopen; één/meerdere klassen; doorgaande dressuur; pauzes voor alle/één onderdeel; verslepen/bewerken/verwijderen; deelnemers toevoegen/verwijderen in de berekening; klasse-starttijden; zoeken/filteren/sorteren; opslaan/heropenen; oude configuraties; overlapwaarschuwingen.
- Excel is daadwerkelijk geschreven en teruggelezen. PDF is daadwerkelijk gegenereerd en gecontroleerd op labels en tijden. CSV, canvas en print zijn automatisch gecontroleerd.
- Aanvullende headless Chromium-controle met geïsoleerde testgegevens en onderschepte Supabase-verzoeken: desktop 1440 px, mobiel 390 px, Traillopen toevoegen/verplaatsen/opslaan/herladen, intervallen behouden, geen browserexceptions en geen horizontale mobiele pagina-overloop. Dit is geen live Supabase-productietest.
- `npm run build`: **geslaagd**. Vite geeft nog een waarschuwing voor bundels boven 500 kB; de build faalt niet.
- `git diff --check`: geslaagd.

## Uitrolvolgorde

Voer de nieuwe migratie uit vóór het uitrollen van de frontend, via de bestaande migratierunner met de juiste `DATABASE_URL`:

```sh
npm run migrate -- 20261206110000_independent_startlijst_scheduling.sql
```

Pas daarna de frontend uitrollen. Er is geen bulkconversie van wedstrijdgegevens nodig. De lokale databasecontroles bewijzen het gedrag van de migratie tegen de testfixture; de momenteel geïnstalleerde functies en rechten op de live Supabase-instantie zijn in deze uitvoering niet geïnspecteerd of gewijzigd.
