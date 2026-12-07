# Scadenzario Fatture & Rate

App in italiano per tenere sotto controllo le **scadenze di pagamento delle fatture commerciali**.
Legge fatture elettroniche (FatturaPA XML e `.xml.p7m`) e documenti PDF, ricava importi, scadenze e
piani a rate, permette di segnare le rate come pagate e di esportare lo scadenzario in **CSV formato italiano**
(separatore `;`, decimali con la virgola, date `GG/MM/AAAA`).

L'app nasce da un progetto Google AI Studio (vedi `metadata.json`) ed è scritta in React + TypeScript con Vite.
Può essere usata in due modi:

- **web**: frontend Vite + piccolo server Express (`server.ts`) che esegue l'analisi dei file;
- **app desktop per macOS** (Electron): tutto gira sul computer, offline, senza server remoto
  (vedi [Installazione app desktop](#installazione-app-desktop)).

---

## Funzionalità

- **Caricamento fatture**: selezione di più file o di un'intera cartella, oppure trascinamento.
  Formati accettati: `.xml`, `.p7m`, `.pdf`, `.txt`, `.csv`, `.png`, `.jpg`, `.jpeg`.
- **Estrazione automatica** (in `src/server/analyzeInvoice.ts`):
  - FatturaPA XML / P7M: fornitore, destinatario, numero, data, totale documento, tipo documento
    (TD04 = nota di credito → *entrata*), rate da `DettaglioPagamento` con modalità di pagamento (MP01…MP23) e IBAN,
    periodo di fornitura, POD/PDR, categoria del servizio (luce, gas, acqua, telefonia, rifiuti, …);
  - PDF e testo: estrazione del testo con `pdf-parse` e riconoscimento con espressioni regolari di
    importo ("Netto a pagare", "Totale documento", …), scadenza e piani a rate (righe in fondo alla fattura,
    tabelle, bollettini PagoPA/postali);
  - **facoltativo**: se è impostata `GEMINI_API_KEY`, i PDF e le immagini che il parser locale non risolve
    vengono inviati a Google Gemini. Senza chiave si usa solo il parser locale
    (le immagini e i PDF senza testo, in quel caso, vengono segnalati come non leggibili: vedi *Limiti noti*).
- **Scadenzario** con tre viste: elenco cronologico delle rate (filtri: da saldare, saldate, scadute, solo piani a rate),
  vista per documento con piano rate, anteprima CSV.
- **Indicatori**: totale da pagare, rate scadute, in scadenza entro 7 giorni, percentuale saldata, note di credito.
- **Gestione manuale**: nuova scadenza, modifica dei dati di una fattura, rateizzazione automatica in N rate mensili
  con pareggio dei centesimi, modifica/aggiunta/rimozione di singole rate, segna come pagata, elimina, azzera tutto.
- **Dati demo** (fatture di esempio in `src/data/invoices.ts`).
- **Salvataggio**:
  - automatico: nel browser nel `localStorage` (chiave `scadenzario_invoices_data_v2`);
    nell'app desktop in un file JSON nella cartella dati dell'utente;
  - backup manuale: "Salva su File" scarica un `.json` con tutto l'archivio, "Carica da File" lo ripristina
    (sostituendo o unendo i dati).
- **Esportazione CSV** (UTF-8 con BOM, righe separate da CRLF, ordinate per data di scadenza, una riga per rata):
  - *Tracciato Scadenzario Rate* (pulsante "Esporta CSV" in alto, file `scadenzario_rate_fatture.csv`):
    `"SCADENZA";"FORNITORE";"NUMERO_FATTURA";"DATA_FATTURA";"RATA";"IMPORTO_RATA_EUR";"TOTALE_FATTURA_EUR";"MODALITA_PAGAMENTO";"IBAN";"STATO";"SERVIZIO";"NOTE"`
  - *Tracciato Contabile* (dalla scheda "Anteprima CSV", file `tracciato_contabile_scadenze.csv`):
    `"DATA";"DESCRIZIONE";"USCITE";"ENTRATE"`
  - copia del CSV negli appunti.

## Struttura del progetto

```
├── index.html                 Pagina HTML di Vite
├── server.ts                  Server Express: API /api/analyze-invoice e /api/health + Vite (dev) o dist/ (prod)
├── vite.config.ts             Vite + React + Tailwind CSS v4, alias "@" → radice del progetto
├── tsconfig.json
├── package.json / bun.lock
├── metadata.json              Metadati del progetto Google AI Studio
├── .env.example               Variabili d'ambiente di esempio
├── fatture.csv                Esempio di CSV nel formato DATA;DESCRIZIONE;USCITE;ENTRATE (non usato dal codice)
├── public/fatture.csv         Copia identica (finisce nella build web, non è usata dal codice)
├── electron/
│   ├── main.ts                Processo principale dell'app desktop (finestra, protocollo app://, API locale, salvataggio)
│   ├── preload.ts             Ponte sicuro renderer ↔ file dati locale
│   └── pdf-polyfills.ts       Polyfill minimi per leggere il testo dei PDF senza moduli nativi
└── src/
    ├── main.tsx / App.tsx     Avvio React e componente principale
    ├── index.css              Tailwind
    ├── types.ts               Tipi InvoiceRecord, InvoiceInstallment, ...
    ├── config.ts              Nome dell'organizzazione che usa l'app (destinatario predefinito / entrate)
    ├── data/invoices.ts       Dati demo
    ├── server/analyzeInvoice.ts  Logica di analisi dei file (usata da server.ts e dall'app desktop)
    ├── components/            UploadSection, ScheduleMetrics, ScheduleListView, InvoicePlanView,
    │                          InstallmentModal, AddInvoiceModal, BackupModal, VerificationNotice
    └── utils/
        ├── xmlInvoiceParser.ts       Parser FatturaPA (XML, P7M) con fallback a espressioni regolari
        ├── pdfInstallmentDetector.ts Riconoscimento di scadenze e rate nel testo
        ├── csv.ts                    Generazione e download dei CSV
        ├── dates.ts                  Data locale GG/MM/AAAA e controllo validità delle date
        └── fileStorage.ts            localStorage / file dati desktop, backup e ripristino JSON
```

### Flusso dei dati

1. L'utente seleziona i file in `UploadSection`; i file di testo/XML vengono letti come testo,
   gli altri (PDF, P7M, immagini) in base64.
2. Ogni file viene inviato a `POST /api/analyze-invoice` (in web lo gestisce `server.ts`,
   nell'app desktop il processo principale di Electron), che restituisce i dati estratti.
3. Le fatture vengono unite allo stato React di `App.tsx` e salvate automaticamente
   (localStorage nel browser, file JSON nell'app desktop).
4. Viste, indicatori e CSV vengono calcolati dallo stato.

## Requisiti

- **Node.js 22** (consigliato; il progetto usa `@types/node` 22) con npm, **oppure** **Bun** (è presente `bun.lock`).
- Per creare l'app desktop: macOS per il `.dmg` (vedi sotto).

## Installazione

```bash
git clone https://github.com/pkap62/Scadenzario-fatture.git
cd Scadenzario-fatture
npm install        # oppure: bun install
```

## Configurazione (`.env`)

Copiare il file di esempio e inserire i propri valori (il file `.env` è escluso da git tramite `.gitignore`):

```bash
cp .env.example .env
```

| Variabile | Obbligatoria | A cosa serve |
|-----------|--------------|--------------|
| `GEMINI_API_KEY` | No | Chiave dell'API Google Gemini. Se presente, `server.ts` usa Gemini per i PDF/immagini che il parser locale non risolve. Senza chiave l'app funziona solo con il parser locale. |
| `APP_URL` | No | Presente in `.env.example` (generato da AI Studio) ma **non usata dal codice**. |
| `NODE_ENV` | No | Con `production`, `server.ts` serve la cartella `dist/` invece di avviare Vite in modalità sviluppo. |
| `GEMINI_MODEL` | No | Nome del modello Gemini da usare. Predefinito: `gemini-3.8-flash`. |
| `DISABLE_HMR` | No | Se `true` disattiva l'hot reload di Vite (impostazione pensata per AI Studio). |

> Non inserire mai la chiave nel codice o nei file versionati.
>
> **Da verificare:** che il modello predefinito `gemini-3.8-flash` esista ancora; in caso contrario indicarne un altro
> con `GEMINI_MODEL` (il sito Estrattore-CSV usa `gemini-3.1-flash-lite`).

## Avvio in sviluppo

```bash
npm run dev        # oppure: bun run dev
```

Avvia `server.ts` con `tsx` sulla porta **3000** (http://localhost:3000): il server espone le API e serve il frontend
tramite Vite in modalità middleware.

> Nota: `npm run preview` (Vite preview) serve solo i file statici, quindi l'analisi dei file **non** funziona
> perché manca `/api/analyze-invoice`.

## Build

```bash
npm run build                       # vite build → dist/  +  bundle del server → dist/server.cjs
npm start                           # avvia dist/server.cjs sulla porta 3000 (serve sempre la build in dist/)
```

Controllo dei tipi: `npm run lint` (`tsc --noEmit`).

## Formato del file `fatture.csv`

Il file `fatture.csv` presente nella repository è un esempio del **tracciato contabile**:

```csv
"DATA";"DESCRIZIONE";"USCITE";"ENTRATE"
"19/08/2025";"Fattura Fornitore nr. 123 del 30/07/2025 - Energia Elettrica (Periodo 01/06/2025-30/06/2025)";"342,25";""
```

- separatore `;`, tutti i campi tra virgolette doppie (le virgolette interne sono raddoppiate);
- `DATA`: data di scadenza `GG/MM/AAAA`;
- `DESCRIZIONE`: `Fattura <fornitore> nr. <numero> del <data> - <servizio> (Periodo …)`; nell'export dell'app
  vengono aggiunti, se presenti, `[Rata n/N]` e la modalità di pagamento tra parentesi;
- `USCITE` / `ENTRATE`: importo con la virgola decimale e senza separatore delle migliaia; solo una delle due colonne
  è valorizzata (`ENTRATE` per le note di credito / incassi);
- l'export dell'app aggiunge il BOM UTF-8 e usa CRLF come fine riga (per Excel).

> **Da verificare:** `fatture.csv` e `public/fatture.csv` non sono letti né scritti dal codice; l'app **non importa** file CSV
> come archivio (un `.csv` caricato viene trattato come testo di una singola fattura). Contengono quelli che sembrano
> dati reali di fatture: valutare se tenerli nella repository pubblica.

## Limiti noti

- Le date sono gestite come testo `GG/MM/AAAA`; nei campi di modifica una data non valida (es. `31/02/2026`)
  blocca il salvataggio con un avviso.
- Senza `GEMINI_API_KEY` le **immagini** (`.png`, `.jpg`) e i PDF scansionati senza testo non vengono letti
  (non c'è OCR locale): il file viene segnato in errore e la scadenza va inserita con "Nuova Scadenza".
- Se nella fattura non c'è una scadenza, viene usata la data della fattura (o, se manca anche quella, la data odierna).
- Il riconoscimento da PDF si basa su espressioni regolari: importi e scadenze vanno **sempre controllati**
  (l'app mostra un avviso in tal senso).
- Il nome dell'organizzazione che usa l'app è impostato in `src/config.ts` (`OWN_ORGANIZATION_NAME`,
  ora "Parrocchia Sacro Cuore al Romito"): è il destinatario predefinito quando manca nell'XML, e le fatture in cui
  compare come **fornitore** (cioè emesse dall'organizzazione) sono registrate come **entrate**.
- Modificando l'importo di una fattura divisa in più rate, la differenza viene applicata all'ultima rata non pagata
  (o, se diventerebbe negativa, ridistribuita in proporzione sulle rate non pagate).
- Il sito pubblicato su https://leggifatture.netlify.app/ **non** è generato da questa repository ma dal progetto
  `pkap62/Estrattore-CSV` (vedi la verifica nel resoconto del branch `readme-e-app-locale`).

---

## Installazione app desktop

L'app desktop (Electron) usa **la stessa interfaccia** della versione web, senza modifiche grafiche, e funziona
**offline**: non apre porte di rete e non ha bisogno di un server. L'analisi dei file che nella versione web fa
`server.ts` viene eseguita nel processo locale dell'app.

**Dove sono salvati i dati:** in un file JSON nella cartella dati dell'utente:

```
~/Library/Application Support/Scadenzario Fatture/scadenzario-dati.json
```

La cartella si apre dal menu **File → Mostra cartella dati**. I CSV e i backup `.json` vengono salvati dove si sceglie
nella finestra di salvataggio.

**Gemini (facoltativo):** di norma l'app desktop non usa internet. Chi vuole l'analisi con Gemini può creare il file
`~/Library/Application Support/Scadenzario Fatture/.env` con la riga `GEMINI_API_KEY=...` (la chiave non è mai inclusa
nell'app).

### Creare il pacchetto

Dalla cartella del progetto (le dipendenze, Electron compreso, si installano localmente con `npm install` / `bun install`):

```bash
npm run dist:mac        # su un Mac: crea .dmg e .zip per Apple Silicon (arm64) e Intel (x64) in release/
```

```bash
npm run dist:mac-zip    # solo .zip (funziona anche su Linux, dove il .dmg non si può creare)
```

```bash
npm run electron:dev    # prova l'app desktop senza creare il pacchetto
```

File generati in `release/`:

| File (nomi indicativi) | Per quali Mac |
|------|---------------|
| `Scadenzario Fatture-1.0.0-arm64.dmg` / `Scadenzario Fatture-1.0.0-arm64-mac.zip` | Apple Silicon (M1, M2, M3, …) |
| `Scadenzario Fatture-1.0.0.dmg` / `Scadenzario Fatture-1.0.0-mac.zip` | Intel |

### Installare su macOS

1. Con il `.dmg`: aprirlo e trascinare **Scadenzario Fatture** nella cartella **Applicazioni**.
   Con lo `.zip`: fare doppio clic per estrarre `Scadenzario Fatture.app` e spostarla in **Applicazioni**.
2. Aprire l'app. L'app **non è firmata** né autenticata da Apple, quindi al primo avvio macOS può bloccarla
   ("impossibile verificare lo sviluppatore" o simile). In quel caso:
   - aprire **Impostazioni di Sistema → Privacy e sicurezza**, scorrere fino al messaggio relativo a
     "Scadenzario Fatture" e scegliere **Apri comunque**, poi confermare;
   - in alternativa, nel Finder: clic destro (o Ctrl+clic) sull'app → **Apri** → **Apri**.
3. Se macOS dice che l'app "è danneggiata" (succede con file scaricati da internet e non firmati), si può togliere
   l'attributo di quarantena dal Terminale:

```bash
xattr -dr com.apple.quarantine "/Applications/Scadenzario Fatture.app"
```

Per disinstallare: trascinare l'app nel Cestino; per eliminare anche i dati, cancellare la cartella
`~/Library/Application Support/Scadenzario Fatture`.
