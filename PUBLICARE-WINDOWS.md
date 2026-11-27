# Auto Update 1.4.6

Pentru publicarea și actualizarea automată, vezi `AUTO-UPDATE-v1.4.6.md`. Acesta înlocuiește instrucțiunile istorice despre instalarea manuală a actualizărilor.

# AstralNetwork Launcher v1.4.6 — STUDIO EXPERIENCE

Pentru versiunea curentă: `INSTALLARE-SI-PORNIRE.bat` pentru testare, `CONSTRUIESTE-EXE.bat` pentru build Windows. Executabilul rezultat: `dist/AstralNetwork-Launcher-1.4.6-ModernSetup.exe` (NSIS de rezervă: `-Setup.exe`). Vezi `STUDIO-EXPERIENCE-v1.4.6.md`. Secțiunile de mai jos sunt istoricul versiunilor precedente.

# Setup modern animat – v1.4.5 (FIX locație instalare)

Alegerea folderului este disponibilă și dacă launcherul este deja instalat. Alege un subfolder gol dedicat programului. Rulează `CONSTRUIESTE-EXE.bat` și folosește `dist/AstralNetwork-Launcher-1.4.5-ModernSetup.exe`. Fișierul `-Setup.exe` este instalatorul NSIS de rezervă. Vezi `SETUP-MODERN-v1.4.5.md`. Secțiunile următoare descriu versiunile anterioare.

# Versiunea curenta: v1.4.5 – Premium Setup

Construieste `dist/AstralNetwork-Launcher-1.4.5-Setup.exe` cu `CONSTRUIESTE-EXE.bat` sau prin workflow-ul GitHub Actions. Aspectul NSIS a fost personalizat prin `build/installer.nsh` si imaginile din `build/`. Vezi `SETUP-PREMIUM-v1.4.5.md`. Restul acestui document contine si instructiuni din versiuni mai vechi.

## v1.4.3 – Branding & Astral Core

Bara de titlu are numele AstralNetwork corectat; cardul din partea stângă-jos a fost redesenat. Vezi INTERFATA-POLISH-v1.4.3.txt.

# Actualizare v1.4.1

Pentru codul actual, folosește `CONSTRUIESTE-EXE.bat`. Instalatorul așteptat este `dist/AstralNetwork-Launcher-1.4.1-Setup.exe`. Secțiunile de mai jos documentează și pași din versiuni anterioare.

# AstralNetwork Launcher — pregătire distribuire publică (v1.3.2)

## Ce este pregătit

- Numele vizibil: **AstralNetwork Launcher**; emblemă mov originală în iconița Windows.
- Discord Rich Presence: **un singur Application ID pentru toți utilizatorii**, `1571969213512548533`.
- În Discord, apare „În launcher” sau „Joacă Minecraft”; imaginea este opțională și activitatea funcționează și până este încărcat assetul.
- Instalator Windows NSIS configurat să creeze shortcut pe Desktop și în Start și să permită alegerea folderului.
- Flux de compilare pe runner Windows prin GitHub Actions; executabilul este **creat la build**, nu este inclus în arhiva de cod.
- Datele și profilurile anterioare MythralCraft sunt găsite prin migrarea compatibilă. Identificatorul intern `ro.mythralcraft.launcher` rămâne intenționat pentru continuitatea instalatorului, fără branding public vechi.

## Pasul 1 — Configurează Discord, o singură dată

1. Deschide https://discord.com/developers/applications și alege aplicația cu ID `1571969213512548533`.
2. La pictograma aplicației încarcă `BRANDING-DISCORD/AstralNetwork-Logo-Discord-1024.png` (inclus în pachet).
3. În **Rich Presence > Art Assets** (dacă interfața Developer Portal o oferă), încarcă aceeași imagine cu **Asset Key exact `astralnetwork`**. Aplicarea assetului poate necesita timp. Dacă setarea nu e disponibilă, Rich Presence afișează textul fără imagine, nu se oprește.
4. Nu este nevoie de token Discord, secret sau ID de la utilizatori.

## Pasul 2 — Creează fișierul .exe pe Windows

**Metoda cea mai simplă pentru dezvoltator:**

1. Instalează Node.js 22 LTS, descarcă și extrage pachetul proiectului.
2. Execută `CONSTRUIESTE-EXE.bat`. Scriptul pregătește automat cache-ul Windows `winCodeSign` din arhiva oficială GitHub Source ZIP, evitând eroarea de extragere symlink fără să renunțe la iconița aplicației.
3. După instalarea dependențelor și verificări, apare `dist/AstralNetwork-Launcher-1.3.2-Setup.exe`.
4. Instalează aplicația pe un PC Windows și testează funcțiile înainte de publicare.

**Metodă automată cu GitHub Actions:** urcă **conținutul** folderului proiect la rădăcina unui repository GitHub (inclusiv `.github/workflows/installer-windows.yml`), deschide **Actions > Build AstralNetwork Windows installer > Run workflow**. După terminare, descarcă artefactul `AstralNetwork-Windows-Installer`; conține installerul EXE și SHA256SUMS.txt. GitHub-hosted runner-ul Windows compilează fără Wine de pe Linux.

Arhiva ZIP **nu include** `node_modules` și niciun EXE deja construit. Utilizatorii finali trebuie să primească **EXE-ul rezultat**, nu ZIP-ul cu surse și scripturi.

## Pasul 3 — Test obligatoriu înainte de lansare

1. Instalează programul pe Windows 10/11 curat, fără Node.js.
2. Verifică pornirea, minimizarea, închiderea, navigarea și designul la mai multe rezoluții.
3. Configurează un nume offline, instalează Minecraft Vanilla (de exemplu 1.21.x), pornește și închide jocul; verifică și Java.
4. Conectează un cont Microsoft care deține Minecraft Java Edition, verifică autentificarea și pornirea (nu transmite tokenuri sau credențiale).
5. Testează un modpack Fabric/Forge, Modrinth, resursele și importul skinurilor.
6. Cu Discord Desktop deschis, activează Discord Rich Presence în Setări. Confirmă „În launcher” și „Joacă Minecraft”; pentru imagine, folosește Art Asset `astralnetwork`.
7. Repornește, verifică păstrarea datelor și dezinstalarea, apoi scanează installerul.

**Important:** Testele automate verifică logica locală; NU certifică lansarea reală Minecraft, login-ul Microsoft, instalarea pe PC-ul utilizatorilor sau Discord Desktop. Nu declara aplicația „100% verificată” înaintea testelor de mai sus.

## Pasul 4 — Publicare

- Publică **doar EXE-ul pentru utilizatorii finali**, ideal pe o pagină oficială sau GitHub Releases, împreună cu suma SHA-256.
- E recomandată semnarea digitală a executabilului pentru a reduce avertismentele Windows SmartScreen. Până atunci, utilizatorii pot vedea avertismente; nu le cere să dezactiveze antivirusul.
- Launcherul este neoficial, neafiliat cu Mojang sau Microsoft. Versiunile premium necesită o licență Minecraft Java validă.
- Pentru distribuire publică sunt necesare o pagină de suport, politica de confidențialitate dacă se prelucrează date personale și verificarea drepturilor pentru orice asseturi distribuite.
- Nu configura auto-updates înainte să ai un endpoint HTTPS de încredere, pachete semnate și verificare a integrității.

## Eroarea `Cannot create symbolic link` pe Windows

Dacă `electron-builder` 25.1.8 se blochează în `winCodeSign-2.6.0.7z`, folosește arhiva BUILD-FIX și rulează `CONSTRUIESTE-EXE.bat`. Repararea este gestionată de `REPARA-WIN-CODESIGN.ps1` și nu cere administrator. Dacă descărcarea de pe GitHub nu este posibilă, vezi `REZOLVARE-EROARE-BUILD.txt`.

**Atenție:** `npm install` a raportat în jurnal 22 de vulnerabilități în pachetele instalate. E necesară o analiză de securitate a dependențelor înainte de publicare; nu rula `npm audit fix --force` fără a testa compatibilitatea.
