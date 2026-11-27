; AstralNetwork Premium Setup (Electron Builder assisted NSIS wizard)
; Only visual settings / text. Keep electron-builder install/uninstall logic intact.

!define MUI_BGCOLOR "180F2B"
!define MUI_TEXTCOLOR "F7EEFF"
!define MUI_INSTFILESPAGE_COLORS "D7BEFF 1A102E"
!define MUI_ABORTWARNING

!ifndef BUILD_UNINSTALLER
  !define MUI_WELCOMEPAGE_TITLE_3LINES
  !define MUI_WELCOMEPAGE_TITLE "Bun venit la AstralNetwork"
  !define MUI_WELCOMEPAGE_TEXT "Instaleaza launcherul Minecraft intr-o interfata moderna, creata special pentru comunitatea AstralNetwork.$\r$\n$\r$\nAlege locatia de instalare, apoi continua cu instalarea.$\r$\n$\r$\nConturile, profilurile si jocurile existente vor ramane in folderul de date al aplicatiei."
  !define MUI_DIRECTORYPAGE_TEXT_TOP "Alege folderul in care va fi instalat AstralNetwork Launcher. Pentru setarile si profilele Minecraft folosim separat folderul de date al aplicatiei."
  !define MUI_DIRECTORYPAGE_TEXT_DESTINATION "Folder de instalare"
  !define MUI_FINISHPAGE_TITLE "AstralNetwork este pregatit!"
  !define MUI_FINISHPAGE_TEXT "Instalarea s-a incheiat.$\r$\n$\r$\nDeschide launcherul, alege versiunea Minecraft si porneste aventura.$\r$\n$\r$\nJava poate fi instalat automat din launcher, atunci cand este necesar."
  !define MUI_FINISHPAGE_RUN_TEXT "Deschide AstralNetwork Launcher acum"
  !define MUI_FINISHPAGE_BUTTON "Finalizeaza"
!else
  !define MUI_UNWELCOMEPAGE_TITLE "Dezinstalare AstralNetwork"
  !define MUI_UNWELCOMEPAGE_TEXT "Aceasta operatie va dezinstala aplicatia.$\r$\n$\r$\nDatele si profilurile tale sunt gestionate separat de programul instalat."
  !define MUI_UNFINISHPAGE_TITLE "AstralNetwork dezinstalat"
!endif

; Electron Builder omits the welcome page by default. Add it safely here.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !insertmacro MUI_UNPAGE_WELCOME
!macroend
