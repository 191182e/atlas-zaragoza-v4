# Atlas térmico de Zaragoza — versión 4.0 preliminar
**Autora de la página web y responsable del proyecto: Olena Koval.**
29/12/2026. Contexto académico: Máster en Ordenación y Gestión del Territorio y del Medio Ambiente, Universidad de Zaragoza. Proyecto independiente, no publicación institucional. **NO PUBLICAR TODAVÍA.** V3 no modificada.

## Cómo abrir V4 en tu propio ordenador (gratuito)
1. Descomprime este archivo. Se mantienen las carpetas `docs`, `src` y `scripts`.
2. Instala Python 3 si no lo tienes; abre la carpeta descomprimida en el Explorador de Windows y escribe `cmd` en la barra de dirección.
3. Ejecuta `py -m http.server 8000 --bind 127.0.0.1 --directory docs` (si tu equipo usa `python`, sustituye `py` por `python`).
4. Abre http://localhost:8000/ en el navegador. No abras index.html mediante doble clic: el visor necesita peticiones HTTP a sus propios archivos.
5. Para cerrar, pulsa Ctrl+C en la terminal. La cartografía ambiental y socioeconómica funciona desde los archivos locales. El fondo OSM y el visor externo de UNIZAR requieren Internet y disponibilidad de esos servicios.

No hace falta instalar Node.js para ver la compilación ya incluida. Para editar el código, consulta la sección Edición y compilación.

## Qué añade V4 a V3
- Autoría en la portada, pie, metodología y metadatos HTML.
- Capas ambientales originales de Copernicus, sin reprocesamiento, y nuevas capas socioeconómicas en el mismo visor EPSG:25830, con opacidad, leyenda, consulta y exportación.
- ISV de Zaragoza 2024: 2.607 manzanas recortadas válidas; 2.433 con valor y 174 sin dato utilizable. Fuente municipal, no resultado de vulnerabilidad térmica propio.
- Nueve indicadores oficiales de INE 2024, 502 secciones. **Solo revisión privada**, con activación explícita de la capa/gráfico provisional. El dato estadístico es real, la unión cartográfica temporal es provisional. No imputar población a píxeles o áreas recortadas.
- Archivos GeoPackage, GeoJSON, CSV, catálogos, documentación y controles. Ver `docs/social/LEEME.md`. El padrón de grupos de edad no se incluye en el portal por problemas de calidad y anonimización pendientes, aunque los códigos de manzanas coinciden.
- Los originales Copernicus e INE, el padrón municipal y la descarga de ISV se conservan aparte en la Biblioteca. Esta copia contiene derivados y código para la web, no sustituye al respaldo científico completo.
- No se añaden temperaturas, LCZ ni GHS-POP ficticios. El modo demostración V3 sigue siendo opcional, separado y rotulado como sintético; no es resultado científico.

## Revisión antes de publicación
- Confirmar seccionado INE 2024/2025 y revisar grupos de edad municipales con el organismo.
- Obtener LCZ original, rásteres térmicos UNIZAR 2026 y permisos de reutilización; obtener GHS-POP R2023A proyección 2025 a 100 m.
- Validar alineación térmica, métodos, licencias y anonimización; retirar datos provisionales o sustituirlos por datos confirmados.
- Solo entonces preparar la copia pública, retirar aviso de revisión y noindex, subir la carpeta `docs` a `atlas-zaragoza-v4` (Public) desde la raíz y activar GitHub Pages: Settings → Pages → Deploy from a branch → main → /docs. Conservar anteriores.
- URL futura: https://191182e.github.io/atlas-zaragoza-v4/ . Este ZIP no publica nada y la dirección no está confirmada activa. El texto noindex es un aviso para buscadores, **no es una protección de acceso**.

## Funciones heredadas de la versión 3

- Mapa de fondo OpenStreetMap activable, reproyectado para el visor ETRS89 / UTM 30N. Requiere conexión a internet; la atribución se mantiene visible.
- Mis capas de investigación: carga local de CSV o XLSX (primera hoja, máximo 256 columnas, coordenadas X/Y o lon/lat), GeoJSON en EPSG:4326 y GeoTIFF numérico norte-arriba de una banda en EPSG:25830. Selecciona el sistema de coordenadas correcto para tablas. Se conserva el cero como valor válido y se excluye NoData del análisis raster. Se muestran los elementos que intersectan el ámbito y se recorta únicamente el dibujo; no se modifican archivos originales.
- Límite de 20 MB por archivo, 50.000 elementos o 4 millones de píxeles por ráster, ocho capas locales por sesión. Para SHP/GPKG, exporta a GeoJSON WGS84 en QGIS/ArcGIS Pro. Para rásteres de otras proyecciones, reproyecta previamente con software GIS, preservando el significado de las variables.
- Control de opacidad, consulta de atributos y exportación PNG de capas sin fondo OSM. Exportación de gráficos a CSV/PNG. Cuatro gráficos de datos reales Copernicus; las capas propias muestran histogramas y estadísticas descriptivas. Los datos importados no se validan científicamente de forma automática. Los rásteres se analizan por centros de píxel dentro del rectángulo; las estadísticas vectoriales no ponderan por área.
- La demostración sintética se activa voluntariamente; no es un resultado ni una fuente del TFM.
- Los datos térmicos originales de UNIZAR siguen pendientes de autorización/entrega; no hay correlaciones térmicas reales. El visor original está vinculado y atribuido.
- Al importar una capa no se envía el archivo a internet. Las capas importadas se mantienen al navegar entre secciones, pero se pierden al recargar. Mi espacio local (IndexedDB) permite guardar archivos de trabajo en ese navegador; GitHub Pages no aporta cuentas, almacenamiento compartido ni servidor.

## Datos científicos

- TCD 2024, 10 m: 2.340.900 píxeles válidos (0 % se distingue de NoData).
- Urban Atlas 2021 ES005L2 V01_R01: 6.943 polígonos recortados.
- EPSG:25830, Xmin 668200, Xmax 683500, Ymin 4605300, Ymax 4620600; 234,09 km².
- 23.409 celdas geométricas de 100 m, provisional hasta conseguir los GeoTIFF térmicos de UNIZAR.
- Visor térmico original UNIZAR enlazado, con sus fuentes. No se incluyen los GeoTIFF de UNIZAR.
- Las fuentes, metadatos, manuales y validación se mantienen en el catálogo, con atribución a Copernicus CLMS / EEA, financiación de la Unión Europea y metodología de elaboración propia.

Los GeoTIFF, GeoPackage, CSV, XML, PDF, SLD y archivos web derivados están en `docs/copernicus/`. El código de procesamiento GIS está en `scripts/process-copernicus.py` (requiere Python, GDAL, NumPy y Pillow; recibe tres parámetros: carpeta de originales, carpeta de resultados científicos y carpeta de productos web). Los originales se conservan aparte.

## Edición y compilación

`src/Atlas.tsx` contiene la navegación, el visor original de UNIZAR, gráficos, importaciones y el espacio local; `src/copernicus.tsx` contiene el mapa y las nuevas referencias; `src/styles.css` contiene el diseño.

Con Node.js instalado, abre una terminal en la raíz y ejecuta:
```sh
npm install
npm run build
```
Esto recompila `docs/assets/atlas.js` y `docs/assets/atlas.css`. Los datos en `docs/copernicus` se conservan. Para probar en local, sirve `docs` con un servidor HTTP (no abriendo directamente index.html). Al publicar posteriormente solo `docs` a GitHub Pages, no hará falta ejecutar estos comandos; no publicar todavía esta revisión.

## Límites de la versión gratuita estática

GitHub Pages no ejecuta el backend de ChatGPT Sites. `Mi espacio local` conserva su almacenamiento IndexedDB en el navegador; los archivos no se sincronizan entre diferentes dispositivos ni repositorios. No hay cuentas multiusuario ni espacio compartido en servidor. La versión hospedada en ChatGPT es independiente. Las capas Copernicus y sus descargas sí son autónomas y el visor térmico original sigue dependiendo de UNIZAR.

## Referencias

- https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8
- https://doi.org/10.2909/05ae1ee1-e550-4e66-b74d-4926322d981a
- https://land.copernicus.eu/en/data-policy
- https://grupoclima.unizar.es/ICUzgz2026/
