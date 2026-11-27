# AstralNetwork Launcher 1.4.6 — Auto Update

Baza: STUDIO EXPERIENCE 1.4.6, fără HUD. Identificatorul de instalare rămâne `ro.mythralcraft.launcher` și datele utilizatorului rămân în folderul anterior. Nu s-a schimbat sistemul de skin-uri.

## Publicare GitHub

Repository public: https://github.com/edivoica309cosmin-rgb/AstralNetwork-Launcher

1. Extrage această arhivă în folderul de lucru al repository-ului clonat în GitHub Desktop (nu copia `.git` din alt proiect). Commit + push pe main. Poți folosi `git add -A`, `git commit -m "AstralNetwork 1.4.6 Auto Update"`, `git push -u origin main` în terminalul repo-ului.
2. Din acel terminal: `git tag v1.4.6` și `git push origin v1.4.6`. Workflow-ul Windows generează și verifică NSIS, latest.yml, blockmap și ModernSetup, apoi publică release-ul (nu suprascrie o versiune existentă). Verifică Actions și Releases. Dacă tagul/release-ul există deja, NU îl rescrie: folosește o versiune nouă.
3. Descarcă ModernSetup din release și instalează peste vechea versiune 1.4.6 (închide jocul și launcherul). Versiunea veche nu are motorul nou, deci e nevoie de o instalare manuală o singură dată.
4. În Update Center activează „Verifică și descarcă automat la pornire”. Instalațiile noi au opțiunea activată implicit; preferințele existente sunt păstrate.
5. Pentru o actualizare ulterioară: schimbă versiunea din package.json (ex. `npm version 1.4.7 --no-git-tag-version`), actualizează interfața/notițele de versiune, commit + push, apoi `git tag v1.4.7` și `git push origin v1.4.7`. Nu publica o versiune de test ca release stabil pentru toți utilizatorii. Testează întâi build-ul cu Actions > Run workflow, care nu publică un release pe main.

## Comportament

Electron-updater descarcă automat NSIS de pe GitHub Releases, validează SHA-512 din latest.yml, apoi afișează progresul și butonul Repornește și instalează. Nu instalează dacă jocul sau o instalare Minecraft sunt active. Nu pornește wrapper-ul ModernSetup în timpul update-ului. Nu activează downgrade/pre-release. Din surse (`npm start`) se poate verifica release-ul, dar nu instala automat. GitHub este canalul HTTPS de încredere; nu este necesar token în launcher. Build-ul actual nu are certificat Authenticode; sumele de control nu sunt o semnătură a editorului. Pentru distribuire publică, recomandăm semnarea și securizarea contului/repository-ului GitHub. Nu dezactiva verificarea semnăturilor.

Testele locale verifică logica cu updater simulat, nu o instalare Windows reală sau un release efectiv. Pentru confirmare testează upgrade-ul între două versiuni instalate, inclusiv păstrarea folderului și a profilurilor.
