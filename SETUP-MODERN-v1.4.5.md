# AstralNetwork 1.4.5 – Modern Animated Setup

Acest pachet modifică instalatorul, nu launcherul Minecraft. Versiunea 1.4.5 și appId-ul original sunt păstrate. Setup-ul nou este o fereastră Electron reală (HTML/CSS/JS), fără capturi de ecran folosite ca interfață.

## Construire pe Windows x64

1. Extrage arhiva într-un folder nou. Folosește Node.js 22 LTS.
2. Rulează `CONSTRUIESTE-EXE.bat` (pregătește dependențele, verifică sursa și construiește ambele pachete).
3. Deschide `dist/AstralNetwork-Launcher-1.4.5-ModernSetup.exe` — acesta este setup-ul animat.
4. `dist/AstralNetwork-Launcher-1.4.5-Setup.exe` rămâne instalatorul NSIS standard de rezervă și motorul inclus în cel nou. Nu îl redenumi în ModernSetup.

Alternativ, după instalarea dependențelor, `npm run dist:modern`. Workflow-ul GitHub Actions existent produce ambele EXE-uri. Nu sunt incluse executabile precompilate în ZIP.

## Funcții

- Patru ecrane interactive cu tranziții, emblemă Astral animată, cub 3D CSS, orbite, indicator de progres și suport pentru reducerea animațiilor.
- Folder de instalare, detectarea instalărilor existente în registrul Windows, posibilitatea de a păstra locația sau de a muta instalarea într-un folder gol dedicat, cu păstrarea tipului de instalare existent. Pentru instalări noi, se folosește instalarea per utilizator. Dacă există mai multe instalări, se folosește setup-ul standard.
- Scurtăturile Desktop/Start sunt create prin NSIS, ca înainte; opțiunea de pornire după instalare este funcțională.
- Motorul NSIS este inclus în setup, verificat prin dimensiune și SHA-256 înainte de execuție. Progresul afișează etape reale, nu procente inventate. Finalizarea verifică executabilul real, arhiva app.asar și locația din registrul Windows.
- Launcherul, appId-ul, datele Minecraft și mecanismul de actualizare existent nu sunt modificate. Interfața de dezinstalare rămâne NSIS. Setup-ul modern va fi mai mare decât cel standard, deoarece include Electron și pachetul NSIS.

## Verificare

Sintaxa JavaScript și testele Node au fost rulate local. Corecția transmite calea explicită /ASTRALDIR către NSIS după alegerea modului de instalare; build-ul preia numele executabilului din win-unpacked. Interfața a fost verificată în Chromium cu un bridge de instalare simulat (navigare, alegerea folderului, eroare, reîncercare, finalizare). Instalarea reală, permisiunile, actualizarea și dezinstalarea pe Windows trebuie testate înainte de publicare. SHA-256 verifică integritatea pachetului inclus, nu înlocuiește semnarea digitală a EXE-ului.
