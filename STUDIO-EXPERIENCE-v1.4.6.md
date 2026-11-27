# AstralNetwork Launcher v1.4.6 — Studio Experience

Continuă arhiva Premium Experience 1.4.5, păstrând motorul Minecraft, Java, Discord, Download Center și instalatorul cu selectorul de locație corectat.

- Theme Studio: accent în 4 culori sau din temă, 3 fundaluri, opacitate 55–100% pentru suprafețele din interfață, viteza tranzițiilor, resetare. Preferințele sunt validate și persistate în launcher-settings.json. Nu schimbă transparența nativă Windows.
- Smooth Navigation: tranziții scurte la schimbarea paginii, respectă preferințele de reducere a mișcării.
- Update Center: verificare HTTPS a ultimului release stabil din `edivoica309cosmin-rgb/AstralNetwork-Launcher`, verifică existența unui asset cu numele setup-ului, compară versiunile numeric, afișează notele, permite verificare opțională la pornire. Deschide pagina oficială de release. NU descarcă și nu rulează automat executabile. Pentru auto-install trebuie publicat și configurat un canal de distribuție semnat; nu este implementat în această versiune. HTTP 404 nu este tratat drept „actualizat”.
- Performance Dashboard: CPU calculat din diferențele contorilor OS, RAM din total/free, memoria procesului principal, istoric 30 de eșantioane. La prima citire CPU poate fi indisponibil; eșantionare numai când pagina este activă și fereastra vizibilă. Nu pretinde FPS sau utilizare GPU.
- Window Design: butoane integrate în bara de titlu, accent al conturului, indicator de update și reprezentare a stării maximizate. Fereastra rămâne redimensionabilă; fără transparență nativă experimentală.
- Skin Studio 3D: modele Classic/Slim, texturi PNG 64×64, straturi exterioare, rotire manuală, drag, săgeți, rotire automată și reset. Canvas 2D cu proiecție ortografică a cuburilor texturate; nu necesită WebGL sau biblioteci externe. Nu modifică sistemul de skin-uri din joc. Rotirea automată este oprită când animațiile sunt dezactivate.
- Command Center: Ctrl+K, căutare fără diacritice, acces prin mouse și tastatură, navigare către paginile existente și cele două centre.

## Build și verificare
- `INSTALLARE-SI-PORNIRE.bat` pentru testare; `CONSTRUIESTE-EXE.bat` pentru setup.
- `npm run verify` verifică sintaxa și testele automate.
- UI testată în Chromium cu backend simulat la 1360×765, 1000×650, 800×560 și 720×500. Home fără derulare în toate cele patru cazuri. Verificarea release-ului și telemetria au fost simulate în testul UI; logica lor a fost testată separat. Instalarea reală, Minecraft, Discord și verificarea release-ului de pe PC-ul utilizatorului necesită testare în Windows.
- Publicare: build-ul Windows trebuie încărcat manual în GitHub Releases, cu tag stabil (de ex. v1.4.6), executabilul ModernSetup și SHA256SUMS.txt. Arhiva este sursă, nu include executabile compilate.
