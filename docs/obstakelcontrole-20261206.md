# Obstakelcatalogus en protocolgenerator — controle 6 december 2026

## Bron en afbakening

De officiële [regelboekpagina van WEH](https://weholland.nl/regelboek/) verwijst bij deze controle naar [WEH regelboek 2026 versie 10](https://weholland.nl/wp-content/uploads/2026/05/WEH-regelboek-2026-versie-10.pdf). Gecontroleerd zijn hoofdstuk 4–5 (p.25–28), de stijl-/speedformulieren (p.66–68), de hindernisbeschrijvingen en beoordelingscriteria (p.69–89), het overzicht (p.90–91) en de tijdstraffen (p.98–99). Paginanummers zijn de gedrukte nummers. De bijlagen bevatten nog voetregels met jaartal 2025; dat is geen reden om ze als een andere download te behandelen.

SHA-256 van het onderzochte PDF-bestand: `21bdb951237fa4559fceaa5410bc61abdc6604cdf724bdc73aca8de9f1f78deb`.

Deze controle betreft nationale WEH-wedstrijden. Zij vervangt geen aparte internationale WAWE-reglementcontrole. Beoordeling van een gereden oefening, terreinafmetingen, veiligheid en de daadwerkelijke rijlijn blijft bij de jury. Een lijst met namen bevat geen terreinmeting of gemeten rijgedrag.

## Oorzaak en herstel

`resolveObstacle()` gebruikte het voorkomen van het woord `slalom` om te beslissen of een bekergangnaam al een expliciete variant was. Juist de algemene catalogusnaam bevatte dat woord. Daardoor bleef voor bijvoorbeeld WE2 de eerste variant (omzetten en voorwaarts verlaten) staan. De editor bood deze naam aan; pas de PDF-validatie ontdekte de fout.

De nieuwe verwerking onderscheidt algemene historische namen, expliciete variantnamen en stabiele familie-/variant-ID's. Catalogus, validatie, informatie over uitvoering, jury-PDF en beide parcoursmakers gebruiken deze verwerking. De catalogus toont per klasse de juiste bekergangnaam. Er is geen versoepeling van de PDF-validatie.

## Toelatingsmatrix Stijltrail

`Ja` betekent toegestaan, onder de bijbehorende niveauvoorschriften. Richtingen zijn afzonderlijke keuzen waar de bron die als parcoursvariant toestaat. Gangkeuze door de ruiter is een uitvoeringsinstructie, geen extra beoordeling.

| Familie (bronpagina) | WE0 | WE1 | WE2 | WE2+ | WE3 | WE4 | Junioren | Young Riders |
|---|---|---|---|---|---|---|---|---|
| Acht om twee vaten (70) | Draf | Galop, eenvoudige wissel via stap/draf | Galop, eenvoudige wissel via stap | Vliegende wissel | Vliegende wissel | Voorwaarts of voor-/achterwaarts | Vliegende wissel | Vliegende wissel |
| Brug (71) | Ja, stap | Ja, stap | Ja, stap | Ja, stap | Ja, stap | Ja, stap | Ja, stap | Ja, stap |
| Parallelslalom (72) | Draf | Draf | Galop, eenvoudige wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels |
| Sprong (73) | Nee | Ja | Ja | Ja | Ja | Ja | Ja | Ja |
| Roundpen (74–75) | Stap | Stap | Stap | Stap | Stap/galop | Stap/galop | Stap/galop | Stap/galop |
| Slalom (76) | Draf | Draf | Galop, eenvoudige wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels |
| Drie tonnen (77) | Draf | Draf | Galop, eenvoudige wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels | Vliegende wissels |
| Poort (78/90) | Nee | Voorwaarts | Voor-/achterwaarts | Voor-/achterwaarts | Voor-/achterwaarts | Voor-/achterwaarts | Voor-/achterwaarts | Voor-/achterwaarts |
| Gang met bel (79) | Recht, vooruit eruit | Recht, achteruit eruit | Recht/L | Recht/L | Recht/L | Recht/L | Recht/L | Recht/L |
| Tafel met kan (80–81) | Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja |
| Bekergang (81–82) | Omzetten, vooruit eruit | Omzetten, achteruit eruit | Recht achterwaarts meenemen | Recht achterwaarts meenemen | Slalom achterwaarts | Slalom achterwaarts | Slalom achterwaarts | Slalom achterwaarts |
| Zijwaartse balk (82) | Nee | Stap, wijken | Stap, appuyement | Stap, appuyement | Stap, appuyement | Stap/galop, appuyement | Stap, appuyement | Stap, appuyement |
| Garrocha uitnemen (84) | Nee | Stap/draf toegestaan | Galop | Galop | Galop | Galop | Galop | Galop |
| Garrocha terugzetten (85) | Nee | Stap/draf toegestaan | Galop | Galop | Galop | Galop | Galop | Galop |
| Ringsteken (86) | Nee | Stap/draf toegestaan | Galop | Galop | Galop | Galop | Galop | Galop |
| Waterpassage (87/90) | Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja |
| Afsprong (88/90) | Nee | Nee | Ja, gang onzeker | Ja, gang onzeker | Stap/galop | Stap/galop | Stap/galop | Stap/galop |
| Beker/kledingstuk omhangen (89) | Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja |

Niveauverschillen en criteria worden bij geselecteerde hindernissen aangeboden onder **Uitvoering en beoordeling**, met bronpagina. Samengevat gaat het om correcte rijlijn en wissels, takt/impuls, stelling/buiging, zekerheid/vertrouwen, hulpen, overgangen, halthouden en correct hanteren van materiaal. De specifieke instructies per familie staan centraal in `obstacleGuidance()`. Dit zijn toelichtingen voor de organisator, geen automatische jurycijfers.

### Bekergang: concrete namen

| Klasse | Catalogus- en protocolnaam | Bekerhandeling |
|---|---|---|
| WE0 | Gang met beker omzetten – voorwaarts | Tussen achterste palen omzetten, voorwaarts verlaten |
| WE1 | Gang met beker omzetten – achterwaarts | Tussen achterste palen omzetten, achterwaarts verlaten |
| WE2 | Rechte gang met beker – achterwaarts | Beker recht achterwaarts naar eerste paal aan dezelfde zijde |
| WE2+ | Rechte gang met beker – achterwaarts | Beker recht achterwaarts naar eerste paal aan dezelfde zijde |
| WE3 | Slalom achterwaarts | Beker slalommend achterwaarts naar eerste paal aan dezelfde zijde |
| WE4 | Slalom achterwaarts | Idem |
| Junioren | Slalom achterwaarts | Idem; bijzondere juniorenbeoordeling bij omgereden eindpalen |
| Young Riders | Slalom achterwaarts | Idem |

Voor de achterwaartse uitvoeringen moet volledig volgens de aangegeven uitgang worden uitgereden. Bij de hogere klassen is inrijden in galop toegestaan. Omhangen tussen twee losse palen is familie 18 en blijft iets anders dan deze familie 11. Gewone slalom, parallelslalom, bekerslalom en beide belgangen hebben afzonderlijke identiteiten/varianten.

### Richtingen, opbouw en combinaties

- Brug: één passage per richting mogelijk. Twee passages tellen als twee beoordelingen (p.25/71). De tweede richting is afzonderlijk selecteerbaar; de tekening moet de werkelijke richting tonen.
- Roundpen: links, rechts of beide richtingen. Bij beide richtingen uitrijden vóór de draai; voorschriften voor stap/pirouette/wissel verschillen per klasse (p.74/90).
- Acht: achterwaartse uitvoering uitsluitend WE4 Stijltrail; nooit Speedtrail (p.70).
- Poort: vooruit vanaf WE1, achteruit vanaf WE2; links/rechts openen volgt uit de terreinopstelling. Speed mag een touwpoort gebruiken (p.78).
- Sprong: kruisje of stijlsprong, maximaal 50 cm, geen oxer of waterbak (p.73). Beide zijn apart selecteerbaar; een oude algemene naam `Sprong` blijft geldig zonder stilzwijgend de constructie vast te leggen.
- Zijwaarts: één balk, twee parallelle balken of twee in een hoek van 90 graden (p.82), afzonderlijk selecteerbaar. Hoofdrichting volgt uit het parcoursplan.
- Garrocha uitnemen–ringsteken–terugzetten mag één ABC-beoordeling zijn (p.86). Losse onderdelen blijven beschikbaar. De combinatie wordt nooit automatisch opgesplitst en telt eenmaal voor de maximumscore.
- Met garrocha in de hand: WE1/WE2/WE2+ uitsluitend ringsteken; WE3/Junioren/YR daarnaast hoogstens één brug of roundpen; WE4 geen beperking aan andere obstakels (p.84–85). De validator controleert de volgorde en deze beperking; een nog ontbrekend uitneem-/terugzetonderdeel is tijdens samenstellen een waarschuwing, bij export een fout.
- Afstanden, toegestane aantallen palen en gang/wisselvoorschriften zijn klasseafhankelijk en staan in de centrale toelichting. Bij een parallelslalom voor hogere klassen mogen in een 20 × 40 m-bak vijf in plaats van zeven palen worden gebruikt (p.72).

### Speedtrail en scores

WE0/WE1 hebben geen Speedtrail. Voor de overige zes klassen filtert de centrale catalogus op Speedtrail. De achterwaartse acht valt dan af. Gangen zijn in Speedtrail vrij binnen veilige, diervriendelijke uitvoering; de beoordeling van wissels vervalt (p.28/70/72/75/76/77). Tijdcorrecties worden nog steeds uitsluitend in `speedTrail.js` gedefinieerd en berekend; `obstacleSpeedRules()` koppelt de familie-ID's aan deze bestaande regels, ook voor de ABC-combinatie.

De bestaande speedprotocolpagina is een formulier met correcties, geen afzonderlijk opgeslagen speedparcours. De tekeneditor en het losse parcours-PDF zijn stijlparcoursmakers. Er is geen nieuwe opslagstructuur voor een speedparcours geïntroduceerd.

De vaste tijdstraffen zijn vergeleken met p.68/70–91/98–99: vaten +5; brug/sprong/pen +5 per deel; slalom-/bekergangdeel +3; poortdeel +10 of hele poort +30; belgangdeel +5; zijwaartse balk +7 en verkeerd been +5; garrochaton +5; correct meegenomen ring −5. Junioren- en Masters-uitzonderingen blijven behouden. De expliciet afgesproken afwijking voor ringhouder/stier staat hieronder. Een jury moet de bijzondere herstel-/diskwalificatiebepalingen en de werkelijke gebeurtenis blijven beoordelen; de catalogus leidt die niet af uit een naam of parcourspositie.

Maximumscore blijft `(aantal beoordelingen + algemene cijfers) × 10`. WE0/WE1 hebben vier algemene cijfers; de andere klassen vijf. De eerdere organisatieafspraak voor Junioren/YR blijft gehandhaafd. De grenzen 6–8, 6–10, 8–12, 8–12, 10–14 en 12–16 blijven respectievelijk voor WE0 t/m WE4 gelden. Een dubbele passage telt als twee lijstposities; een ABC-combinatie als één. Start/finish krijgen geen extra cijfer.

## Gevonden afwijkingen

1. Algemene bekergangnaam verhinderde correcte variantkeuze en veroorzaakte de late PDF-fout.
2. Slalom achterwaarts ontbrak als aparte keuze bij WE3, WE4, Junioren en YR in de actieve protocolcatalogus.
3. Algemene belgangnaam vermengde recht en L; er waren dubbele algemene/specifieke roundpenkeuzen.
4. Constructievarianten sprong en zijwaartse balk en de tweede brugrichting waren niet afzonderlijk herkenbaar.
5. De losse tekeneditor gebruikte een tweede, verouderde catalogus, met verkeerde bekergangkeuzen voor WE1 en hogere klassen, en slechts WE0/WE1/WE2+ als tab. WE2 en WE2+ waren samengevoegd.
6. De tekeneditor herkende vormen op delen van Nederlandse namen: bekerslalom werd gewone slalom; `3 Tonnen` en de achterwaartse acht konden de verkeerde vorm krijgen. Vormkeuze gebruikt nu familie-/variant-ID's. Symbolen blijven schematisch.
7. Geen regelcontrole tijdens samenstellen/opslagen/doorgaan. Deze is toegevoegd zonder onvoltooide concepten onnodig te blokkeren.
8. Jury-PDF's en losse parcours-PDF's konden historische algemene namen afdrukken. Zij gebruiken nu dezelfde klassegebonden labels.
9. Losse parcours-PDF weigerde ook onbevestigde regels, terwijl jury-PDF alleen harde fouten weigerde. Beide blokkeren nu harde fouten en tonen onbevestigde regels in de editor.
10. Slepen zocht de eerste overeenkomende naam. Bij herhaalde hindernissen kon daardoor de verkeerde lijstpositie worden verplaatst. Slepen werkt nu op de betreffende positie en voorkomt dubbel afhandelen van een drop.

## Open bronvragen en expliciete besluiten

| Vraag | Bronnen | Gedrag na deze wijziging |
|---|---|---|
| Tafel met kan in Speedtrail | P.80/90 verbieden; p.80/98 vermelden straf/niet aanbevolen | Op 6 december door gebruiker bevestigd: toelating voorlopig ongewijzigd, +5 bij omgooien behouden, zichtbare bronwaarschuwing |
| Ringhouder/stier: +5 of +10 | Formulier p.68 versus p.86/90/99 | Op 6 december bevestigd: bestaande werkafspraak +5 behouden; WEH-bevestiging blijft open |
| Afsprong WE2/WE2+: stap of ook galop | P.88 versus p.90 | Op 6 december bevestigd: beschikbaar houden met bronwaarschuwing; geen gang zelfstandig verplicht stellen |
| Hindernisaantal Junioren/YR | P.25 noemt alleen WE0–WE4 | Bestaande waarschuwing RR03 behouden; geen eigen minimum/maximum verzonnen |

Daarnaast bestaan tekstuele verschillen bij het kort loslaten van de poort (p.78) en bij stilstand vóór de afsprong (specifiek 20 seconden p.88/99 tegenover algemene stilstandsregels p.26). Er is geen nieuwe automatische straf- of scorebeslissing voor deze interpretatievragen geïntroduceerd. Laat WEH/de jury de toepassing bevestigen. De bestaande organisatieafspraak over de vijf algemene stijlpunten voor Junioren/YR blijft een organisatieafspraak, geen nieuwe officiële bronclaim.

## Opslag en behoud

- `protocol_config`, lokale sleutels/back-ups en `proeven_items` blijven stringlijsten. Geen bulkconversie en geen wijziging van wedstrijd-, klasse-, deelnemers- of startlijstgegevens.
- Regels gebruiken stabiele `obstacleId` en `variant`; de resolver ondersteunt ook objecten met deze ID's. Het netwerkformaat blijft bewust compatibel met de bestaande RPC, die stringlijsten controleert.
- Algemene historische bekergangnamen worden bij het lezen geïnterpreteerd volgens de klasse. De originele opgeslagen strings blijven staan, ook bij opnieuw opslaan zolang de gebruiker de keuze niet verandert.
- Bekende historische aliases blijven ondersteund. Een expliciete ongeldige variant wordt niet aangepast. De dubbelzinnige oude naam `Gang met beker omzetten+achterwaarts` wordt niet geraden: de gebruiker kiest de bedoelde correcte uitvoering. Alleen die positie hoeft te worden bevestigd; aantal, volgorde en overige hindernissen blijven staan.
- `save_protocol_items(uuid,text,jsonb,jsonb)` en de bestaande migratie `supabase/migrations/20260924080558_central_protocol_items.sql` zijn onderzocht en ongewijzigd. De authenticatie, stringvalidatie, transactievergrendeling en vergelijking met de eerder geladen versie blijven gelden.
- Ongeldige keuzes worden vóór opslaan geweigerd; concepten met ontbrekende hindernissen mogen worden opgeslagen. Ook lokaal herstel gebruikt dezelfde validatie en laat een afgekeurde lokale back-up intact.
- Geen databasemigratie nodig voor deze protocolreparatie. De eerder voorbereide startlijst-UI-migratie `20261206120000_allow_all_classes_for_trail_walks.sql` staat los hiervan en is niet automatisch uitgevoerd.

## Bestanden

| Bestand | Wijziging |
|---|---|
| `src/rules/weh/obstacles.js` | Centrale varianten, labels/aliases, catalogus, gestructureerde validatie, uitvoering/criteria, verwijzingen naar speedregels |
| `src/rules/weh/speedTrail.js` | Koppeling van familie-ID's aan bestaande tijdcorrecties; geen veranderde seconden |
| `src/features/protocollen/pages/ProtocolGenerator.jsx` | Vroege validatie, correctiemogelijkheid, uitvoeringsinformatie, exports, slepen per positie |
| `src/features/protocollen/protocolPersistence.js` | Conceptvalidatie vóór bestaande RPC; oorspronkelijke opslagvorm behouden |
| `src/pdf/wehProtocolPdf.js` | Afdruk van centraal geïnterpreteerde, niveaugebonden namen |
| `src/features/trailgenerator/pages/TrailGenerator.jsx` | Alle acht klassen, centrale catalogus/validatie, vormen op identiteit |
| `src/data/obstakels.json` | Gegenereerde compatibiliteitscatalogus; geen onafhankelijke regels meer |
| `scripts/generate-obstacle-catalog.mjs` | Reproduceerbaar genereren van het JSON-bestand uit de centrale catalogus |
| `src/rules/weh/obstacles.test.js` | Klassematrix, alle aangeboden varianten, legacy/ongeldig, combinatie, echte PDF's en maxima |
| `src/features/protocollen/pages/ProtocolGenerator.test.jsx` | Editor, alle acht klassen, PDF-acties, herstellen, slepen, klasse/onderdeelwissels |
| `src/features/protocollen/protocolPersistence.database.test.js` | Echte bestaande PostgreSQL-functie in PGlite; heropenen, concurrerende writes, autorisatie, databehoud |
| `src/features/trailgenerator/pages/TrailGenerator.test.jsx` | Centrale catalogus, afzonderlijke klasseplannen, selecteren/verwijderen en vormidentiteit |
| `docs/obstakelcontrole-20261206.md` | Broncontrole, matrix, besluiten, beperkingen en oplevering |

`src/pdf/buildPdf.js`, de bestaande scoreberekening, klassegrenzen en dressuurregels zijn onderzocht en blijven ongewijzigd. `defaultTemplates.json` heeft geen actieve import in de applicatie en is niet herschreven; historische proeven worden bij laden door dezelfde resolver gecontroleerd. De reeds aanwezige startlijst-UI-wijzigingen zijn behouden en maken geen deel uit van deze reparatie.

## Verificatie en handmatige acceptatie

De tests genereren echte PDF-documenten; alleen browserdownloads/vensters en het Supabase-transport van de componenttests worden vervangen. De SQL-integratietests voeren de bestaande functie echt uit in lokaal PostgreSQL/PGlite, niet in de productiedatabase. Heropenen zonder lokale opslag test het gedrag van een tweede apparaat; er is niet op twee fysieke apparaten ingelogd.

Voor ingebruikname: open een bestaande wedstrijd op twee apparaten, controleer de PDF-viewer/printdialoog en de schematische tekening, en bevestig eventuele gemarkeerde dubbelzinnige oude keuzes. Laat de jury de open bronvragen, terreinmaten en rijrichtingen aftekenen. Deze stap vervangt geen ontbrekende automatische reparatie: de foutketen zelf is getest en hersteld.

### Definitieve resultaten

- `npm run test:run`: **352 geslaagde tests in 34 bestanden**, inclusief beide database-integratiesuites en alle bestaande regressies.
- Na de laatste wijziging voor unieke backupnamen: `npx vitest run src/features/startlijst/pages/Startlijst.test.jsx`: **11/11 geslaagd**.
- `npm run build`: **geslaagd**, 656 modules, 9,30 seconden. Alleen Vite-meldingen over grote bundels en gelijktijdige statische/dynamische PDF-imports; geen buildfouten.
- `git diff --check`: **geslaagd**.
- De reeds uitgevoerde startlijst- en protocolmigraties zijn ongewijzigd. Geen productiedatabasewrites, frontend-push of deployment uitgevoerd tijdens deze implementatie.
