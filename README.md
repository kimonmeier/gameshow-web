# Gameshow

Spielshow für zwei Teams mit je einer oder zwei Personen, einem Gamemaster und einer Bühne für den Stream. Alle benutzen dieselbe Windows-App, die sich selbst aktualisiert. Die Spiele kommen als einzelne Dateien (`.gsgame`) dazu.

## Eine Show spielen

1. Der Gamemaster startet die App und klickt auf «Show auf diesem PC starten». Für eine Show übers Internet verbindet er sich stattdessen mit einem Server.
2. Die Spieler geben Serveradresse, Namen und Beitrittscode ein und wählen ihre Kamera. Das Bild geht von selbst auf Sendung.
3. Die Bühne braucht den Bühnen-Schlüssel. Ihr Fenster nimmt OBS als Fensteraufnahme auf.
4. Bei 1 gegen 1 spielt jeder für sich, und die Plätze verteilen sich von selbst. Für Teams unter «Teams» die Personen verteilen. Dann «Show starten», die Spieler vorstellen und ihre Kameras rechts einblenden, einzeln oder alle zusammen. Danach ein Spiel wählen. Der Text zum Vorlesen steht beim Gamemaster.

Gebuzzert wird mit der Leertaste. F11 schaltet das Vollbild um.

Mehrere Fenster auf einem PC brauchen je ein eigenes Profil: `Gameshow.exe --profil=anna`

### Wenn etwas falsch steht

Unter «Experten-Optionen» zeigt das Pult jeden Wert des Servers: Punkte, Uhr, Zug, Buzzer, Personen und den ganzen Stand des laufenden Spiels samt Lösung. Mehrere Änderungen gelten zusammen oder gar nicht, und «Zurücknehmen» macht die letzte rückgängig. Ein eigenes Spiel gibt seine Werte mit `values()` frei, siehe `gameshow-cli/vorlage`.

## Entwickeln

Das Projekt nutzt nur Yarn.

```
yarn install
yarn dev                                   Server, Spiele und Oberfläche auf http://localhost:5173
yarn build && yarn workspace gameshow-desktop run dev      die Desktop-App
yarn run check                             Typen prüfen (mit «run», sonst startet ein Yarn-Befehl)
yarn test
```

| Ordner | Inhalt |
| --- | --- |
| `games` | Die Spiele, je mit Serverteil, Oberfläche, Regeltext und Tests |
| `gameshow-sdk` | Vertrag zwischen App und Spiel, Paketformat |
| `gameshow-cli` | Werkzeug `gsgame` |
| `gameshow-server` | Teams, Buzzer, Fairplay, Spielstand, Verteilung der Spiele |
| `gameshow-client` | Oberfläche für Spieler, Gamemaster und Bühne |
| `gameshow-desktop` | Fenster, Kamera, Updates, geprüfter Speicher für Spiele |
| `gameshow-lib` | Nachrichten zwischen App und Server |

### Neues Spiel

```
yarn gsgame new mein-spiel
yarn gsgame dev
yarn gsgame pack mein-spiel      ergibt games/dist/mein-spiel.gsgame
```

Die Datei zieht der Gamemaster in die «Bibliothek». Der Server prüft die Unterschrift und verteilt sie an alle Apps. Ein Spiel hat auf dem Server volle Rechte, unterschreibt also nur eigenen oder geprüften Code.

In `regeln.md` gelten Sätze in `{…}` nur im Team, `[toWin|Punkt|Punkte]` setzt eine Einstellung ein.

Was `view()` im Serverteil zurückgibt, ist alles, was Spieler und Bühne erfahren. Lösungen gehören nie in `client/` oder `assets/`.

## Veröffentlichen

Einmalig:

1. `yarn gsgame keygen` erstellt den Schlüssel in deinem Benutzerordner. Sichere ihn an einem zweiten Ort.
2. Den Inhalt der Datei auf GitHub als Secret `GSGAME_KEY` hinterlegen, `gameshow-sdk/trusted-keys.json` einchecken.
3. Wahlweise `SENTRY_DSN` als Secret für Fehlerberichte.

Danach jedes Mal: Version in `gameshow-desktop/package.json` erhöhen, Tag setzen (`v1.0.1`) und pushen. GitHub baut einen Entwurf unter «Releases». Erst wenn du ihn freigibst, holen ihn die Apps. Mit `v1.1.0-beta.1` und dem Haken «pre-release» geht er nur an Apps mit eingeschalteter Beta.

Windows zeigt beim ersten Installieren «Unbekannter Herausgeber», weil die App kein bezahltes Zertifikat hat.

## Server im Internet

Aus dem Release `gameshow-server-….zip` entpacken, `.env.example` als `.env` kopieren, `GAMES_DIR=./spiele` setzen und mit Node 22 oder neuer starten: `node server.mjs`. Davor gehört ein Proxy mit Verschlüsselung, zum Beispiel Caddy:

```
show.example.ch {
	reverse_proxy 127.0.0.1:3001
}
```

### Server mit Docker

Jedes Release veröffentlicht den Server mit allen Spielen als Image. Es passt zur App aus demselben Release:

```
docker pull ghcr.io/kimonmeier/gameshow-server:latest
```

Eine feste Version geht mit `:1.0.0` statt `:latest`, eine Beta nur so. Beim ersten Mal ist das Paket auf GitHub privat: Entweder unter «Packages» auf öffentlich stellen oder auf dem Server mit `docker login ghcr.io` anmelden.

Selbst bauen, im Ordner des Projekts:

```
docker build --secret id=gsgame_key,src=.keys/dev.pem -t gameshow-server .
```

Das passt zu einer App, die auf demselben PC gebaut wurde (`.keys/dev.pem` entsteht beim ersten `yarn build`). Für die App aus einem Release braucht es deinen Schlüssel für Veröffentlichungen, sonst lehnt sie die Spiele ab:

```
docker build --no-cache --build-arg RELEASE=1 --secret id=gsgame_key,src=<Benutzerordner>/.gameshow/signierschluessel.pem -t gameshow-server .
```

`--no-cache` ist nötig, weil Docker einen anderen Schlüssel nicht bemerkt und sonst die alten Spiele nimmt. Der Schlüssel wird nur beim Bauen gebraucht und landet nicht im Image.

Starten (selbst gebaut am Schluss `gameshow-server` statt `ghcr.io/…`):

```
docker run -d --name gameshow --restart unless-stopped -p 127.0.0.1:3001:3001 -v gameshow-daten:/data -e GAMEMASTER_SECRET=dein-passwort -e TRUST_PROXY=1 ghcr.io/kimonmeier/gameshow-server
```

Spielstand, hochgeladene Spiele und Bilder liegen im Volume `gameshow-daten` und überstehen ein neues Image. Davor gehört derselbe Proxy wie oben. Zum Ausprobieren im eigenen Netz ohne Proxy: `-p 3001:3001` und `TRUST_PROXY` weglassen.
