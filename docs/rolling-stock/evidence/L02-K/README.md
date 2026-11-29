# L02-K — rilascio correzione Follow Big Boy

29 novembre 2026. PASS tecnico: PR, merge ordinario, deploy Pages e verifica
pubblica completati. Autorizzazione esplicita dell'utente dopo consegna L02-J.

- Sorgente qualificato: `c12042fda3392e34859637f0740988cd449adefa`.
- [PR #30](https://github.com/epivic-lab/SerieN/pull/30), nessun conflitto,
  merge con verifica SHA atteso, nessun bypass o push diretto main.
- Main pubblicato: `18839dc32a9924c79578dbe81ad2567b40986ea2`.
  Comparazione GitHub dal candidato al merge: nessun file differente.
- [CI PASS](https://github.com/epivic-lab/SerieN/actions/runs/46292426959).
- [Deploy PASS](https://github.com/epivic-lab/SerieN/actions/runs/46292819940).
- [Sito](https://epivic-lab.github.io/SerieN/).

Policy rilevate: main senza branch protection (404), ruleset vuoto. Atteso
ugualmente PASS del workflow di validazione sullo SHA esatto. Supabase Preview
SKIPPED; nessuna modifica cloud. Workflow di rilascio preesistente invariato.

## Verifiche

12 test mirati e build locale ripetuti PASS (`tests.txt`, `build.txt`). Suite
591 test e 9 JMRI PASS in L02-J e gate completi eseguiti nuovamente in CI/deploy.
Prove browser funzionali e numeriche conservate in ../L02-J: Legacy/V06,
avanti/indietro/STOP. Nessun cambiamento runtime successivo alle prove.

`public-verification.json`: HTTP 200, hash bundle e asset confrontati con la
build locale, service worker identico, schermata di accesso presente senza
errori JavaScript. Nessun login eseguito né aggiramento Auth sul sito pubblico.
La prova pubblica verifica i byte e la schermata Auth; la prova funzionale
Follow è quella locale documentata in J, non una sessione autenticata online.

Versione cache `cdce5f94a03fa7800a8188915b2995bc285194ceed400b78bdc09c3dd05df2d3`.
Bundle SHA256 `fdacae054815f8af2eb3985f45435aaf321231502b8605c4ebc7ff8c398509b4`.

Invarianti: tracciato canonico/150 rotaie, modello e rig, fisica, controller,
scena, HUD, minimappe, disposizione UI, Auth, dipendenze e workflow invariati.
Nessuna nuova credenziale, rete o risorsa persistente. Nessuna nuova modifica
runtime in K: solo questo verbale, evidenze e aggiornamento dello stato.
NOT VERIFIED: resa sul dispositivo dell'utente, FPS hardware e login personale.

Checkpoint documentale sul branch `codex/rolling-stock-l02-big-boy`, commit
che aggiunge questo rapporto, SHA effettivo e confronto remoto nella consegna.
Questo checkpoint non richiede un secondo deploy: il runtime pubblico è quello
verificato sopra. STOP: attendere riscontro dell'utente, nessuna nuova fase.

Per ricevere l'aggiornamento chiudere tutte le schede/finestre SerieN e riaprire
il sito; la sessione in RAM termina. In alternativa provare in finestra privata.
