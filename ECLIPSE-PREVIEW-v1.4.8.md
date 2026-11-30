# AstralNetwork Launcher 1.4.8 – Eclipse Experience (PREVIEW LOCAL)

Această arhivă este o copie experimentală bazată pe 1.4.7 SKIN UPDATE. Nu este o versiune publicată și nu înlocuiește instalatorul 1.4.7. Nu copia fișierele peste repository-ul GitHub.

## Pornire pe Windows
1. Extrage într-un folder nou, de exemplu Desktop\AstralNetwork-Eclipse-Preview.
2. Rulează `INSTALLARE-SI-PORNIRE.bat` (Node.js 22, internet la prima instalare a dependențelor).
3. Testează pagina Acasă, Dynamic Island, Control Center, fundalurile, sunetele, navigarea, skin-urile și lansarea Minecraft.

Datele sunt separate în `%APPDATA%\astralnetwork-eclipse-preview`: contul și profilurile nu sunt importate automat. Poate fi necesară autentificarea și instalarea unui profil nou. Versiunea stabilă își păstrează datele. Nu muta manual fișierele de autentificare sau folderele jocului între cele două aplicații.

## Modificări
- Dynamic Island cu profilul activ, starea lansării, transferurile, notificările sesiunii, Update Center și CPU/RAM măsurate de backend.
- Control Center pentru acces la performanță, teme, sunetele launcherului și efecte.
- Live Wallpapers: Eclipse, Aurora și Static, cu animații CSS, nu videoclipuri; parallax la mouse; opțiuni pentru reducerea animațiilor.
- Sound Studio: sunete sintetizate local, dezactivate implicit, volum ajustabil, buton de test. Nu controlează volumul Windows.
- Play mutat în zona centrală pe Acasă, păstrând selectorul existent și handlerul de lansare. Carduri către funcții reale deja existente.
- Nu există prieteni/XP/GPU/cosmetics simulate, nici HUD F8. Skin Studio și motorul Minecraft rămân pe baza 1.4.7.

## Protecție release
Actualizarea automată nu instalează nimic în preview. Verificarea manuală a release-urilor stabile rămâne disponibilă. Build-ul de instalator este blocat intenționat; workflow-ul GitHub Actions a fost redenumit `.yml.disabled` în această copie. Configurația originală de publicare rămâne ca referință pentru integrarea ulterioară, numai după aprobare. Nu utiliza `CONSTRUIESTE-EXE.bat` pentru această versiune.

## Verificări
`npm run verify` execută verificări de sintaxă și teste Node. Mediul Chromium local a blocat navigarea către fișiere/localhost și verificarea vizuală nu a putut fi finalizată. Testarea Electron, sunetelor, aspectului la rezoluțiile reale și a lansării Minecraft pe Windows este necesară înainte de publicare.
