# auramen bot

Bot Discord open source per logging, moderazione, ticket e giochi.

## Requisiti

- Node.js 20.11 o superiore
- Un'applicazione bot creata nel [Discord Developer Portal](https://discord.com/developers/applications)
- Permessi per invitare bot e gestire il server

## Installazione

1. Clona o scarica questo repository.
2. Apri un terminale nella cartella del progetto.
3. Installa le dipendenze:

```bash
npm install
```

4. Copia `.env.example` in `.env`.
5. Inserisci `DISCORD_TOKEN` e, consigliato, `GUILD_ID` (il server dove vuoi vedere i comandi subito). `CLIENT_ID` è facoltativo: se manca viene ricavato dal token.
6. Nel Developer Portal abilita **Server Members Intent** e **Message Content Intent**. Abilita anche gli intent necessari per gli eventi che vuoi registrare.
7. Invita il bot con gli scope `bot` e `applications.commands`, concedendo solo i permessi necessari.
8. Registra i comandi:

```bash
npm run deploy
```

9. Avvia:

```bash
npm start
```

## Profilo del bot

La bio mostrata nel profilo Discord è la **Description** dell'applicazione: si imposta nel Developer Portal, non dal codice.

1. Apri [Discord Developer Portal](https://discord.com/developers/applications) → la tua applicazione.
2. **General Information** → *Description*: incolla il testo di [`assets/bio.txt`](assets/bio.txt) e salva.
3. Sempre in **General Information** → *Tags*: aggiungi fino a 5 tag (es. `moderazione`, `ticket`, `log`, `giochi`, `utility`).

Il testo deve restare entro i 400 caratteri della Description. Se cambi dominio del sito o invito del bot, aggiorna `assets/bio.txt` e ripeti il passaggio 2.

## Comandi disponibili

- `/ping` e `/pong` — verificano che il bot sia online e mostrano la latenza.
- `/help` — pannello di aiuto con i pulsanti Help, Info, Moderazione, Features, Giochi e Personalizzazione; ogni scheda risponde solo a chi clicca.
- `/tris` — tris contro il bot (facile, media, difficile) o contro un membro con `avversario`.
- `/rps-lizard-spock` — Sasso, Carta, Forbici, Lucertola, Spock contro il bot o un membro; `aiuto` mostra le regole.
- `/battleship` — battaglie navali 1 contro 1 contro un membro del server.
- `/counting` — gestisce il gioco del conteggio (`setup`, `stato`, `reset`, `disattiva`).
- `/toccalerba` — toc... esatto.
- `/setup logs` — assegna un canale a una categoria di log.
- `/setup tickets` — configura canale pannello, archivio transcript e ruolo staff.
- `/setup permessi` — imposta il ruolo e il canale consentiti per ogni comando di moderazione.
- `/setup mostra` — mostra la configurazione salvata.
- `/moderazione warn` — registra un avvertimento (l'utente riceve un DM, se ha i DM aperti).
- `/moderazione storico` — mostra gli ultimi provvedimenti di un utente con il totale dei warn.
- `/moderazione annulla` — (admin) elimina un caso registrato per errore; non annulla l'azione già eseguita su Discord.
- `/moderazione timeout` e `untimeout` — gestisce i timeout.
- `/moderazione kick`, `ban`, `unban` — gestisce espulsioni e ban.
- `/moderazione purge` — elimina fino a 100 messaggi recenti.
- `/counter setup` — assegna un canale a un counter (membri, online, bot).
- `/counter aggiorna`, `mostra`, `rimuovi` — forza l'aggiornamento, mostra la configurazione o smette di aggiornare un counter.
- `/regole pubblica` — pubblica o aggiorna il regolamento in un canale.
- `/regole config` — personalizza titolo, testo, footer e colore del regolamento.
- `/regole mostra` — anteprima del regolamento.
- `/ticket setup` — (admin) categoria, canale pannello, canale log, archivio transcript, fino a 3 ruoli staff, max ticket per utente.
- `/ticket config` — (admin) titolo, descrizione, pulsante, footer, colore del pannello e messaggio di benvenuto (`{user}` `{staff}` `{ticket}`); senza opzioni mostra la configurazione.
- `/ticket pannello` — (admin) pubblica il pannello ticket (se già presente nello stesso canale lo aggiorna invece di duplicarlo).
- `/ticket trasferisci` — trasferisce l'accesso del ticket a un membro staff o ruolo.
- `/ticket aggiungi` / `/ticket rimuovi` — dà o toglie l'accesso al ticket a un utente.
- `/ticket transcript` — genera a richiesta il transcript HTML del ticket corrente (funziona anche su un ticket già chiuso).

## Giochi

Tutti i giochi usano pulsanti o menu di Discord: nessuna configurazione, nessun permesso aggiuntivo oltre a quelli già usati per i messaggi.

- **`/tris`** — contro il bot con tre difficoltà (facile casuale, media quasi perfetta, difficile imbattibile) oppure contro un membro: la sfida va accettata e i due giocatori usano ✕ e ◯ a turno.
- **`/rps-lizard-spock`** — le dieci combinazioni classiche; in sfida ogni scelta resta nascosta finché non hanno scelto entrambi.
- **`/battleship avversario:@membro`** — griglia 10×10 (righe A–J, colonne 1–10) con portaerei, corazzata, incrociatore, sottomarino e pattugliatore. Le flotte sono schierate a caso e restano segrete: ognuno riceve la propria posizione in un messaggio privato (pulsante **La mia flotta** per rivederla) e nel canale compaiono solo i tiri, con acqua, colpi e navi affondate. Il menu si sposta a pagine di due righe con ◀ ▶.
- **`/counting setup canale:#conteggio`** — si conta in ordine da 1; un numero sbagliato o due messaggi di fila dello stesso utente azzerano la serie, mentre il record resta salvato in SQLite. Il canale continua a funzionare per le normali conversazioni: solo i messaggi composti da un numero vengono controllati.

Le partite sono tenute in memoria: i pulsanti valgono 15 minuti e un riavvio del bot chiude quelle in corso. Il conteggio è l'unico dato persistente.

## Permessi di accesso

Tre ruoli aprono le aree riservate: **Accesso Logs** (canali LOG), **Accesso Ticket** (categoria TICKET e ticket aperti) e **Accesso Vocali** (entrare nelle vocali private). Admin, Moderatore e Staff hanno sempre accesso.

- i canali LOG sono nascosti a `@everyone`: li vedono solo **Accesso Logs**, Admin e Moderatore;
- la categoria TICKET è nascosta a `@everyone`: chi apre un ticket vede il proprio canale, chi ha **Accesso Ticket** vede tutti i ticket;
- le vocali private, se ne aggiungerai, possono restare visibili a tutti ma bloccate in ingresso per chi non ha **Accesso Vocali**, Staff, Admin o Moderatore.

I ruoli **Accesso Logs**, **Accesso Ticket** e **Accesso Vocali** li crei tu da *Impostazioni server → Ruoli* e li assegni a chi deve entrare; i permessi dei canali si gestiscono da *Impostazioni canale → Permessi*.

## Benvenuto

`/welcome setup canale:#benvenuto` attiva il messaggio per i nuovi membri. Testo, titolo, colore, immagine e ruolo da pingare si cambiano con le opzioni; i segnaposto disponibili sono `{user}` `{name}` `{server}` `{count}`. `/welcome test` mostra l'anteprima, `/welcome mostra` la configurazione, `/welcome disattiva` spegne l'invio automatico senza perdere i testi.

## Logging

Il modulo registra eventi disponibili tramite Discord Gateway: entrate/uscite membri, nickname e ruoli membro, messaggi modificati/eliminati quando il contenuto è disponibile, creazione/modifica/eliminazione canali e ruoli, ban/unban, ingressi/uscite/spostamenti vocali e alcune modifiche principali al server.

Categorie assegnabili con `/setup logs categoria:…`: `members`, `messages`, `channels`, `roles`, `moderation`, `ticket`, `voice`, `server`.

**Sanzioni**: ogni comando `/moderazione` completato invia nel canale `moderation` un embed “Sanzione: …” con utente, staff, motivo, numero di caso e dettagli (durata del timeout, giorni di messaggi eliminati col ban). Lo stesso dato resta nella tabella `moderation_cases` ed è consultabile con `/moderazione storico`.

**Ticket**: apertura, claim, trasferimento, aggiunta/rimozione membri, generazione manuale del transcript, chiusura, riapertura ed eliminazione inviano un embed nel canale `ticket` (impostabile con `/setup logs categoria:ticket` oppure `/ticket setup log`). Se nessuno dei due è configurato si usa il canale archivio transcript. Il log di chiusura riporta anche la durata del ticket; ogni evento è registrato in `ticket_logs`.

Discord non rende disponibili tutti gli eventi né garantisce sempre l'identificazione dell'autore. Gli Audit Logs richiedono il permesso View Audit Log e possono avere ritardi. I messaggi eliminati prima che il bot li abbia ricevuti o non presenti in cache potrebbero non avere contenuto recuperabile.

## Ticket e transcript

**Configurazione rapida** (dal server, come amministratore):

1. `/ticket setup` con `categoria`, `pannello`, `log`, `staff` (e opzionalmente `transcript`, `staff2`, `staff3`).
2. `/ticket config` per titolo/descrizione/benvenuto (facoltativo).
3. `/ticket pannello` per pubblicare il pannello. Il link del canale del pannello va poi inserito nel sito (`DISCORD_TICKET_URL`).

`/setup tickets` continua a funzionare. In alternativa alle slash command puoi usare le variabili d'ambiente `TICKET_*` di `.env.example` (valori di riserva: il database ha la precedenza). Nessun ID è precompilato.

**Flusso**: il pulsante *Apri Ticket* crea un canale privato (visibile solo a chi apre, ruoli staff e bot), manda il benvenuto con ping allo staff e registra l'evento in database e nel canale log. Nel ticket: *Claim*, *Chiudi ticket*. Alla chiusura viene inviato il transcript HTML all'archivio, il canale resta (sola lettura per l'utente) con i pulsanti *Riapri ticket* e *Elimina ticket* (solo staff, con conferma). Se il transcript non può essere inviato il ticket resta aperto, per non perdere la conversazione.

**Transcript**: si sceglie la consegna con `/ticket config formato_transcript:Link online|File HTML|Entrambi`. Con il link il transcript viene salvato nel database e pubblicato su `PUBLIC_BASE_URL/transcripts/<token>` (token casuale, pagina `noindex`, conservazione 90 giorni), così si apre con un pulsante **Clicca qui per vedere il transcript** anche dal telefono; con il file viene allegato l'HTML al canale archivio. Il documento HTML è un documento autonomo (stile Discord, con avatar, date in ora italiana, allegati cliccabili e badge BOT) generato da `src/systems/transcripts.js`. Alla chiusura il link arriva anche in DM a chi ha aperto il ticket; per aprirlo bisogna accedere con Discord (OAuth2 del bot) e la pagina mostra il transcript solo a chi ha aperto il ticket o allo staff. Servono `DISCORD_CLIENT_SECRET` e il redirect `<PUBLIC_BASE_URL>/auth/discord/callback` nel Developer Portal. Viene allegato all'archivio alla chiusura e si può rigenerare in qualsiasi momento con `/ticket transcript`, anche su un ticket già chiuso; il download è visibile solo a chi esegue il comando.

**Protezioni**: permessi verificati a ogni azione, blocco anti-doppio-click e limite di ticket per utente, record orfani (canale cancellato a mano) ripuliti, errori API gestiti con messaggio all'utente, nessun token nei log. Le operazioni sono nella tabella `ticket_logs`.

I collegamenti agli allegati puntano ai file ospitati da Discord e potrebbero non essere permanenti. I transcript contengono dati potenzialmente privati: limita l'accesso al canale archivio e definisci una politica di conservazione.

## Counter

I counter sono canali (meglio **vocali**) rinominati dal bot con il conteggio: membri, utenti online o bot. `{count}` nel formato viene sostituito dal numero.

1. `/counter setup tipo:Membri canale:<canale vocale> formato:Membri: {count}`
2. Ripeti il setup per gli altri tipi, se ti servono.

Discord consente **2 rinomine ogni 10 minuti per canale**: il bot non supera mai il limite e aggiorna solo quando il valore cambia davvero. All'avvio e ogni 10 minuti ripete il controllo; il valore non viene inventato se le presenze non sono ancora disponibili.

## Regolamento

`/regole config testo:Regola uno\nRegola due` salva le regole (vengono numerate automaticamente), poi `/regole pubblica canale:<canale>` le pubblica. Se il regolamento è già in quel canale viene aggiornato invece di essere duplicato.

**Come APP, senza pallino online/offline**: un messaggio del bot mostra sempre lo stato; un **webhook** compare come `APP` con il nome scelto e nessuno stato. Il comando da terminale pubblica il regolamento in quel modo:

```bash
npm run regole -- --guild 1575446199232634911               # canale #📋｜regolamento
npm run regole -- --guild 1575446199232634911 --canale regole
npm run regole -- --guild 1575446199232634911 --reset          # torna alle regole predefinite
```

La prima esecuzione crea nel canale il webhook **Regolamento** (avatar del bot) e invia l'embed; le successive aggiornano lo stesso messaggio. Serve **Gestisci webhook** nel canale. In alternativa puoi creare tu un webhook da *Impostazioni canale → Integrazioni → Webhook* e usarlo per scrivere le regole a mano.

## Annunci video

Ogni volta che esci con un video, il bot lo annuncia con un messaggio firmato dalla piattaforma (`YouTube`, `Twitch`, `Kick`, `TikTok`), come APP e senza pallino online/offline: sotto compare la scheda con miniatura e link.

```
/feed setup piattaforma:YouTube canale:#▶️｜youtube
/feed setup piattaforma:Twitch canale:#🔴｜live
/feed setup piattaforma:Kick canale:#🔴｜live account:tuo-slug
/feed setup piattaforma:TikTok canale:#🎵｜tiktok
/feed link url:<link TikTok>      # annuncia subito il video appena uscito
/feed test piattaforma:YouTube    # annuncio di prova immediato
/feed mostra                      # piattaforme attive
/feed disattiva piattaforma:Twitch
```

- **YouTube** — legge il feed RSS pubblico del canale (`YOUTUBE_CHANNEL_ID`), nessuna chiave API.
- **Twitch** — Helix API: crea un'app su dev.twitch.tv/console/apps e passa `client_id` e `client_secret` a `/feed setup` (oppure mettili in `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`). Annuncia la live e gli ultimi VOD.
- **Kick** — API ufficiale col token applicazione: app da kick.com/settings/developer, poi `client_id` e `client_secret` su `/feed setup piattaforma:Kick canale:#canale account:<slug>`. Annuncia quando la live parte.
- **TikTok** — non esiste un feed pubblico senza chiavi: quando esce un video lancialo con `/feed link url:https://www.tiktok.com/@auramen07/video/…` e il webhook **TikTok** pubblica la scheda (titolo e copertina arrivano dall'oEmbed pubblico di TikTok).

Le chiavi API si possono dare direttamente da `/feed setup` (restano nel database locale del bot) oppure dalle variabili d'ambiente `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `KICK_CLIENT_ID` e `KICK_CLIENT_SECRET`; `/feed mostra` indica quali piattaforme hanno le chiavi.

Il controllo gira ogni `FEED_INTERVAL_MINUTES` minuti (10 di default). Al primo avvio registra i video già online senza pubblicarli: da lì in poi annuncia solo i nuovi. Gli ID già annunciati restano in `config.feeds`, quindi un riavvio non crea doppioni.

## Test

```bash
npm test      # flusso ticket, counter e regolamento con oggetti Discord simulati
npm run check # controllo sintattico di tutti i file
```

## Controlli di sicurezza

- Non condividere mai il token del bot.
- Non caricare `.env` su GitHub.
- Concedi al bot solo i permessi strettamente necessari.
- Il ruolo del bot deve essere posizionato sopra i ruoli che deve gestire.
- Verifica i permessi e i canali in un server di test prima dell'uso in produzione.
- SQLite viene salvato localmente nella cartella `data/`.

## Stato del progetto

Questa è una prima versione di sviluppo. Prima di usarla in un server reale servono test end-to-end, ulteriori categorie di log, miglioramenti del flusso ticket e verifiche dei permessi.

## Licenza

MIT. Vedi [LICENSE](LICENSE).
