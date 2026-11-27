# AstralNetwork v1.4.5 – Premium Setup

Am inlocuit **grafica generica a instalatorului Windows** cu o identitate AstralNetwork (mov inchis, imagini Minecraft, logo), fara a inlocui motorul de instalare NSIS furnizat de electron-builder.

## Cum arata instalatorul

- Ecran de bun venit AstralNetwork cu imagine dedicata.
- Alegerea tipului de instalare (pentru utilizatorul curent / pentru toti, dupa permisiuni) si a folderului destinatie.
- Instalare cu bara de progres si mesaj final.
- Bifa pentru pornirea launcherului la final.
- Identitate vizuala similara si in dezinstalare.
- Interfata romana pentru textele personalizate si preferinta de limba NSIS 1048.

**Limitare importanta:** acesta ramane un wizard NSIS cu elemente native Windows. Imaginile BMP si textele sunt noi, dar nu este o interfata Electron/HTML complet libera. Previzualizarea artistica este o schita de stil, nu o captura din installerul Windows.

## Continuitate si siguranta

- `appId` este neschimbat (`ro.mythralcraft.launcher`) ca upgrade-ul vechi sa ramana compatibil.
- Launcherul, Java Auto, motorul Minecraft, Discord si setarile nu au fost rescrise.
- Shortcut-urile si alegerea folderului functioneaza prin mecanismul standard electron-builder/NSIS.
- Installerul nu contine comenzi noi care sa stearga `%APPDATA%` sau sa modifice fisiere Minecraft.
- Nu instala peste un joc Minecraft care ruleaza; inchide launcherul inainte.

## Compilare

1. Extrage arhiva intr-un folder nou pe Windows 10/11.
2. Ruleaza `CONSTRUIESTE-EXE.bat`.
3. Installerul rezultat este `dist/AstralNetwork-Launcher-1.4.5-Setup.exe`.
4. Testeaza intai pe PC-ul tau instalare, reparare, upgrade de la v1.4.4, pornire si dezinstalare.

In arhiva sunt fisierele sursa si resursele installerului. **Nu este inclus un EXE precompilat.** Validarea locala acopera resursele si configurarea, nu executia efectiva a setup-ului pe Windows.

## Resurse noi

`build/installerSidebar.bmp`, `build/installerHeader.bmp`, `build/uninstallerSidebar.bmp`, `build/installerIcon.ico`, `build/uninstallerIcon.ico`, `build/installer.nsh`.

Toate imaginile BMP au 24-bit RGB si dimensiunile solicitate de electron-builder NSIS. Poti personaliza ulterior bitmaps-urile pastrand dimensiunile originale.
