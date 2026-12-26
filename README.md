# RunEverywhere

Español | [English](README.en.md)

Diseña una carrera a pie en cualquier lugar del mundo y mira cómo la corren cientos de participantes simulados, cada uno con su ritmo, su fondo y su estrategia.

Web: https://gonfa1999.github.io/RunEverywhere/

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/portada-dark.webp">
  <img src="docs/portada-light.webp" alt="Portada de RunEverywhere, con el recorrido de la maratón de Berlín y los corredores en marcha">
</picture>

## Contenido

- [Qué puedes hacer](#qué-puedes-hacer)
- [Cómo funciona la simulación](#cómo-funciona-la-simulación)
- [Ejecutarla en local](#ejecutarla-en-local)
- [Estructura del código](#estructura-del-código)
- [Servicios externos](#servicios-externos)
- [Privacidad](#privacidad)
- [Límites](#límites)
- [Fuentes y créditos](#fuentes-y-créditos)
- [Licencia](#licencia)

## Qué puedes hacer

- **Elegir el recorrido.** Corre una de las cinco maratones con más llegados en 2026 (Nueva York, Londres, París, Chicago y Berlín), traza la tuya sobre el mapa o importa un GPX.
- **Reunir a los corredores.** Entre 100 y 500, de populares a élite. El dorsal 1 eres tú, y puedes cambiar el ritmo, el fondo y la estrategia de cualquiera.
- **Medirte con los mejores.** Diez atletas reales, como Usain Bolt, Faith Kipyegon o Eliud Kipchoge, corren según sus marcas personales.
- **Decidir el clima.** Temperatura, humedad, viento y avituallamientos, con el efecto de cada uno sobre tu tiempo.
- **Seguir la carrera.** Clasificación en directo, perfil de altitud, zonas de ritmo y velocidad de hasta 3600×.
- **Compartirla.** El enlace contiene la carrera completa, y quien lo abre ve el mismo resultado en la primera salida.

Funciona en ordenador y en móvil, en español y en inglés, con modo claro y oscuro y mapa o satélite.

| Carrera en marcha | Clima |
| --- | --- |
| ![Clasificación en directo de la maratón de Nueva York en modo oscuro](docs/carrera.webp) | ![Ajustes de temperatura, humedad, viento y avituallamientos](docs/clima.webp) |

## Cómo funciona la simulación

Cada corredor tiene un ritmo de referencia, el que aguanta en 10 km llanos, y una reserva de energía que se agota justo en la meta si reparte bien el esfuerzo. El modelo avanza en pasos cortos y en cada uno calcula la velocidad y el gasto.

| Factor | Qué hace |
| --- | --- |
| Distancia | El ritmo cae al alargar la carrera, según la fórmula de Riegel y el fondo de cada corredor. |
| Esfuerzo | Ir un 10 % más rápido gasta la reserva un 60 % más deprisa, así que salir a tope se paga. |
| Cuestas | Coste de subir y bajar según Minetti y otros (2002). En bajada se aprovecha solo la mitad de la ventaja. |
| Calor | Frena a partir de unos 10 °C, y más cuanto más tiempo se pasa corriendo. |
| Viento | Se compara con el rumbo de cada tramo: de cara frena más de lo que ayuda de espaldas. |
| Agua e hidratos | Se bebe en cada avituallamiento. Con calor, perder más de un 2 % del peso frena. |
| Azar | Una forma del día distinta para cada corredor, fijada por una semilla para poder repetir la carrera. |

La página [Sobre la página](https://gonfa1999.github.io/RunEverywhere/sobre.html) lo explica con gráficos.

## Ejecutarla en local

Es una web estática: no hay que compilar, instalar dependencias ni conseguir claves. Hace falta conexión para cargar el mapa y calcular las rutas.

```sh
git clone https://github.com/gonfa1999/RunEverywhere.git
cd RunEverywhere
python3 -m http.server 8000
```

Después abre http://localhost:8000.

Las pruebas usan solo Node.js y cubren el modelo de carrera, los enlaces, los GPX y las traducciones:

```sh
node --test
```

### Publicar cambios

GitHub Pages publica la rama `main`. Si has cambiado algún `.js` o `.css`, ejecuta esto antes de subirlo:

```sh
node version.js
```

Actualiza la versión con la que las páginas piden sus archivos. Sin ese paso, un navegador puede mezclar la página nueva con un archivo antiguo de su caché. Las pruebas avisan si se te olvida.

## Estructura del código

JavaScript sin framework. El mapa usa [MapLibre GL JS](https://maplibre.org). Los módulos del modelo no dependen de la página, y por eso se pueden probar con Node.

**Páginas**

| Archivos | Contenido |
| --- | --- |
| `index.html`, `home.js` | Portada, con una carrera de ejemplo en marcha |
| `carrera.html`, `app.js` | La herramienta: mapa, recorrido, clima, corredores y clasificación |
| `sobre.html`, `chart.js` | Explicación de la web y gráfico de estrategias |

**Modelo y datos**

| Archivo | Contenido |
| --- | --- |
| `sim.js` | Modelo de carrera: cansancio, cuestas y estrategias |
| `weather.js` | Calor, viento y avituallamientos |
| `course.js` | Distancias, zonas de ritmo y carácter del recorrido |
| `field.js` | Sorteo de los corredores a partir de una semilla |
| `stars.js` | Corredores especiales y sus marcas |
| `gpx.js` | Lee un GPX y lo reduce a un trazado que cabe en un enlace |
| `share.js` | Guarda una carrera en el enlace y valida la que llega en uno |
| `marathons.js` | Trazados y altitudes de las cinco maratones |

**Interfaz**

| Archivo | Contenido |
| --- | --- |
| `site.css`, `site.js` | Colores, modo oscuro, menú, idioma y botón de compartir |
| `i18n.js` | Textos en español e inglés. Los párrafos de la portada y de «Sobre la página» están en su HTML |
| `racemap.js` | Capas del mapa que comparten la portada y la herramienta |
| `motion.js`, `wind.js` | Animaciones y rachas de viento. Respetan «reducir movimiento» |

Dos cambios alteran las carreras ya compartidas: modificar el sorteo de `field.js` y modificar los resultados de `sim.js`, `weather.js` o `stars.js`. El día de referencia (10 °C, 50 % de humedad, sin viento y agua cada 5 km) debe dar siempre lo mismo que correr sin clima.

## Servicios externos

| Para qué | Servicio | Límites |
| --- | --- | --- |
| Mapa | [OpenFreeMap](https://openfreemap.org) | Sin clave |
| Satélite | [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Uso no comercial, con cuenta gratuita de desarrollador de ArcGIS |
| Rutas a pie | [FOSSGIS/OSRM](https://routing.openstreetmap.de/about.html) | 1 petición por segundo, sin uso intensivo |
| Altitud | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Sin clave |
| Buscador | [Photon](https://photon.komoot.io), con [Open-Meteo](https://open-meteo.com) de reserva | Uso razonable; Open-Meteo, no comercial |

Son servicios gratuitos pensados para poco tráfico. Si la web crece, habrá que contratar o alojar las rutas y el buscador.

## Privacidad

- No hay cuentas, y la carrera se guarda en tu navegador.
- El GPX se lee en tu navegador y no se sube. Las horas y las pulsaciones se descartan.
- Si compartes una carrera importada, el enlace incluye el trazado completo, también el punto de salida.
- Los servicios de la tabla anterior reciben la zona que miras, los puntos que marcas y lo que buscas.

## Límites

Los tiempos son estimaciones y no sirven para planificar tu salud ni tu entrenamiento. El modelo no cuenta el frío extremo, ir a rebufo, las curvas ni los atascos de la salida, y supone un corredor de 70 kg.

## Fuentes y créditos

### Clima

- Calor: índice WBGT simplificado de la oficina meteorológica australiana. La pérdida de ritmo se ajusta a [Ely y otros (2007)](https://experts.umn.edu/en/publications/impact-of-weather-on-marathon-running-performance/) y [El Helou y otros (2012)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3359364).
- Viento: [da Silva y otros (2022)](https://pubmed.ncbi.nlm.nih.gov/35834628/), un 6,13 % más de gasto por cada 1 % del peso en contra. Que a la altura del corredor llegue la mitad del viento, y que empujar ayude la mitad de lo que frena, son aproximaciones propias.
- Sudor: ajustado a las tablas para [18 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl2) y [28 °C](https://pmc.ncbi.nlm.nih.gov/articles/PMC2492017/table/tbl3). El umbral del 2 % y su relación con el calor salen de [Kenefick](https://www.gssiweb.org/sports-science-exchange/article/sse-152-hydration-and-aerobic-performance-impact-of-environment). Lo que frena cada 1 % de más y el efecto de los hidratos son estimaciones propias.

### Corredores especiales

Marcas personales según sus fichas de Wikipedia, consultadas en diciembre de 2026: [Bolt](https://en.wikipedia.org/wiki/Usain_Bolt), [Rudisha](https://en.wikipedia.org/wiki/David_Rudisha), [Ingebrigtsen](https://en.wikipedia.org/wiki/Jakob_Ingebrigtsen), [Kipyegon](https://en.wikipedia.org/wiki/Faith_Kipyegon), [Cheptegei](https://en.wikipedia.org/wiki/Joshua_Cheptegei), [Bekele](https://en.wikipedia.org/wiki/Kenenisa_Bekele), [Hassan](https://en.wikipedia.org/wiki/Sifan_Hassan), [Radcliffe](https://en.wikipedia.org/wiki/Paula_Radcliffe), [Kipchoge](https://en.wikipedia.org/wiki/Eliud_Kipchoge) y [Sawe](https://en.wikipedia.org/wiki/Sabastian_Sawe). Los 800 m de Bolt son de un [entrenamiento de 2021](https://www.jamaicaobserver.com/2021/07/06/usain-bolt-training-for-800-metre-race). Los tiempos fuera del rango de sus marcas son estimaciones propias. El proyecto no tiene relación con los atletas.

### Maratones

Los trazados siguen las calles de los recorridos, pero no son oficiales. La distancia se ajusta a 42,195 km.

- Nueva York, Londres, Chicago y Berlín: [marathon-majors](https://github.com/jojomango/marathon-majors), sobre datos de © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL 1.0. Altitudes de USGS 3DEP y Copernicus EU-DEM (© Unión Europea).
- París: calculado con las rutas a pie de OpenStreetMap, con la misma licencia. Altitudes de Terrain Tiles.
- Llegados en 2026: [Marathon Handbook](https://marathonhandbook.com/2026-running-year-in-review/) y, para París, [marathons.com](https://www.marathons.com/fr/divers/marathon-de-paris-2026-notre-recit-au-coeur-du-peloton-avec-57-464-finishers_6jo1).

### Mapas

Mapa y capturas: © [OpenMapTiles](https://openmaptiles.org) y colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), servido por OpenFreeMap. Imágenes de satélite de Esri, Maxar, Earthstar Geographics y la comunidad de usuarios SIG.

## Licencia

El código se publica con la [licencia MIT](LICENSE). No cubre los trazados de `marathons.js`, que salen de OpenStreetMap y siguen bajo la [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), ni los servicios externos, que tienen sus propias condiciones.
