# Startlijstmeldingen en exports — 6 december 2026

## Gedrag

- Automatische verschuivingen voor Traillopen, pauzes en gecombineerde trailplanning verschijnen als informatie. Ook een opgeslagen Speedtrailstart die bij gecombineerde planning niet wordt gebruikt, is informatief.
- Echte conflicten worden bepaald aan de hand van de uiteindelijke tijdvakken. Een te vroege klasse krijgt één hoofdwaarschuwing met de ingestelde tijd, eerst mogelijke start en betrokken klassen. Onderliggende meldingen voor dezelfde conflicten op hetzelfde onderdeel worden weggelaten; zelfstandige conflicten tussen onderdelen blijven zichtbaar.
- De correctieknop wijzigt uitsluitend de genoemde klassestartvelden na een klik. Opslaan verloopt daarna via de bestaande knop. Het voorstel houdt rekening met pauze-offsets en vaste reserveringen. Voor oude lijsten die dezelfde klassestart meerdere keren hergebruiken wordt geen onveilige automatische correctie aangeboden.
- Individuele overlapmeldingen noemen beide combinaties, startnummers, onderdelen en tijdvakken. Het startinterval blijft de benadering van de benodigde tijd.
- Traillopen heeft in de visuele exports één informatieregel per blok, zonder extra kop. Pauzes hebben één label; betekenisvolle eigen omschrijvingen blijven behouden. De nieuwe kolomvolgorde blijft behouden.
- Wedstrijddatums worden als dd-mm-jjjj weergegeven; generatietijdstippen gebruiken Nederlands en Europe/Amsterdam.
- Alle exports gebruiken de toegewezen startnummers, met dezelfde bestaande opmaakfunctie. Rijtelling of klassegroepering vervangt geen startnummer.

## Bestanden en opslag

Nieuwe diagnostiek: `src/features/startlijst/scheduleDiagnostics.js` en bijbehorende tests.
Integratie: `scheduling.js`, `pages/Startlijst.jsx`, `pages/Startlijst.css`, `presentation.js` en regressietests.

De berekende planning, bestaande gegevens, opslag/RPC en database zijn niet gewijzigd. Geen SQL-migratie nodig. Labels worden alleen voor de weergave opgeschoond; opgeslagen omschrijvingen worden niet overschreven.

## Verificatie

Regressies controleren klassesamenvattingen, afzonderlijke combinaties, automatische correcties, vaste reserveringen, pauze-offsets, oude klassestart-resets, klikken/opslaan/herladen, toegewezen nummers en Nederlandse datums. De exportcontroles inspecteren echte PDF- en Excel-inhoud, print-HTML en canvas-tekenopdrachten. Er is geen handmatige controle op een fysieke printer uitgevoerd.

Resultaat: 370 tests succesvol gecontroleerd (360 in de volledige uitvoering, 10 databasetests daarna afzonderlijk herhaald na een opstart-time-out). Productiebuild geslaagd; de bestaande waarschuwing voor grote JavaScriptbundels blijft aanwezig. `git diff --check` geslaagd.
