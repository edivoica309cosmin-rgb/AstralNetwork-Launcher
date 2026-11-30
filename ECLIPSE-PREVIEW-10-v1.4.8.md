# Eclipse Preview 10 – v1.4.8

Bază: Preview 9; rămâne canal experimental separat. Auto Update și workflow-ul de publicare rămân dezactivate. Nu s-a modificat repository-ul stabil.

- Card Server Oficial: text fără decupare/ellipsis, spațiu mai larg, line-height și contrast îmbunătățite, imaginea rămâne în fundal.
- Catalog Moduri / Texturi: iconițele originale ale proiectelor (Modrinth icon_url și CurseForge logo) cu fallback la iconița locală. Se acceptă numai HTTPS pe CDN-urile aprobate, iar CSP păstrează scripturile locale și interzice conexiunile arbitrare din renderer.
- Meniu Shadere imediat sub Texturi: căutare Modrinth, imagini, paginare, link oficial, descărcare ZIP validată și listă/ștergere/deschidere folder shaderpacks per profil. Filtrare după versiunea Minecraft și motorul de shadere potrivit tipului de profil. Pe Forge sunt afișate variante pentru Iris/Oculus/OptiFine, dar trebuie să alegi un pachet compatibil cu motorul instalat. Vanilla fără un motor compatibil nu este acceptat. Instalarea pachetului nu instalează motorul și nu activează shader-ul automat. Activează-l din meniul grafic al Minecraft. Modrinth este singura sursă pentru Shadere.

Testare: `npm run verify` – 136 teste trecute, 0 eșuate. API-urile și fișierele shader au fost testate cu răspunsuri simulate, nu în joc; confirmă pe Windows imaginile, textul, accesul API și randarea shader-elor.
