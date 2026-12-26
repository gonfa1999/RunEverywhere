# RunEverywhere

[Español](README.md) | English

Design a running race anywhere in the world and watch hundreds of simulated runners take it on, each with their own pace, stamina and strategy.

Website: https://gonfa1999.github.io/RunEverywhere/

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/home-dark.webp">
  <img src="docs/home-light.webp" alt="RunEverywhere home page, showing the Berlin Marathon course with the race under way">
</picture>

## Contents

- [What you can do](#what-you-can-do)
- [How the simulation works](#how-the-simulation-works)
- [Running it locally](#running-it-locally)
- [Code structure](#code-structure)
- [External services](#external-services)
- [Privacy](#privacy)
- [Limits](#limits)
- [Sources and credits](#sources-and-credits)
- [License](#license)

## What you can do

- **Choose the course.** Run one of the five marathons with the most finishers in 2026 (New York, London, Paris, Chicago and Berlin), draw your own on the map or import a GPX file.
- **Gather the runners.** From 100 to 500, from recreational to elite. Bib 1 is you, and you can change anyone's pace, stamina and strategy.
- **Take on the best.** Ten real athletes, such as Usain Bolt, Faith Kipyegon and Eliud Kipchoge, run according to their personal bests.
- **Set the weather.** Temperature, humidity, wind and aid stations, with the effect of each one on your time.
- **Follow the race.** Live standings, elevation profile, pace zones and speeds of up to 3600×.
- **Share it.** The link contains the whole race, and whoever opens it sees the same result the first time it is run.

It works on computers and phones, in English and Spanish, with light and dark modes and a map or satellite view.

| Race under way | Weather |
| --- | --- |
| ![Live standings of the New York City Marathon in dark mode](docs/race.webp) | ![Temperature, humidity, wind and aid station settings](docs/weather.webp) |

## How the simulation works

Every runner has a reference pace, the one they can hold over a flat 10 km, and an energy reserve that runs out right at the finish if they spend it well. The model moves in short steps and works out speed and energy cost at each one.

| Factor | What it does |
| --- | --- |
| Distance | Pace drops as the race gets longer, following Riegel's formula and each runner's stamina. |
| Effort | Running 10% faster drains the reserve 60% faster, so a fast start costs you. |
| Hills | Cost of climbing and descending from Minetti et al. (2002). Only half of the downhill advantage counts. |
| Heat | Slows runners down above roughly 10 °C, and more so the longer they are out there. |
| Wind | Compared with the direction of each stretch: a headwind costs more than a tailwind gives back. |
| Water and carbohydrates | Runners drink at each aid station. In the heat, losing more than 2% of body weight slows them down. |
| Chance | Each runner gets a different form on the day, set by a seed so the race can be repeated. |

The [About page](https://gonfa1999.github.io/RunEverywhere/sobre.html) explains it with charts.

## Running it locally

This is a static site: there is nothing to build or install, and no keys to obtain. You need a connection to load the map and work out routes.

```sh
git clone https://github.com/gonfa1999/RunEverywhere.git
cd RunEverywhere
python3 -m http.server 8000
```

Then open http://localhost:8000.

The tests need only Node.js and cover the race model, links, GPX files and translations:

```sh
node --test
```

### Publishing changes

GitHub Pages publishes the `main` branch. If you changed a `.js` or `.css` file, run this before pushing:

```sh
node version.js
```

It updates the version that the pages use to request their files. Without it, a browser can mix a new page with an old file from its cache. The tests warn you if you forget.

## Code structure

JavaScript without a framework. The map uses [MapLibre GL JS](https://maplibre.org). The model's modules do not depend on the page, so they can be tested with Node. Code comments are in Spanish.

**Pages**

| Files | Contents |
| --- | --- |
| `index.html`, `home.js` | Home page, with a sample race under way |
| `carrera.html`, `app.js` | The tool: map, course, weather, runners and standings |
| `sobre.html`, `chart.js` | About page and strategy chart |

**Model and data**

| File | Contents |
| --- | --- |
| `sim.js` | Race model: fatigue, hills and strategies |
| `weather.js` | Heat, wind and aid stations |
| `course.js` | Distances, pace zones and course character |
| `field.js` | Draws the runners from a seed |
| `stars.js` | Special runners and their personal bests |
| `gpx.js` | Reads a GPX file and reduces it to a course that fits in a link |
| `share.js` | Stores a race in a link and validates incoming ones |
| `marathons.js` | Courses and elevations of the five marathons |

**Interface**

| File | Contents |
| --- | --- |
| `site.css`, `site.js` | Colours, dark mode, menu, language and share button |
| `i18n.js` | Interface text in Spanish and English. The home and About paragraphs are in their HTML files |
| `racemap.js` | Map layers shared by the home page and the tool |
| `motion.js`, `wind.js` | Animations and wind streaks. They respect the "reduce motion" setting |

Two kinds of change alter races that have already been shared: changing the draw in `field.js`, and changing the results of `sim.js`, `weather.js` or `stars.js`. The reference day (10 °C, 50% humidity, no wind and water every 5 km) must always give the same result as running without weather.

## External services

| Purpose | Service | Limits |
| --- | --- | --- |
| Map | [OpenFreeMap](https://openfreemap.org) | No key |
| Satellite | [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Non-commercial use, with a free ArcGIS developer account |
| Walking routes | [FOSSGIS/OSRM](https://routing.openstreetmap.de/about.html) | 1 request per second, no heavy use |
| Elevation | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | No key |
| Search | [Photon](https://photon.komoot.io), with [Open-Meteo](https://open-meteo.com) as a fallback | Fair use; Open-Meteo is non-commercial |

These are free services meant for light traffic. If the site grows, routing and search will need a paid plan or self-hosting.

## Privacy

- There are no accounts, and your race is saved in your browser.
- GPX files are read in your browser and never uploaded. Times and heart rate are discarded.
- If you share an imported race, the link includes the full course, starting point included.
- The services in the table above receive the area you view, the points you mark and what you search for.

## Limits

Times are estimates and should not be used to plan your health or training. The model ignores extreme cold, drafting, corners and congestion at the start, and assumes a 70 kg runner.

## Sources and credits

### Weather

- Heat: the Australian Bureau of Meteorology's simplified WBGT index. The loss of pace is fitted to [Ely et al. (2007)](https://experts.umn.edu/en/publications/impact-of-weather-on-marathon-running-performance/) and [El Helou et al. (2012)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3359364).
- Wind: [da Silva et al. (2022)](https://pubmed.ncbi.nlm.nih.gov/35834628/), 6.13% more energy for every 1% of body weight pushing against the runner. That half of the wind reaches runner height, and that a push helps half as much as drag costs, are this project's own approximations.
- Sweat: fitted to the tables for [18 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl2) and [28 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl3). The 2% threshold and its link to heat come from [Kenefick](https://www.gssiweb.org/sports-science-exchange/article/sse-152-hydration-and-aerobic-performance-impact-of-environment). The cost of each further 1% and the effect of carbohydrates are this project's own estimates.

### Special runners

Personal bests from their Wikipedia pages, checked in December 2026: [Bolt](https://en.wikipedia.org/wiki/Usain_Bolt), [Rudisha](https://en.wikipedia.org/wiki/David_Rudisha), [Ingebrigtsen](https://en.wikipedia.org/wiki/Jakob_Ingebrigtsen), [Kipyegon](https://en.wikipedia.org/wiki/Faith_Kipyegon), [Cheptegei](https://en.wikipedia.org/wiki/Joshua_Cheptegei), [Bekele](https://en.wikipedia.org/wiki/Kenenisa_Bekele), [Hassan](https://en.wikipedia.org/wiki/Sifan_Hassan), [Radcliffe](https://en.wikipedia.org/wiki/Paula_Radcliffe), [Kipchoge](https://en.wikipedia.org/wiki/Eliud_Kipchoge) and [Sawe](https://en.wikipedia.org/wiki/Sabastian_Sawe). Bolt's 800 m comes from a [2021 training session](https://www.jamaicaobserver.com/2021/07/06/usain-bolt-training-for-800-metre-race). Times outside the range of their personal bests are this project's own estimates. The project has no link to the athletes.

### Marathons

The courses follow the real streets but are not official. The distance is adjusted to 42.195 km.

- New York, London, Chicago and Berlin: [marathon-majors](https://github.com/jojomango/marathon-majors), based on data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL 1.0 license. Elevation from USGS 3DEP and Copernicus EU-DEM (© European Union).
- Paris: calculated with OpenStreetMap walking routes, under the same license. Elevation from Terrain Tiles.
- Finishers in 2026: [Marathon Handbook](https://marathonhandbook.com/2026-running-year-in-review/) and, for Paris, [marathons.com](https://www.marathons.com/fr/divers/marathon-de-paris-2026-notre-recit-au-coeur-du-peloton-avec-57-464-finishers_6jo1).

### Maps

Map and screenshots: © [OpenMapTiles](https://openmaptiles.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, served by OpenFreeMap. Satellite imagery from Esri, Maxar, Earthstar Geographics and the GIS user community.

## License

The code is released under the [MIT license](LICENSE). It does not cover the course data in `marathons.js`, which comes from OpenStreetMap and stays under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), or the external services, which have their own terms.
