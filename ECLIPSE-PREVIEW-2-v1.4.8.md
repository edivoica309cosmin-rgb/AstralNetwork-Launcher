# AstralNetwork 1.4.8 — Eclipse Preview 2

Versiune de test separată, nepublicată, bazată pe Eclipse Preview. Nu copia în repository-ul stabil. Datele rămân în `%APPDATA%\astralnetwork-eclipse-preview`, aceeași locație ca în Preview 1, nu cea din 1.4.7. Pornește prin `INSTALLARE-SI-PORNIRE.bat`. Nu publica sau compila instalatorul din această arhivă.

## Revizie după filmarea utilizatorului
- Banner cu imagine originală AstralNetwork din proiect, optimizată WebP. Copia și zona Play au rânduri proprii; descrierea devine compactă la ferestre joase.
- Meniul lateral are înălțimi adaptate și card de status compact. Panoul drept are controale compacte și indicatoare circulare bazate pe telemetrie reală; avertizare vizuală la utilizare >=85%.
- Dynamic Island mai echilibrat, dialoguri ajustate. Butonul de instalare update nu mai poate fi afișat accidental prin CSS când are atributul hidden. Preview-ul nu instalează actualizări.
- Eliminată animația particulelor din banner; mișcările scurte și halo-ul sunt limitate. La maximum 4096 MB RAM măsurați, halo-ul animat și parallax sunt dezactivate automat. Nu se promite o reducere măsurată a consumului CPU; procentele afișate sunt ale sistemului, nu ale launcherului.
- Funcțiile Minecraft, skin-uri, moduri, texturi, conturi și motorul de instalare nu sunt modificate.

## Testare
`npm run verify`: 123 teste trecute. Chromium nu a putut finaliza testul vizual în mediul disponibil; poziționarea și performanța necesită confirmare pe Windows. Testează la aceeași rezoluție ca în filmare. La ferestre foarte mici rămâne posibilă derularea panourilor laterale pentru accesibilitate.
