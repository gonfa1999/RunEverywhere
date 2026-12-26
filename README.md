# RunEverywhere

Traza una carrera en cualquier lugar del mundo y mira cómo la corren hasta 40 participantes simulados, cada uno con su ritmo, su fondo y su estrategia.

Web: https://gonfa1999.github.io/RunEverywhere/

## Probarla

Es una web estática, sin compilación ni claves:

```sh
python3 -m http.server 8000   # y abre http://localhost:8000
node --test                   # pruebas del modelo de carrera y de los enlaces
```

## Archivos

- `index.html`: página y estilos.
- `app.js`: mapa, recorrido, participantes y animación.
- `sim.js`: modelo de carrera (cansancio, cuestas y estrategias), sin dependencias de la página.
- `share.js`: guarda una carrera en el enlace y valida la que llega en uno.

## Servicios externos

| Para qué | Servicio | Límites |
| --- | --- | --- |
| Mapa | [OpenFreeMap](https://openfreemap.org) | Sin clave |
| Rutas a pie | [FOSSGIS/OSRM](https://routing.openstreetmap.de/about.html) | 1 petición por segundo, sin uso intensivo |
| Altitud | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Sin clave |
| Buscador | [Photon](https://photon.komoot.io), con [Open-Meteo](https://open-meteo.com) de reserva | Uso razonable; Open-Meteo, no comercial |

Son servicios gratuitos pensados para poco tráfico. Si la web crece, habrá que contratar o alojar las rutas y el buscador.
