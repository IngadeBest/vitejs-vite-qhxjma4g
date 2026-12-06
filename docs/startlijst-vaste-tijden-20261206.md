# Vaste Traillopen-tijden en aansluitende trails — 6 december 2026

## Geleverde werking

Traillopen heeft buiten de standaard ingeklapte geavanceerde instellingen een keuze **Automatisch volgens positie / Vaste begintijd**, een tijdveld en berekende eindtijd. Omschrijving en duur blijven direct bewerkbaar. Klassen, onderdelen en positie blijven onder **Toon geavanceerde instellingen**. Wisselen tussen automatische en vaste tijd wist de laatst ingevulde vaste tijd niet.

Een vast blok is een tijdreservering voor de geselecteerde onderdelen, onafhankelijk van zijn positie in de lijst. Een blok van 12:30–12:50 laat een deelnemersstart om 13:00 ongemoeid. Een overlappende rit schuift op tot hij geheel buiten het blok past. De duur wordt niet nog eens bij de tijdlijn opgeteld. Meerdere vaste blokken worden samen verwerkt; overlappende vaste blokken geven een conflictwaarschuwing. Verslepen verandert de vaste tijd niet.

Onder **Geavanceerde timing** staat de algemene keuze voor afzonderlijke of aansluitende trails. Per klasse kan de organisatie de algemene keuze volgen of ervan afwijken. Een algemene wijziging wist de klasse-afwijkingen niet. Klassen/inschrijvingen zonder toepasselijke Speedtrail krijgen geen Speedtrailtijd of extra speedinterval.

Bij Stijltrailinterval 6 en Speedtrailinterval 3 wordt dit:

| Combinatie | Stijltrail | Speedtrail |
|---|---|---|
| 1 | 13:00 | 13:06 |
| 2 | 13:09 | 13:15 |
| 3 | 13:18 | 13:24 |
| 4 | 13:27 | 13:33 |
| 5 | 13:36 | 13:42 |

Dressuur houdt zijn eigen tijdlijn en interval. Een aansluitend trailpaar blijft bij elkaar: als een geselecteerd onderdeel door een planningsblok wordt geraakt, verschuift het paar zo nodig. Zo ontstaat geen onbedoeld gat tussen de twee ritten. Een gemeenschappelijke pauze reserveert één periode, geen dubbele duur. Handmatige Speedtrailstartvelden zijn uitgeschakeld waar automatisch wordt gepland; hun vorige waarden blijven bewaard voor terugschakelen naar afzonderlijke planning. Opgeslagen klasse-specifieke Speedtrailtijden die nu worden genegeerd krijgen een waarschuwing.

Bij overgang naar een aansluitende klasse wordt gewacht op de reeds geplande stijl- en speedactiviteiten. Een conflicterende expliciete klassestart wordt gemeld. Bij afzonderlijke planning blijven beide tijdlijnen zelfstandig. Exact aansluitende intervallen worden niet als overlap gemeld; echte overlap blijft zichtbaar.

## Behoud en opslag

Nieuwe velden:

- Planningsblok: `startMode: automatic | fixed`, `fixedStart: HH:mm` (alleen Traillopen kan vast worden gepland).
- Configuratie: `trailMode: separate | combined`, `classTrailModes: {klasse: separate | combined}`.

Zonder nieuwe instellingen is de oude berekeningsroute ongewijzigd. Bestaande velden, handmatige sorteringen, deelnemers, startnummers, pauzes, parcoursen en andere wedstrijdconfiguratie worden niet gemigreerd of herschreven. De nieuwe velden worden opgeslagen in dezelfde globale/scoped configuraties en planningsblokken. Er is geen aparte exportberekening.

`saveStartlijst()` controleert na de RPC de werkelijk opgeslagen instellingen, blokvelden, blokposities en volgorde. Alleen een succesvolle RPC-retour is onvoldoende: een oude RPC die nieuwe velden weglaat wordt niet als geslaagde opslag gemeld. De wijzigingsdetectie neemt de vaste tijd/modus en algemene/klasseplanning mee.

Lokale backups bevatten naast de bestaande rijbackup ook een afzonderlijke volledige planning met wedstrijd, scope, tijden en modi. **Herstel lokale planning** herstelt alleen naar het scherm; daarna is expliciet Opslaan nodig. Actuele deelnemersgegevens worden behouden. Als deelnemers sinds de backup zijn toegevoegd/verwijderd, wordt herstel geweigerd in plaats van hen ongemerkt terug te zetten of te verwijderen. De oude noodherstelroute voor deelnemers is niet vervangen.

Zaterdag en zondag blijven onafhankelijk zolang ze afzonderlijke wedstrijdrecords of bestaande scopes gebruiken. De functie schrijft uitsluitend naar de aangewezen wedstrijd/scope. De bestaande wedstrijdbeheerpagina leest de actuele configuratie terug en voegt haar eigen velden eraan toe; deze pagina is onderzocht en hoeft niet aangepast te worden.

## Exacte uitrolvolgorde

1. Voer **`migrations/20261206130000_fixed_walks_and_combined_trails.sql`** uit in de Supabase SQL-editor van de juiste omgeving. De eerder uitgevoerde `20261206110000_independent_startlijst_scheduling.sql` is de bestaande basis. De nieuwe migratie vervangt uitsluitend `public.save_startlijst(uuid,jsonb,jsonb,text)` en behoudt autorisatie, transactie, volgorde- en scopereparaties. Zij wijzigt geen opgeslagen wedstrijddata en kan opnieuw worden uitgevoerd.
2. De nieuwe migratie bevat ook de goedgekeurde lege klasseselectie voor Traillopen. Als `20261206120000_allow_all_classes_for_trail_walks.sql` nog niet is uitgevoerd, hoeft dat niet meer afzonderlijk. Als die al is uitgevoerd, blijft dat compatibel. Geen eerder migratiebestand is aangepast.
3. Rol daarna de geteste frontend uit. De oude frontend blijft bruikbaar met de nieuwe RPC. Andersom is de nieuwe frontend zonder migratie niet geschikt: terugleescontrole meldt ontbrekende velden.
4. Open een geïsoleerde testwedstrijd, sla een vast Traillopen-blok en een aansluitende klasse op, herlaad en controleer de print/PDF op een tweede apparaat. Gebruik pas daarna de nieuwe instellingen voor 12/13 december. Tijdens de geautomatiseerde tests zijn geen productiewedstrijdgegevens gewijzigd.

Deze wijziging is voorbereid in de repository. De migratie is in lokaal PostgreSQL/PGlite getest, **niet op productie uitgevoerd**. De frontend is nog niet naar productie gepusht of uitgerold. De laatst opgehaalde `origin/main` was `fa5f62c`; het lopende protocolherstel en eerdere startlijst-UI-werk zijn behouden.

## Bestanden

| Bestand | Wijziging |
|---|---|
| `src/features/startlijst/scheduling.js` | Gedeelde berekening voor vaste reserveringen, aansluitende paren, overgangen, validatie en waarschuwingen; oude route behouden |
| `src/features/startlijst/PlanningBlockEditor.jsx` | Zichtbare tijdmodus, vaste tijd en eindtijd; geavanceerde instellingen blijven ingeklapt |
| `src/features/startlijst/pages/Startlijst.jsx` | Algemene/klassemodi, automatische speedvelden, hydratatie, wijzigingsdetectie, backups/herstel, samenvattingen |
| `src/features/startlijst/pages/Startlijst.css` | Kleine stijlaanvulling voor bloktijdvelden |
| `src/features/startlijst/startlijstPersistence.js` | Terugleescontrole voor nieuwe velden, blokposities en volgorde |
| `src/features/startlijst/planningBackup.js` | Wedstrijd-/scopegebonden backup en behoudend herstel |
| `migrations/20261206130000_fixed_walks_and_combined_trails.sql` | Nieuwe veldvalidatie en opslag in de bestaande RPC, zonder dataconversie |
| `src/features/startlijst/scheduling.test.js` | Reserveringen, paren, gemengde modi, ontbrekende onderdelen, oude planning, conflicten |
| `src/features/startlijst/scheduling.database.test.js` | Echte SQL, tweemaal migreren, globale/scoped opslag, rollback en onafhankelijke wedstrijddagen |
| `src/features/startlijst/PlanningBlockEditor.test.jsx` | Zichtbare vaste tijd/eindtijd, behouden waarden bij moduswissel en inklappen |
| `src/features/startlijst/pages/Startlijst.test.jsx` | Instellen, opslaan/heropenen, zoeken/filteren, overrides, mobiel/gedeelde component en print |
| `src/features/startlijst/pages/Startlijst.exports.test.jsx` | PDF, echte Excel-readback, CSV en canvas-beeldinhoud met nieuwe tijden |
| `src/features/startlijst/startlijstPersistence.test.js` | Detectie van verloren metadata, scopebehoud |
| `src/features/startlijst/planningBackup.test.js` | Configuratie/orderherstel zonder gewijzigde deelnemers te overschrijven |
| `docs/startlijst-vaste-tijden-20261206.md` | Oplevering en uitrolinstructies |

De bestaande administratieve en mobiele weergave, klassefilters, zoekfilters, PDF, Excel, CSV, afbeeldingexport en print krijgen dezelfde vooraf berekende tijden. Eén planningsblok blijft één rij; vermelding van dezelfde periode in twee onderdeelkolommen maakt geen extra reservering. In deze repository is geen afzonderlijke persoonlijke starttijdenberekening of los speedparcours ingevoerd.

## Verificatie

De protocoltests blijven onderdeel van de volledige suite. Excel en PDF worden echt opgebouwd; voor afbeeldingexport worden de canvas-tekenopdrachten gecontroleerd. De browser-/printerdialogen en twee fysieke apparaten vereisen nog de genoemde handmatige acceptatie. Regelboekvragen uit het protocolonderzoek staan in `docs/obstakelcontrole-20261206.md`.

### Definitieve resultaten

- `npm run test:run`: **352 geslaagde tests in 34 bestanden**, inclusief beide database-integratiesuites en alle bestaande regressies.
- Na de laatste wijziging voor unieke backupnamen: `npx vitest run src/features/startlijst/pages/Startlijst.test.jsx`: **11/11 geslaagd**.
- `npm run build`: **geslaagd**, 656 modules, 9,30 seconden. Alleen Vite-meldingen over grote bundels en gelijktijdige statische/dynamische PDF-imports; geen buildfouten.
- `git diff --check`: **geslaagd**.
- De reeds uitgevoerde startlijst- en protocolmigraties zijn ongewijzigd. Geen productiedatabasewrites, frontend-push of deployment uitgevoerd tijdens deze implementatie.
