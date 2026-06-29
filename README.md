# 🚢 Schiffe Versenken · Sonar Command

Ein **Schiffe-versenken-Spiel für zwei Spieler** an einem Gerät (Hotseat / Pass-and-Play).
Reines HTML, CSS und JavaScript – **kein Server, kein Backend, kein Python nötig**. Damit
läuft es direkt auf GitHub Pages.

## Spielablauf

1. **Startmenü** – Namen eingeben, optional „Bei Treffer nochmal feuern" aktivieren, Gefecht starten.
2. **Aufstellung** – Spieler 1 platziert seine 5 Schiffe (Schiff in der Werft wählen, Feld
   anvisieren, klicken; mit `R` oder Rechtsklick drehen; „Zufällig" füllt alles automatisch).
3. **Übergabe** – Ein Zwischenscreen blendet das Brett aus, während das Gerät an Spieler 2 geht.
4. Spieler 2 stellt auf, dann beginnt das **Gefecht**: abwechselnd ein Schuss aufs
   Feindgewässer, danach wieder Übergabe – so sieht niemand die fremde Flotte.
5. Wer zuerst die komplette gegnerische Flotte versenkt, **gewinnt** (mit Trefferstatistik).

## Lokal spielen

Einfach `index.html` im Browser öffnen – fertig. (Für die Web-Schriftarten und sauberes
Verhalten ist ein kleiner lokaler Server netter, aber nicht nötig:)

```bash
# Variante A: Python
python -m http.server 8000
# dann http://localhost:8000 öffnen

# Variante B: Node
npx serve
```

## Auf GitHub Pages deployen

1. Repository auf GitHub anlegen und die Dateien hochladen:
   ```bash
   git init
   git add .
   git commit -m "Schiffe Versenken"
   git branch -M main
   git remote add origin https://github.com/<dein-name>/<repo>.git
   git push -u origin main
   ```
2. Auf GitHub: **Settings → Pages → Build and deployment**.
3. Bei *Source* **„Deploy from a branch"** wählen, Branch **`main`** und Ordner **`/ (root)`**, speichern.
4. Nach ein paar Sekunden ist das Spiel unter
   `https://<dein-name>.github.io/<repo>/` erreichbar.

## Dateien

| Datei        | Inhalt                                            |
|--------------|---------------------------------------------------|
| `index.html` | Aufbau aller Screens (Menü, Aufstellung, Gefecht) |
| `styles.css` | „Sonar Command"-Design (Radar-/HUD-Optik)         |
| `app.js`     | Spiellogik, Platzierung, Züge, Soundeffekte       |

## Steuerung

- **Schiff wählen:** in der Werft anklicken
- **Platzieren:** Feld anklicken · **Drehen:** `R` oder Rechtsklick
- **Zufallsaufstellung:** Button „Zufällig"
- **Feuern:** Feld im Feindgewässer anklicken
- **Ton:** Lautsprecher-Symbol oben rechts
