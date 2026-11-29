# L03-A — Reading I10sa: audit del sorgente

29 novembre 2026. **PASS tecnico dell'audit offline**, non qualifica di integrazione.
Richiesta utente: conferma della Big Boy e autorizzazione L03-A sulla Reading,
con branch dedicato `codex/rolling-stock-l03-reading-i10sa`.
Base pubblicata verificata: `18839dc32a9924c79578dbe81ad2567b40986ea2` (PR #30).
Il checkpoint documentale Big Boy L02-K `c2abb4502eeb9508cfd5657e98b8818abba5e1ef`
resta sul suo branch. L'utente ha confermato l'integrazione Big Boy in questa sessione.

## Provenienza e riproduzione

Sorgente: [reading_i10sa_steam_locomotive.glb su Drive](https://drive.google.com/file/d/1O9mVWviaAhBwAUtgTpe25KVwTMvyVNOZ/view),
34.939.732 byte, SHA-256 `24e7f0c3861fe89d9c2cab5600d28349f935f55176bd250b56e0b14902015a32`.
Lettura autenticata tramite Google Drive; nessuna modifica alla libreria.
GLB originale conservato localmente in `/private/tmp/reading_i10sa_steam_locomotive.glb`,
non aggiunto agli asset distribuiti. Lo script verifica l'hash prima dell'importazione.

I metadati incorporati attribuiscono il modello a **gtw6039u1c** e dichiarano
**CC-BY-NC-4.0**, con URL Sketchfab registrato in `geometry.json`.
Questa è una rilevazione dei metadati, non una verifica indipendente della pagina
né un'autorizzazione a usi commerciali. Conservare attribuzione e verificare
compatibilità d'uso prima della distribuzione del derivato.

Riproduzione da root del repository, con Blender 5.2.3 LTS:

```sh
blender -b --python scripts/audit-reading.py -- /percorso/reading_i10sa_steam_locomotive.glb docs/_active/rolling-stock/evidence/L03-A
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
python3 -m unittest discover -s tests -p 'jmri_audit_test.py'
```

## Geometria e scala

GLB completo v2: 206 nodi, 114 mesh, 7 materiali, 9 immagini incorporate
(7.277.087 byte; massimo 2048×2048), nessun URI esterno, zero skin e zero clip.
Totale 439.856 triangoli. Il gruppo `NurbsPath.001_72` è il binario sorgente:
2 mesh / 3.790 triangoli, esclusi dal profilo del veicolo e da qualsiasi futura
esportazione runtime. Nessuna modifica al binario del simulatore.

Il solo rotabile comprende **112 mesh / 436.066 triangoli**. In coordinate Blender:
longitudinale Y, verticale Z, frontale verso −Y. Ingombro complessivo
**3,30106 × 23,95985 × 4,53871 unità** (X/Y/Z). Minimo Z 0,40422.
La scala fisica non è certificata dal file: se le unità fossero metri, 1:160
produrrebbe circa 149,75 mm di lunghezza; è solo un'ipotesi, NON un parametro runtime.
L03-B deve misurare bordini/scartamento e confrontare quote attendibili prima di
fissare la scala uniforme, quota di appoggio e lunghezza ai ganci.
Non normalizzare usando i 52,37 di lunghezza del binario incorporato.

## Tender e parti mobili

Ispezione di entrambi i profili in Workbench, senza materiali finali:
quattro assi motori, un asse anteriore e quattro assi tender visibili.
Motrice e tender sono composti da gruppi separati, ma senza gerarchia semantica
né rig di articolazione già pronto. I nomi Cube/Cylinder non bastano per un mapping automatico.

- Assi motori candidati: `Cylinder.035_44`, `.012_39`, `.009_37`, `.025_42`.
  Centri longitudinali circa −6,6419 / −5,0083 / −3,4097 / −1,8097; Z circa 1,194.
  Diametro geometrico circa 1,5802. Passo estremo circa 4,8322 unità.
- Asse anteriore: `Cylinder.057_50`, Y circa −9,822, diametro circa 0,762.
- Cassa tender: `Cube.146_33`; telai carrelli `Cube.173_34` e `Cube.001_4`.
  Centri geometrici Y circa 5,5072 e 10,3118: distanza circa 4,8046.
  Assi tender `.600_69`, `.597_68`, `.000_35`, `.001_36` a Y circa
  4,556 / 6,471 / 9,361 / 11,276; diametro circa 0,863.
- Bielle accoppiatrici candidate: `Cube.104_21` / `Cube.136_31`.
  Aste laterali in `.106_22` / `.133_30`; componenti distribuzione in
  `Cylinder.523_54`–`.557_65`. La classificazione è preliminare, ricavata
  da posizione, ingombri e immagine: ogni pivot/giunto deve essere qualificato.

Le origini dei carrelli hanno X circa −0,881, quindi non sono pivot centrali
pronti all'uso. Le origini degli assi motori sono sull'asse trasversale, ma
quartatura, assi locali e corsa dei giunti non sono ancora verificati.
Serve un rig guidato dalla distanza percorsa, con verifiche di STOP e inversione;
nessuna clip presente da riutilizzare. Timone e accoppiamento motrice–tender
richiedono misura e sweep sui raggi esistenti, senza deformare il tracciato.

## Gate ed evidenze

- PASS: 591/591 test Node, 9/9 Python/JMRI, build. Log allegati.
- PASS: import Blender, geometria, hash sorgente, profili sui due lati ispezionati.
  Primo avvio Blender nel sandbox terminato prima dell'import; esecuzione
  autorizzata fuori sandbox riuscita. Node 22.14.0 predisposto in `/private/tmp`.
- PASS per confronto Git: nessuna modifica a runtime, asset distribuiti,
  canonico, 150 rotaie, otto scambi, fisica, UI, camera, HUD, minimappe o scenografia.
- Sicurezza: nessun URI esterno nel GLB, nessuna dipendenza aggiunta,
  nessuna modifica a cloud/Auth/credenziali. Nessun URL di download temporaneo
  o token incluso nel commit. Script offline, sorgente vincolato per hash.
- NOT VERIFIED: scala fisica definitiva, correttezza cinematica, quartatura,
  ingombri in curva, resa dei materiali nel browser, GPU/FPS e costo runtime.
  436k triangoli e 112 mesh richiedono una valutazione/ottimizzazione successiva;
  i conteggi statici non sono un benchmark.

Prove: `geometry.json`, `source-profile.png`, `profile.png`, `opposite-profile.png`,
`node-tests.txt`, `jmri-tests.txt`, `build.txt`, `invariants.json`.

## Prossimo gate

**L03-B — preparazione del prototipo isolato:** scala/scartamento, esclusione del
binario sorgente, mapping dei gruppi, pivot motrice/tender/assi e valutazione del
costo geometrico. Nessuna integrazione nel catalogo, merge o deploy autorizzati.
STOP in attesa di approvazione esplicita della Regia.
