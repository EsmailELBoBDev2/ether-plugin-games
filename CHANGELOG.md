## 1.1.3

- Searching for a game's link or id finds that game: a Wikidata link (`wikidata.org/wiki/Q…` or `/entity/Q…`), a bare Wikidata id (`Q…`, every platform the game is on), a Homebrew Hub link (`hh.gbdev.io/game/…`), or the plugin's own ids (`wikidata-<platform>-Q…`, `homebrew-…`, `rom-…`, `platform-…`). Only games already in your library are found; the search makes no requests.

## 1.1.2

- Covers are added when only IGDB or only RAWG has keys. 1.1.1 waited for keys to be saved for both.

## 1.1.1

- Turning on IGDB or RAWG, or changing their keys, now adds covers and descriptions to games already in your library within about 15 minutes. Before, Wikidata titles kept the platform image until the weekly refresh.
