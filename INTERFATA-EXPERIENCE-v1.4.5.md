# AstralNetwork Launcher 1.4.5 — Premium Experience

Această arhivă pornește de la MODERN-SETUP-FIX (selector de folder de instalare corectat). Nu schimbă versiunea de release, ID-ul aplicației, profilurile, autentificarea sau instalatorul reparat.

- Fundal ambiental CSS cu particule și nebuloasă pe pagina Acasă; control în Aspect → Mișcare & efecte. Preferințele salvate sunt respectate. Reducerea animațiilor din sistem sau din launcher dezactivează efectele.
- Splash la pornire cu emblema Astral, orbite și tranziție. Bara splash este decorativă, nu un procent de încărcare Minecraft.
- Notificări individuale suprapuse, cu închidere manuală și expirare automată.
- Buton Joacă cu stări reale: profil lipsă, disponibil, ocupat, pornire, în joc.
- Download Center accesibil din bara de titlu. Urmărește operațiile inițiate din launcher. Pentru Java și moduri/texturi din catalog, contorul folosește octeții efectiv primiți; viteza și ETA se calculează din transferul fișierului curent. Dacă dimensiunea nu este disponibilă, nu afișează procente/ETA inventate. Pentru instalarea Minecraft prin biblioteca XMCL, sunt afișate etapele reale, nu un procent global simulat. Istoricul este local sesiunii; nu se promite pauză/reluare a transferurilor.

## Compilare
Extrage într-un folder nou, închide launcherul și rulează INSTALLARE-SI-PORNIRE.bat pentru test sau CONSTRUIESTE-EXE.bat pentru instalator. Versiunea rămâne 1.4.5; nu publica peste release-ul curent fără o versiune nouă.

## Verificări
npm run verify: 109 teste automate, inclusiv transfer-meter; previzualizare HTML/CSS/JS în Chromium, fără a executa backendul Electron/Windows. Testul final de instalare, lansare Minecraft și transferuri reale se face pe Windows.
