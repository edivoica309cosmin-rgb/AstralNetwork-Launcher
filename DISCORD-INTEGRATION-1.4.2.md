# AstralNetwork v1.4.2 — Discord Integration

1. Intră în **Setări** și activează **Discord Rich Presence**. Implicit este dezactivat pentru confidențialitate.
2. Deschide aplicația **Discord desktop**, autentificată; launcherul încearcă din nou conexiunea periodic.
3. Profilul selectat este afișat ca `Minecraft <versiune> · <loader>`. Când jocul pornește, activitatea trece automat la „Joacă Minecraft” și urmărește profilul lansat chiar dacă schimbi selecția din launcher. După închidere revine la „În launcher”.
4. **În Servere**, salvează o invitație `https://discord.gg/COD` sau `https://discord.com/invite/COD` pentru un buton vizibil pe activitatea prietenilor. Linkurile generice/nesigure nu sunt trimise prin Rich Presence.
5. Opțiunea „Afișează versiunea Minecraft” poate fi dezactivată separat. Nu sunt transmise nickname, UUID, datele contului, IP-ul serverului sau tokenurile.

**Important:** ID-ul aplicației Discord este deja configurat central în `src/main/brand-config.json`. Utilizatorii NU trebuie să introducă ID-uri, tokenuri sau o aplicație Discord proprie. În Discord Developer Portal trebuie să existe un asset Rich Presence numit `astralnetwork`; dacă nu există, statusul încearcă să funcționeze fără imagine.

**Limite:** pentru a afișa activitatea trebuie ca Discord desktop să fie pornit și să accepte conexiuni RPC. Poți apăsa „Verifică Discord”. La oprirea opțiunii, se încearcă ștergerea activității. Butonul de invitație poate fi ascuns pentru deținătorul activității, fiind destinat celorlalți utilizatori.

Arhiva conține **sursa pentru build**; pe Windows rulează `CONSTRUIESTE-EXE.bat`. Construcția nu a fost validată efectiv pe un calculator Windows în acest mediu.
