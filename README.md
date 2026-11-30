# Auto Update 1.4.6

Pentru publicarea și actualizarea automată, vezi `AUTO-UPDATE-v1.4.6.md`. Acesta înlocuiește instrucțiunile istorice despre instalarea manuală a actualizărilor.

# AstralNetwork Launcher v1.4.6 — STUDIO EXPERIENCE

Pentru versiunea curentă: `INSTALLARE-SI-PORNIRE.bat` pentru testare, `CONSTRUIESTE-EXE.bat` pentru build Windows. Executabilul rezultat: `dist/AstralNetwork-Launcher-1.4.6-ModernSetup.exe` (NSIS de rezervă: `-Setup.exe`). Vezi `STUDIO-EXPERIENCE-v1.4.6.md`. Secțiunile de mai jos sunt istoricul versiunilor precedente.

# Setup modern animat – v1.4.5 (FIX locație instalare)

Alegerea folderului este disponibilă și dacă launcherul este deja instalat. Alege un subfolder gol dedicat programului. Rulează `CONSTRUIESTE-EXE.bat` și folosește `dist/AstralNetwork-Launcher-1.4.5-ModernSetup.exe`. Fișierul `-Setup.exe` este instalatorul NSIS de rezervă. Vezi `SETUP-MODERN-v1.4.5.md`. Secțiunile următoare descriu versiunile anterioare.

## v1.4.5 – Astral Premium Setup (24.11.2026)

Installerul Windows are acum grafica si textele AstralNetwork (welcome, antet, finish, uninstall), cu aspect dark-purple. Instalarea si dezinstalarea raman bazate pe NSIS-ul electron-builder, fara schimbari ale motorului Java/Minecraft. Vezi `SETUP-PREMIUM-v1.4.5.md` pentru continut, limite si testarea pe Windows.

**Compilare:** `CONSTRUIESTE-EXE.bat`; outputul este `dist/AstralNetwork-Launcher-1.4.5-Setup.exe` daca build-ul reuseste. Arhiva contine sursa, nu EXE-ul deja construit.

## v1.4.4 – Window Frame Polish (24.11.2026)

Conturul exterior are acum grosime și colțuri consecvente, bara de titlu și bara laterală se îmbină fără borduri suprapuse, iar spațiile de lângă conținut sunt uniforme. La maximizarea ferestrei, conturul decorativ se dezactivează automat. Pagina Acasă rămâne fără derulare. Integrarea Java, Minecraft și Discord nu a fost modificată. Vezi `MARGINI-FEREASTRA-v1.4.4.txt`.

**Compilare:** extrage arhiva într-un folder nou și rulează `CONSTRUIESTE-EXE.bat`; installerul este generat în `dist` dacă build-ul reușește. Nu este inclus un `.exe` precompilat.

## v1.4.3 – Branding & Astral Core

Bara de titlu are numele AstralNetwork corectat; cardul din partea stângă-jos a fost redesenat. Vezi INTERFATA-POLISH-v1.4.3.txt.

# v1.4.2 – Discord Integration (24.11.2026)

Rich Presence 2.0: recunoaște Discord desktop, arată versiunea și loaderul Minecraft, diferențiază launcher/joc, poate afișa buton către comunitate, are previzualizare și control de confidențialitate. Vezi `DISCORD-INTEGRATION-1.4.2.md`. Păstrează interfața Gaming Premium FX și Java Auto.

# v1.4.1 – Gaming Premium FX (24.11.2026)

Am adăugat animație de start, tranziții, efecte neon discrete, notificări Astral și un ecran de pregătire pentru lansarea Minecraft. Din pagina **Aspect** poți opri **Efecte Gaming Premium**, iar **Reducere animații** / preferința din Windows are prioritate. Vezi `GAMING-PREMIUM-1.4.1.txt` pentru detalii. **Arhiva este cod sursă**, nu un installer `.exe`.

# v1.4.0 – Astral Performance Mode + Gaming Premium

Consultați `ACTUALIZARE-v1.4.0.txt` pentru schimbări și pașii de testare. Se bazează pe versiunea stabilă v1.3.5.

# v1.3.5 — Java Windows EPERM fix (23.11.2026)

- Repară eșecul `EPERM ... rename extracted -> temurin-21` după ce ZIP-ul Java a fost descărcat și SHA-256 verificat.
- Încearcă mutarea de până la 7 ori cu intervale de așteptare; dacă Windows blochează redenumirea, copiază în mod recursiv fișierele și verifică executabilul Java.
- Dacă locația stabilă este deja ocupată sau blocată, instalează într-un director separat `temurin-XX-recovery-UUID`; launcherul îl detectează automat ulterior.
- Nu șterge și nu redenumește o instalare Java existentă care ar putea fi utilizată de Minecraft.
- Mesajul de diagnostic pentru erori Windows nu mai indică greșit internetul ca problemă principală.
- Testele folosesc mutări blocate simulate; instalarea reală Windows trebuie verificată pe PC-ul utilizatorului.

# AstralNetwork Launcher — v1.3.5 (NPM FIX)

Launcher desktop Electron pentru Minecraft Java Edition, continuat din proiectul MythralCraft v1.2.4.

**Fix build npm (23.11.2026):** Arhivele anterioare contineau intrari incorecte in `package-lock.json` (ex. `get-intrinsic@1.3.1` avea integritatea versiunii `1.3.0`, generand E_INTEGRITY). Aceasta arhiva NU include acel lock eronat. `PREPARA-DEPENDINTE.bat` regenereaza un lock nou din registry-ul oficial la prima instalare si apoi `npm ci` verifica SHA512 automat. Dependentelor nu le sunt dezactivate verificarile de integritate. Versiunea sursa a launcherului este 1.3.5; interfata si reparatiile Java/Minecraft sunt pastrate. In cazul in care vrei sa refaci din nou lock-ul, ruleaza `REGENEREAZA-NPM-LOCK.bat`. 

**Atentie:** Pentru prima generare ai nevoie de internet. Dupa ce obtii un lock functionabil, poti adauga `package-lock.json` generat in GitHub pentru build-uri reproductibile; acest pachet il exclude intentionat pentru a elimina intrarile gresite. Compilarea live Windows nu a fost efectuata aici.

## Pornire pe Windows

1. Extrage complet arhiva ZIP într-un folder.
2. Dacă nu ai Node.js, instalează o versiune LTS de la https://nodejs.org/.
3. Deschide `INSTALLARE-SI-PORNIRE.bat`. La prima pornire descarcă dependențele și Electron, deci este necesar internet.
4. Intră în **Cont**, apoi configurează contul Microsoft sau profilul offline.
5. În **Versiuni**, instalează versiunea și loaderul dorit. Dacă Java lipsește, launcherul descarcă automat versiunea 8/16/17/21/25 corespunzătoare pe Windows x64.
6. Alege profilul din dreapta și apasă **Joacă**.

Pachetul este proiectul sursă complet cu script de pornire. Nu include un executabil Windows precompilat sau dependențele `node_modules`.
Pentru instalatorul Windows, rulează `CONSTRUIESTE-EXE.bat`; rezultatul se creează în `dist`.

## Actualizare și păstrarea datelor

Poți extrage proiectul într-un folder nou. Launcherul verifică mai întâi datele AstralNetwork, apoi reutilizează datele existente din `%APPDATA%\mythralcraft-launcher` sau `%APPDATA%\MythralCraft Launcher`.
Profilurile, instalările Minecraft, skin-urile și configurația rămân în directorul găsit; nu sunt mutate sau șterse. Dacă există deja setări AstralNetwork, acestea au prioritate.
Identificatorul intern al instalatorului este păstrat pentru continuitatea actualizărilor.

## Interfața nouă

- Branding AstralNetwork, emblemă nouă inclusiv în iconița Windows.
- Dashboard mov după schiță: navigare în stânga, scenă Minecraft centrală, carduri în dreapta, decor inferior.
- Fereastră redimensionabilă; panourile laterale fixe, derulare în centru.
- La lățimi mici, navigarea devine o coloană de iconițe. Pe ferestre foarte joase, cardul de cont din dreapta se ascunde; pagina Cont rămâne accesibilă din meniu.
- Stările Minecraft, Java, cont și server provin din aplicație. Nu există număr fictiv de jucători sau etichetă Premium pentru conturi offline.
- **Joacă pe AstralNetwork** și **Conectează-te acum** folosesc adresa configurată în Servere; butonul **Joacă** din dreapta pornește jocul fără conectare directă.

## Funcții păstrate

Instalare și lansare Minecraft; profiluri Vanilla, Fabric, Forge, NeoForge și OptiFine; gestionare Java Temurin; autentificare Microsoft și nickname offline; import/previzualizare skin-uri; Modrinth și CurseForge; import moduri și texturi; configurare server și Discord; loguri și diagnostic.

OptiFine necesită fișierul original `.jar`. CurseForge necesită o cheie API aprobată. Skin-urile locale offline nu sunt aplicate automat în Minecraft Vanilla. Contul Microsoft trebuie să dețină Minecraft Java Edition. Verificarea serverului indică accesibilitatea portului TCP, nu numărul de jucători.

## Verificare și limite

Rulează `npm run verify` pentru verificarea sintaxei și testele automate. Testele de backend folosesc simulări locale pentru serviciile externe; nu confirmă autentificarea Microsoft sau descărcarea efectivă a jocului în rețeaua utilizatorului.
Pornirea pe Windows, randarea finală în Electron și lansarea efectivă a Minecraft nu au putut fi verificate în mediul de lucru folosit pentru această versiune.

Launcher neoficial, neafiliat cu Mojang sau Microsoft.

## v1.3.4 — reparare instalări Minecraft și Java automat

- Java 8 / 16 / 17 / 21 / 25 este detectat în funcție de cerința oficială a versiunii Minecraft, cu fallback pentru versiunile vechi care nu declară `javaVersion`. Dacă versiunea necesară lipsește, un click pe **Instalează versiunea** descarcă Eclipse Temurin portabil în datele launcherului, fără administrator și fără să schimbe Java global din Windows.
- Funcția de extragere Java copiază scriptul PowerShell într-un folder temporar real înainte de rulare. În setup-ul Electron, scriptul este de asemenea marcat `asarUnpack`, astfel că nu mai este executat din interiorul arhivei Electron.
- Endpoint secundar pentru pachetele Eclipse Temurin GA vechi când `assets/latest` nu returnează rezultate (în special Java 16); URL HTTPS și SHA-256 sunt verificate înainte de instalare. Descărcarea incompletă este ștearsă și reîncercată. Instalarea anterioară este păstrată până la verificarea înlocuitorului.
- Instalarea Vanilla încearcă întâi XMCL normal, apoi reface separat clientul, resursele și bibliotecile dacă apare o eroare de rețea/descărcare. Erorile de permisiuni nu sunt mascate de retry.
- Fișierele `.json` fără un client `.jar` (sau fără un `.jar` moștenit de la Vanilla pentru modloadere) nu mai sunt raportate ca versiuni Minecraft complet instalate.
- La pornire, pentru un profil existent, dacă runtime-ul Java corespunzător lipsește, launcherul încearcă din nou instalarea automată.
- Sunt incluse 60 de teste automate locale. Integrarea live Windows/Mojang/Eclipse Temurin trebuie verificată pe PC-ul utilizatorului; testele cu servicii simulate nu certifică funcționarea end-to-end.

**Recomandare de testare Windows:** compilează cu `CONSTRUIESTE-EXE.bat`, pornește launcherul, instalează pe rând Vanilla 1.8.9 și 1.21.x și verifică dacă Java 8 respectiv Java 21 au fost detectate/instalate; apoi testează Fabric și Forge pe versiuni compatibile. Copiază jurnalul din **Versiuni** dacă apare eroare. Pentru setup nu ai nevoie să configurezi manual JAVA_HOME.

## v1.3.2 — preferințe desktop

În Setări sunt disponibile:
- **Ascunde automat launcherul**: fereastra este ascunsă când procesul Minecraft pornește; revine la închiderea jocului sau la o eroare de proces. Dezactivarea opțiunii în timpul jocului o afișează din nou.
- **Discord Rich Presence**: activitate „În launcher” / „Joacă Minecraft”, fără nickname, server IP sau date de cont. Necesită Discord desktop; reconectarea este automată. Dezactivarea închide conexiunea.
- **Memorie alocată**: slider cu valoare în GB și salvare automată. Sunt păstrate protecțiile existente pentru memorie redusă și Java 32-bit.

ID-ul Discord este comun tuturor utilizatorilor. Dezvoltatorul îl introduce o singură dată în `src/main/brand-config.json`, câmpul `discordApplicationId`, înainte de construirea versiunii publice. Utilizatorii nu introduc ID-uri, tokenuri sau secrete.
Application ID-ul comun este configurat: `1571969213512548533`. Utilizatorii activează doar **Discord Rich Presence** în Setări, cu aplicația Discord desktop pornită. Afișarea cu acest ID nu a fost verificată într-un client Discord real.

Au trecut 53 de teste automate. Instalatorul nu este semnat digital. Funcționarea efectivă pe Windows, jocul și integrarea cu un client Discord real rămân de verificat.

La compilare, rebuild-ul modulelor native este dezactivat: integrarea RPC folosește IPC JavaScript; extensia opțională register-scheme nu este necesară și nu este inclusă.

## v1.3.2 — distribuire publică

Pentru configurarea imaginii din Discord Rich Presence și construirea unui instalator Windows folosind GitHub Actions sau `CONSTRUIESTE-EXE.bat`, vezi `PUBLICARE-WINDOWS.md`. ID-ul Discord este integrat; imaginea trebuie încărcată separat în Discord Developer Portal sub cheia `astralnetwork`. Dacă nu este disponibilă imaginea, activitatea text rămâne funcțională. Testarea reală pe Windows este încă necesară.

## 1.4.7 – Skin Update

Vezi [SKIN-UPDATE-v1.4.7.md](SKIN-UPDATE-v1.4.7.md) pentru aplicarea skin-urilor și limitările profilurilor Offline.

## Eclipse Experience 1.4.8 – canal stabil

Interfața validată în Preview 10, Dynamic Island, Control Center, fundaluri animate, Sound Studio, imagini Modrinth/CurseForge și catalog Shadere Modrinth. Sunt păstrate datele canalului 1.4.7, identificatorul NSIS și Auto Update. Datele experimentale rămân separate și nu sunt șterse. Publicarea se face cu tagul `v1.4.8`; GitHub Actions produce setup-urile, `latest.yml`, blockmap și SHA256SUMS. Vezi [ECLIPSE-RELEASE-v1.4.8.md](ECLIPSE-RELEASE-v1.4.8.md).
