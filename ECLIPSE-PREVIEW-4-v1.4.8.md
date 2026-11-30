# Eclipse Preview 4 — Dashboard & Dynamic Island

Revizie locală a Preview 3. Cardurile CPU/RAM sunt refăcute după schița aprobată: pictograme SVG, valori și etichete aliniate, bare native de progres, stare de consum ridicat în chihlimbar (>=85%), memorie utilizată/totală într-un rând separat. Nu există valori simulate în launcher. În lipsa telemetriei se afișează „—”. Status Launcher folosește etichete separate, iconițe de stare și valori lizibile.

Dynamic Island are segmente compacte cu stare Minecraft, descărcări, notificări, actualizări și bare CPU/RAM la lățimi suficiente. Pe ferestre înguste ascunde textele secundare și barele redundante, păstrând butoanele și panoul Performanță accesibile. Toate datele și acțiunile provin din funcțiile existente; nu s-a modificat motorul jocului.

Rulează `INSTALLARE-SI-PORNIRE.bat` dintr-un folder separat. Datele rămân în `astralnetwork-eclipse-preview`, izolate de versiunea stabilă 1.4.7. Auto Update și publicarea sunt în continuare dezactivate. Nu instala peste versiunea stabilă și nu publica această arhivă.

Verificări: `npm run verify` — 126 teste trecute. Verificarea vizuală Chromium nu a răspuns în mediul disponibil; aspectul și funcționarea pe Windows trebuie confirmate.
