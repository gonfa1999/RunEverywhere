# RunEverywhere

Traza una carrera en cualquier lugar del mundo y mira cómo la corren entre 100 y 500 corredores simulados, cada uno con su ritmo, su fondo y su estrategia. Incluye las cinco maratones con más llegados en 2026: Nueva York, Londres, París, Chicago y Berlín. Está en español y en inglés, con modo claro y oscuro.

Web: https://gonfa1999.github.io/RunEverywhere/

## Probarla

Es una web estática, sin compilación ni claves:

```sh
python3 -m http.server 8000   # y abre http://localhost:8000
node --test                   # pruebas del modelo de carrera y de los enlaces
```

Antes de subir cambios en un `.js` o `.css`, ejecuta `node version.js`. Cambia la versión con la que las páginas piden sus archivos, para que ningún navegador use uno antiguo de su caché.

## Archivos

- `index.html` y `home.js`: portada, con una carrera de ejemplo en marcha.
- `carrera.html` y `app.js`: la herramienta (mapa, recorrido, participantes y animación).
- `sobre.html` y `chart.js`: explicación de la página y gráfico de estrategias.
- `site.css` y `site.js`: colores, modo oscuro, menú superior, idioma y compartir.
- `motion.js` y `wind.js`: animaciones comunes y rachas de viento sobre el mapa. Con «reducir movimiento» activado en el sistema no se mueve nada.
- `i18n.js`: textos en español e inglés. Los de «Sobre la página» están en `sobre.html`.
- `course.js`: distancias, zonas de ritmo y carácter del recorrido.
- `weather.js`: calor, viento y avituallamientos. El día de referencia (10 °C, sin viento, agua cada 5 km) no cambia ningún resultado, y así los enlaces antiguos dan lo mismo.
- `gpx.js`: lee un GPX y lo reduce a un trazado de hasta 500 puntos que cabe en el enlace.
- `racemap.js`: capas del mapa que comparten la portada y la herramienta.
- `marathons.js`: trazados y altitudes de las cinco maratones.
- `field.js`: sorteo del pelotón a partir de una semilla.
- `sim.js`: modelo de carrera (cansancio, cuestas y estrategias), sin dependencias de la página.
- `share.js`: guarda una carrera en el enlace y valida la que llega en uno.

## Servicios externos

| Para qué | Servicio | Límites |
| --- | --- | --- |
| Mapa | [OpenFreeMap](https://openfreemap.org) | Sin clave |
| Satélite | [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Uso no comercial, con cuenta gratuita de desarrollador de ArcGIS |
| Rutas a pie | [FOSSGIS/OSRM](https://routing.openstreetmap.de/about.html) | 1 petición por segundo, sin uso intensivo |
| Altitud | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Sin clave |
| Buscador | [Photon](https://photon.komoot.io), con [Open-Meteo](https://open-meteo.com) de reserva | Uso razonable; Open-Meteo, no comercial |

Son servicios gratuitos pensados para poco tráfico. Si la web crece, habrá que contratar o alojar las rutas y el buscador.

## Fuentes del clima

- Calor: índice WBGT simplificado de la oficina meteorológica australiana. La pérdida de ritmo se ajusta a [Ely y otros (2007)](https://experts.umn.edu/en/publications/impact-of-weather-on-marathon-running-performance/) y [El Helou y otros (2012)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3359364).
- Viento: [da Silva y otros (2022)](https://pubmed.ncbi.nlm.nih.gov/35834628/), un 6,13 % más de gasto por cada 1 % del peso en contra. Que a la altura del corredor llegue la mitad del viento, y que empujar ayude la mitad de lo que frena, son aproximaciones propias.
- Sudor: ajustado a las tablas para [18 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl2) y [28 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl3). El umbral del 2 % y su relación con el calor salen de [Kenefick](https://www.gssiweb.org/sports-science-exchange/article/sse-152-hydration-and-aerobic-performance-impact-of-environment). Lo que frena cada 1 % de más y el efecto de los hidratos son estimaciones propias.

## Datos de las maratones

Los trazados siguen las calles de los recorridos, pero no son oficiales. La distancia se ajusta a 42,195 km.

- Nueva York, Londres, Chicago y Berlín: [marathon-majors](https://github.com/jojomango/marathon-majors), sobre datos de © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL 1.0. Altitudes de USGS 3DEP y Copernicus EU-DEM (© Unión Europea).
- París: calculado con las rutas a pie de OpenStreetMap, con la misma licencia. Altitudes de Terrain Tiles.
- Llegados en 2026: [Marathon Handbook](https://marathonhandbook.com/2026-running-year-in-review/) y, para París, [marathons.com](https://www.marathons.com/fr/divers/marathon-de-paris-2026-notre-recit-au-coeur-du-peloton-avec-57-464-finishers_6jo1).
