# Multiplayer Country Picker

Open [index.html](index.html) in a modern browser to run a shared-screen draft for Hearts of Iron IV or Europa Universalis IV / V. The app needs no build step or server. The built-in pools, artwork, fonts, flags and sound effects work offline.

![Mission briefing with the default Road to 56 country pool](screenshots/ui1.png)

## Choose a campaign

| Pool | Built-in options | What you can draw |
| --- | ---: | --- |
| Road to 56 | 79 | The default pool keeps all 43 original options, including separate political paths and group picks. |
| Vanilla | 28–63 | Start with the base game and select any combination of 12 focus-tree DLCs. |
| Millennium Dawn | 76 | Modern starts with country or regional trees. |
| Kaiserreich | 96 | Alternate-history starts with focus trees. |
| EU4 / EU5 | 51 | The original shared Europa Universalis pool. |

Choose **Hearts of Iron IV → Vanilla → Select DLC** to match your group's expansion set. Each checkbox lists countries added or updated. Turning off a rework returns a country to its base tree. For example, Romania stays available with or without To the Bitter End. Each country appears once in the vanilla pool. Together for Victory, Death or Dishonor, Waking the Tiger and [Man the Guns](https://store.steampowered.com/news/posts/?appids=394360&enddate=1761051535&feed=steam_community_announcements) are included in the base selection.

The lists are curated snapshots. They include some shared regional trees and omit many releasable or event-only nations. Difficulty tiers are estimates for multiplayer. The picker does not read the host's installed DLC or mod settings.

## Run a draft

1. Enlist each commander and choose 1–10 picks per person. Each commander takes their picks in one block.
2. Toggle **Easy**, **Medium** and **Hard** in any combination. **All** enables all three. Search only changes which entries are visible. Remove unwanted countries with **×** or bring back excluded built-ins with **Restore**.
3. Use **Add country** for a custom country or path. Supply a two-letter flag code. Custom entries stay in the pool across tier changes. Each campaign remembers its own settings until you reload the page.
4. Select **Start draft**. Spin or flick the wheel to fill the order. The last remaining commander is seated automatically. The app selects each winner with a uniform random draw using `crypto.getRandomValues` before animating the wheel.
5. Open numbered dossiers to reveal countries. A Fisher–Yates shuffle assigns one hidden entry to each dossier at the start. Separate paths for the same nation can be drawn by different players.
6. Select any revealed dossier and choose **Declare invalid** to burn that entry and give its owner a replacement. Vetoes stay available after the last pick if there are spare countries.
7. Choose **Complete draft** to see the assignments. **Draft again** keeps the setup and returns all drawn and burned entries.

The speaker button toggles sound effects. The app respects the device's reduced-motion preference, including skipping the wheel animation.

## Screenshots

![Pick order wheel](screenshots/ui2.png)
![Revealed and vetoed dossiers with current assignments](screenshots/ui3.png)
![Final assignments](screenshots/ui4.png)

## Updating countries

Edit [countries.js](countries.js). Each entry uses `name`, a lowercase FlagCDN `code` and a `tier` of `easy`, `medium` or `hard`. Use `customImage` to override the flag. Add a matching PNG under `assets/flags/` for a new built-in code. Historical and fictional nations use modern proxy flags. Custom codes outside the bundled set load from [FlagCDN](https://flagcdn.com/) when online.

Vanilla entries can set `dlc` for a required pack or `upgrade` for an optional rework. The DLC dialog derives its country lists from these fields. Check country eligibility against the tree's country conditions and the starting map when updating.

The lists were checked against HOI4 1.20.2.1, [The Road to 56](https://steamcommunity.com/sharedfiles/filedetails/?id=820260968) for 1.20, [Millennium Dawn](https://steamcommunity.com/sharedfiles/filedetails/?id=2777392649) 2.0.3 and the [Kaiserreich 1.7.2 focus-tree directory](https://github.com/Kaiserreich/Kaiserreich-HOI4/tree/master/common/national_focus). The [HOI4 DLC catalogue](https://store.steampowered.com/dlc/394360/Hearts_of_Iron_IV/) lists the official packs.

[Flagpedia](https://flagpedia.net/download) provides the public-domain flags. Barlow and Barlow Condensed are bundled under the [SIL Open Font License](assets/fonts/OFL.txt).

## Browser tests

With Chrome installed, run `python -m pip install playwright` and then `python tests/picker.py -v`. The tests open the local page offline and check campaign isolation, DLC changes, flags, responsive rows, validation, vetoes and restart.
