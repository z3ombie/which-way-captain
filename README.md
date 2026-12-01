<p align="center">
  <img src="icons/icon-192.png" width="96" alt="Icona di Which Way, Captain?">
</p>

<h1 align="center">Which Way, Captain?</h1>

<p align="center">
  Allenamento rapido su piste opposte e cambi di prua: per chi deve rispondere in un attimo, senza contare sulle dita.<br>
  <a href="https://z3ombie.github.io/which-way-captain/"><b>▶ Apri l'app</b></a>
</p>

---

## Cosa allena

**🛬 Piste.** Ti dà una pista e devi trovare quella opposta.
`09L → 27R` · `36 → 18` · `04C → 22C`

**🧭 Prue.** Ti dà una prua e una virata, e devi trovare la nuova prua.
`045 ↻90 → 135` · `350 ↺90 → 260` · `120 ⇅180 → 300`

## Come si gioca

| Difficoltà | Come rispondi |
|---|---|
| **Facile** | scegli tra 3 opzioni |
| **Medio** | scegli tra 5 opzioni |
| **Difficile** | scrivi la risposta sul tastierino |

| Modalità | |
|---|---|
| **Libero** | un numero fisso di domande, senza fretta |
| **A tempo** | ogni domanda ha un limite di secondi |
| **Blitz** | rispondi a più domande possibile prima che scada il tempo |

Le risposte sbagliate proposte nelle opzioni non sono casuali. Sono gli errori tipici: il suffisso L/R non invertito, la virata nel verso sbagliato, la cifra vicina a quella giusta.

Ci sono punti, serie di risposte giuste e record per ogni combinazione. Alla fine trovi il riepilogo degli errori e le statistiche delle ultime sessioni.

Nelle impostazioni ⚙️ puoi scegliere:
- il numero di domande e quanti secondi hai per rispondere;
- se usare i suffissi L/C/R;
- di quanti gradi cambiano le prue (10°, 5° o 1°);
- quali virate includere (90°, 180°, 270°);
- se attivare suoni e vibrazione.

## Installarla su iPhone

1. Apri **https://z3ombie.github.io/which-way-captain/** in **Safari**.
2. Tocca Condividi, poi **Aggiungi alla schermata Home**.
3. Aprila una volta con la connessione attiva: da quel momento funziona anche **offline**.

Su Android: apri il link in Chrome, poi menu ⋮ → **Installa app**.

I punteggi restano solo sul dispositivo e non vengono inviati da nessuna parte.

## Sviluppo

È HTML, CSS e JavaScript semplice: niente build e niente dipendenze.

```sh
python3 -m http.server 8000
# poi apri http://localhost:8000
```

| File | Contenuto |
|---|---|
| `index.html` | le schermate dell'app |
| `app.js` | la logica del gioco, i punteggi e le impostazioni |
| `style.css` | la grafica |
| `manifest.webmanifest`, `icons/` | servono per installarla come app |
| `sw.js` | salva i file per l'uso offline |

**Pubblicare un aggiornamento:** fai il push su `main` e GitHub Pages lo pubblica in automatico. Prima del push **aumenta `VERSION` in `sw.js`** (`wwc-v1` → `wwc-v2`). Se non lo fai, chi ha già installato l'app continua a vedere la versione vecchia.
