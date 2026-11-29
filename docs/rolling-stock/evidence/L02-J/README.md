# L02-J — correzione Follow Big Boy

29 novembre 2026. Richiesta: eliminare gli scatti orizzontali di modello e plastico
percepiti in curva durante Follow. Base locale/remota pulita
`ece2bc3d8d04b75ac8159514b423587c0850dfb6`, branch
`codex/rolling-stock-l02-big-boy`. Baseline navigazione: 10/10 PASS.

## Causa e correzione

Il riferimento Follow del Big Boy ereditava la tangente locale di Journey,
calcolata su 1 mm: le polilinee V06 producono variazioni rapide presso i vertici.
La BR 01 disponeva già di una corda da 32 mm. Ora il solo riferimento della camera
Big Boy usa una corda simmetrica di 32 mm; centro, posa renderizzata articolata,
inviluppi, collisioni e simulazione rimangono immutati. Nessun filtro temporale,
ritardo introdotto, cambio di zoom, posizione dei controlli o comportamento tastiera.

## Evidenze

- `follow.txt`: 109.412 campioni, entrambe le direzioni, centro esatto e STOP
  deterministico, nessuna mutazione della Journey. Massimo salto di orientamento
  ogni 0,25 mm: Legacy 0,11480° → 0,05842°; V06 0,75728° → 0,09259°.
  Campionamento interno agli archi con margine 20 mm; non una prova di ogni bivio.
- `browser/`: Chrome reale con build locale, Big Boy caricato tramite UI,
  Follow attivo e 164 pose posizionate tramite diagnostica in Legacy/V06,
  avanti/indietro e STOP. Massimi 0,05162° / 0,06527° per 0,25 mm;
  nessun errore JavaScript/HTTP. Screenshot ispezionato V06.
  Fixture Auth limitata alla pagina di test locale; nessun accesso al backend.
  Pose campionate, non un video né una prova FPS GPU fisica.
- `performance.json`: 700.000 chiamate del solo helper camera; 0,00037–0,00071
  ms/chiamata. Non è un benchmark completo del simulatore.
- `tests.txt`, `build.txt`, `jmri-tests.txt`: 591/591 test generali PASS, build PASS
  e 9/9 audit JMRI PASS.

## Invarianti e sicurezza

Diff runtime limitato a `app.js` e `src/navigation.js`. Canonico, 150 rotaie,
geometrie Kato, scena, 8 controller canonici, fisica, modello/rig Big Boy, HUD,
minimappe, CSS, Auth, dipendenze e configurazione pubblica non modificati.
Nessuna nuova rete, credenziale, storage, listener o risorsa GPU.
NOT VERIFIED: giudizio visivo sul dispositivo dell'utente e FPS GPU hardware.

Riproduzione: `node --test tests/big-boy-follow.test.js tests/navigation.test.js`;
`npm test`; `npm run build`; `python3 -m unittest discover -s tests -p jmri_audit_test.py`.
Servire il checkout su 127.0.0.1:8027 e avviare
`scripts/big-boy/follow-test.py` con Python/Playwright e Chrome.

Checkpoint: commit atomico che aggiunge questo rapporto, con SHA effettivo
riportato nella consegna dopo confronto remoto. Nessun merge/deploy in L02-J.
Prossima sottofase L02-K: PR, integrazione e pubblicazione della correzione,
solo previa approvazione esplicita.
