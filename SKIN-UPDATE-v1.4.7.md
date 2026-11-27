# AstralNetwork 1.4.7 – Skin Update

Bază: 1.4.6 AUTOUPDATE. Canal GitHub Releases, aplicația, instalatorul și celelalte pagini sunt păstrate. Nu este inclus HUD-ul F8.

## Testare
- Microsoft: conectează contul cu Minecraft Java, importă PNG 64×64 și apasă Aplică pe cont Microsoft. Sesiunea este reînnoită înainte de încărcarea oficială. Repornește jocul pentru a verifica skin-ul prin F5.
- Offline: instalează un profil Fabric/Forge/NeoForge, selectează skin-ul, alege profilul în Skin Studio și apasă Aplică în joc (local). Launcherul descarcă CustomSkinLoader din Modrinth dacă nu există un JAR cu acest nume, folosind filtrul de versiune/loader al catalogului. Dacă nu există versiune compatibilă, apare eroare. Skin-ul și configurația sunt scrise în instanța aleasă, pentru numele jucătorului. Nu se încarcă imagini pe servicii externe. Repornește profilul și verifică prin F5.
- Limitări: local nu înseamnă vizibil pentru alți jucători. Pentru aceasta e necesar un cont oficial sau un server/serviciu de skin-uri compatibil. Vanilla și OptiFine standalone nu sunt modificate de integrarea locală. Versiunile reale ale modului și jocul nu au fost testate pe Windows în acest mediu. Un JAR existent este detectat după nume, nu după compatibilitatea binară.
- Ștergerea unui skin din biblioteca launcherului nu șterge copia deja aplicată pe profil sau skin-ul oficial. Pentru a schimba skin-ul, aplică altul. Configurația locală existentă este păstrată, cu două surse Astral prioritare pentru modelele classic (auto) și slim.

## Publicare
Testează local înainte să creezi tagul v1.4.7. GitHub Actions publică instalatorul NSIS, blockmap, latest.yml și ModernSetup. Versiunea 1.4.6 instalată din buildul AUTOUPDATE poate apoi detecta release-ul 1.4.7.

Verificare locală: npm run verify – 120 teste trecute. Testele API folosesc răspunsuri simulate; nu sunt teste în joc.
