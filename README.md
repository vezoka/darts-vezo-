# Darts Pro – kamerás darts pontszámláló

Egyetlen fájlos webalkalmazás (`dist/index.html`), telefonra.

## Használat
1. Állítsd be a játékosokat (1–8), a kezdő pontszámot (301/501/701), a kiszállót (szimpla/dupla/mester), és a formátumot: legek vagy szettek.
2. **Játék indítása** – a hátsó kamera automatikusan elindul, és megkeresi a táblát.
3. A telefont kb. **45°-ban oldalra**, a tábla közepének magasságába vagy kicsit alá, **~1–1,3 m-re** tedd, stabilan (állvány/polc).
4. Amint a tábla be van kalibrálva („Dobásra kész”), minden nyíl magától beíródik.
5. 3 nyíl után az app vár, amíg ki nem veszed a nyilakat; utána automatikusan jön a következő játékos.
6. Hibás nyíl: koppints a nyíl mezőjére, és a gombokkal írd be a helyeset (Szimpla/Dupla/Tripla + szám, 25, Bull, Mellé).
   Kiszállónál teljes képernyős „Game shot” jelenik meg (PDC-bemondással), ahonnan vissza is lehet lépni, ha téves volt a pont.

## Miért kell saját cím (HTTPS)?
A böngészők csak biztonságos (HTTPS) oldalon adnak kamerát. A Claude-on belüli előnézetben a kamera le van tiltva,
ott az app gombos pontszámlálóként működik. A kamerás módhoz a `dist` mappát bármilyen HTTPS-es statikus tárhelyre
fel lehet tenni (pl. GitHub Pages, Netlify), majd a telefonon a „Hozzáadás a kezdőképernyőhöz” után alkalmazásként fut.

## Fejlesztés
- Forrás: `src/` (board.js – tábla/pontozás, game.js – X01 szabályok, vision.js – felismerés, app.js – felület)
- Építés: `python3 build.py` → `dist/` és `docs/` (a `docs/` a GitHub Pages oldal)
- Tesztek: `test/` (szimulált kamerakép generálása és lejátszása Chromiumban hamis kameraként)

## Felhasznált design-skillek
A felületet az alábbi Claude-skillek szabályai szerint terveztük újra (mindegyik a GitHubról):
- Unslop – heydamir/unslop (CC BY 4.0, készítő: Damir Sokolovsky, @heydamir)
- Hallmark – nutlope/hallmark (a `sloplint` ellenőrzés 0 hibával fut)
- 21st – 21st-dev/magic-mcp (`21st review`)
- Hairline – lucasmarkes/hairline
- Astryx – facebook/astryx

## Betűtípus
- Első választás: **PP Pangram Sans Rounded** (Pangram Pangram, fizetős licenc). Ha megvan a licenced, tedd a fájlokat `src/fonts/pangram-500.woff2`, `pangram-700.woff2`, `pangram-800.woff2` néven, és futtasd a `python3 build.py`-t.
- iPhone-on enélkül az SF Pro Rounded jelenik meg, máshol a beépített **M PLUS Rounded 1c** (SIL Open Font License).
