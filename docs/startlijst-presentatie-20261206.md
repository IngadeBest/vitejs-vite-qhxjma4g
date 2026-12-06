# Startlijstpresentatie — 6 december 2026

Afbeelding, PDF en print tonen Startnummer, Klasse, Ruiter, Paard, Dressuur, Stijltrail en Speedtrail in deze volgorde. De beheertabel behoudt daarnaast de technische volgorde-/sleepkolom en acties. CSV en Excel gebruiken dezelfde basisvolgorde met Volgorde als laatste kolom.

Traillopen verschijnt boven de startlijst en de visuele exports als apart informatieblok met de berekende begin- en eindtijden, omschrijving en expliciete klassen (of ‘alle klassen’). Verschillende tijdvensters per onderdeel blijven afzonderlijk benoemd. In de beheertabel blijft het blok bewerkbaar en versleepbaar; in PDF, afbeelding en print staat het uitsluitend bovenaan. Pauzes krijgen daar een afzonderlijke, gelabelde planningsregel over de tabelbreedte. CSV en Excel behouden de gestructureerde planningsregels.

De presentatie gebruikt de bestaande volledige berekening en daarna de bestaande filters. Berekeningen, opslag, RPC's en database zijn niet gewijzigd. Geen migratie nodig.

## Controle

- Gerichte startlijsttests: 71 geslaagd.
- Volledige suite: 355 tests in 35 bestanden geslaagd.
- Productiebuild: geslaagd; bestaande waarschuwing voor grote JavaScriptbundels.
- Exporttests controleren echte PDF- en Excel-inhoud, canvas-tekenopdrachten en print-HTML; ook vaste tijden, gecombineerde trails en gefilterde lijsten.
- Een handmatige visuele controle van een eigen wedstrijd met lange namen in de browser en op de gebruikte printer blijft aanbevolen; de canvascontrole is geautomatiseerd met een nagebootste tekencontext.

Aangepast: Startlijst.jsx, Startlijst.css, nieuwe presentatiehulpfuncties in presentation.js en bijbehorende component-, export- en presentatietests.
