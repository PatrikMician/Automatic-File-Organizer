# Automatický organizátor souborů

Webová aplikace ve stylu průzkumníka souborů, která umí soubory automaticky uspořádat do složek.
Autor: Patrik Mičian · ročníková práce · licence MIT (open source)

## Technologie
Python (Flask) · HTML · CSS · JavaScript. Všechen kód je otevřený a použité knihovny
(Flask a jeho závislosti) jsou open source.

## Spuštění
**Windows:** dvojklikem na `START.bat`. Skript sám najde Python, v případě potřeby nainstaluje
Flask a spustí aplikaci.

**Ručně (Windows, Linux, macOS):**
```
pip install -r requirements.txt
python app.py
```
Aplikace se otevře ve vlastním okně (bez adresního řádku) přes Microsoft Edge nebo Google Chrome,
které stačí mít nainstalované. Zavřením okna se aplikace ukončí. Pokud žádný z nich není nalezen,
otevře se běžný prohlížeč.

Náhledy obrázků jsou rychlejší s knihovnou Pillow (`pip install pillow`, START.bat ji zkusí doinstalovat sám),
bez ní aplikace funguje také, jen načítá originály.

Klasický režim v prohlížeči: `python app.py --browser` a otevřít http://127.0.0.1:5000

## Použití
- **Zobrazit** přepíná pohledy jako v Průzkumníku souborů: největší, velké, střední a malé ikony (u obrázků
  s náhledem), seznam, podrobnosti, dlaždice a obsah. U velkých ikon jde velikost měnit posuvníkem nebo
  Ctrl + kolečkem myši.
- **Seřadit** řadí podle názvu, data změny, typu nebo velikosti, vzestupně i sestupně (složky jsou vždy nahoře).
  V pohledu Podrobnosti lze řadit i kliknutím na záhlaví sloupce. Zvolený pohled a řazení si aplikace pamatuje.
- Aplikace pracuje ve složce `workspace/` (jsou v ní ukázkové soubory na vyzkoušení).
- Soubory můžeš nahrát tlačítkem nebo je přetáhnout do okna.
- Tlačítko **Automaticky uspořádat** nabídne 4 režimy: podle typu, přípony, data a velikosti.
  Nejdřív se ukáže náhled změn, přesun se provede až po potvrzení.
- Tlačítko **Zpět** vrátí poslední uspořádání.

## Struktura
```
START.bat           jeden skript pro spuštění na Windows
app.py              server, logika a spuštění okna (Flask, REST API)
static/index.html   struktura stránky
static/style.css    vzhled
static/app.js       ovládání a komunikace se serverem
workspace/          pracovní složka s ukázkovými soubory
requirements.txt    závislosti
LICENSE             licence MIT
```

## Bezpečnost
Aplikace nikdy nesahá mimo složku `workspace/`. Při shodě názvů se soubory nepřepisují (přidá se (1), (2)…).
