# Lagermax ceník

Kalkulačka ceny přepravy **CZ ⇄ DE** podle ceníku Lagermax (plátce DE, platnost 2025).

> **Ceník v repozitáři není** (je důvěrný). Na webu se při prvním otevření nahraje soubor `tariff.json`
> a uloží se jen v prohlížeči daného zařízení. Lokálně (`npm run dev`) se použije `src/data/tariff.json`, pokud existuje.
> Excel ani `tariff.json` nikdy necommitujte (jsou v `.gitignore`).

1. Uživatel zadá **odkud** a **kam** (našeptávač adres, jen CZ a DE).
2. Aplikace sama spočítá **silniční vzdálenost** (OpenStreetMap: Photon + OSRM, bez API klíče).
3. Zadá se **hmotnost** (volitelně palety / ložné metry / m³ pro objemovou hmotnost).
4. Cena se vypočítá z ceníku a u **každého kroku je odkaz na buňku v Excelu** (např. `'New Rate book format'!H15`).
   Výpočet jde vytisknout jako protokol a uložit do historie (export do CSV) – pro roční kontrolu.

## Pravidla výpočtu (jak je čte aplikace)

- Směr určuje země adresy (CZ→DE, DE→CZ). Vnitrostátní trasy ceník neobsahuje – aplikace to řekne.
- Pásmo vzdálenosti: vzdálenost se zaokrouhlí nahoru na celé km a vezme se první sloupec, který ji pokrývá
  (sloupec „300 km“ = 201–300 km). **Tento výklad je potřeba potvrdit s dopravcem.**
- Účtovaná hmotnost = největší z: skutečná, ldm × 1250, m³ × 250, EUR palety × 250.
- Sazba (EUR / 100 kg) = průsečík váhového řádku a sloupce vzdálenosti; cena = sazba × kg / 100.
- Nejméně „Min. per shipment“, nejvýše „Alternativ maximal“.
- Příplatky (T1, EX1, výměna palet, čekání) jsou v ceníku „No“ a bez částek, proto v ceně nejsou.

## Příkazy

```
npm install
npm run dev      # vývoj
npm test         # testy výpočtu
npm run build    # produkční build do dist/
```

## Roční aktualizace ceníku

```
pip3 install openpyxl
python3 scripts/extract_tariff.py scripts/cennik-2026.xlsx src/data/tariff.json
npm test
```

Skript čte list `New Rate book format` a zachovává odkazy na buňky. Pokud se změní rozložení listu, uprav skript.

## Poznámky

- Veřejný server OSRM a Photon jsou zdarma, ale bez záruky dostupnosti. Pro ostrý provoz s více uživateli
  je vhodné mít vlastní instanci nebo placenou službu (stačí změnit `src/lib/geo.js`).
- Vzdálenost lze v aplikaci ručně upravit, pokud dopravce počítá kilometry jinak než nejkratší trasa v mapě.
