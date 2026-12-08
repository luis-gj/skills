---
name: camino-santiago-perfil
description: Crea una página interactiva con el perfil de altitud continuo de cualquier tramo de un Camino de Santiago (Francés, Portugués, Norte, Primitivo, Inglés, Vía de la Plata, etc.) a partir de Gronze.com, con las etapas, todas las poblaciones, distancias, subida y bajada, y zoom por etapa. Úsala siempre que alguien pida el perfil, la altimetría, el desnivel, un gráfico de etapas o la lista de poblaciones y distancias de un Camino de Santiago o de un tramo (por ejemplo "de Burgos a Sarria" o "las etapas desde Ferrol"), aunque no mencione Gronze, y también cuando quiera ver dónde están las subidas duras para repartir las etapas de un viaje. Also use it for English requests about a Camino de Santiago elevation profile or stage chart.
---

# Perfil de un Camino de Santiago con datos de Gronze

Produce una página (artefacto publicable o archivo HTML) con:
- el perfil de altitud continuo del tramo, con las etapas sombreadas y las poblaciones marcadas;
- botones para ampliar cada etapa y lectura de km y altitud al pasar el cursor o el dedo;
- tablas de etapas (km, acumulado, subida, bajada, duración, dificultad) y de poblaciones (km en la etapa, acumulado, altitud aproximada, distancia a la siguiente);
- opcionalmente, paradas extra marcadas en amarillo (por ejemplo, si el plan del usuario parte etapas).

El diseño ya está hecho en `assets/template.html`; tu trabajo es conseguir buenos datos, escribir un titular que diga algo y comprobar que la página se ve bien.

## Por qué funciona así

Gronze responde 403 a cualquier petición hecha fuera de un navegador (curl, WebFetch, Python). Por eso los datos se leen **desde una pestaña abierta en gronze.com**, con `fetch` del mismo origen, usando la herramienta de JavaScript del navegador (el navegador integrado `mcp__Claude_Browser__javascript_tool`, o `javascript_tool` de Claude in Chrome). Gronze no publica las altitudes como números: el script lee el gráfico SVG de desnivel de cada etapa, calibra los ejes con sus rótulos y muestrea la línea. El resultado es fiable a unos ±10 m, y hay que decirlo así en la respuesta.

## Pasos

### 1. Concretar el tramo

Necesitas tres datos: el Camino (su ruta en Gronze, por ejemplo `camino-frances` o `camino-ingles`), la población de inicio y la de final.
- Inicio y final tienen que ser **inicio o final de una etapa de Gronze**. Si el usuario da una población intermedia, el script falla y lista los inicios y finales válidos. Elige entonces las etapas que la contienen y díselo al usuario.
- Si no sabes la ruta del Camino, ejecuta `await gronzeCaminos()` (paso 3), que devuelve la lista de Caminos con su ruta.
- **Variantes:** Gronze marca las alternativas con letra (21A/21B, 28A/28B). Por defecto se toma la etapa sin letra o la A. Si el usuario quiere otra, pásala en `prefer` (por ejemplo, `['21B','22B']` para ir por Villar de Mazarife). Menciona en la respuesta las variantes que no se tomaron: el script las devuelve en `alternatives`. Ojo: a veces la letra marca un ramal y no una variante (en el Inglés, 1F/2F/3F salen de Ferrol y 1C/2C de A Coruña); el script solo lista como variante la que empieza o acaba donde la elegida.
- **Paradas extra:** si en la conversación hay un plan que parte etapas (por ejemplo, dormir en Neda o en Presedo), anota esas poblaciones para marcarlas en el paso 5.

No preguntes lo que puedas deducir. Pregunta solo si el Camino o el tramo son ambiguos de verdad.

### 2. Abrir Gronze en el navegador

Abre `https://www.gronze.com/<ruta-del-camino>` en una pestaña. Si aparece el aviso de cookies, pulsa **Rechazar**. Todo lo demás se hace desde esa pestaña.

### 3. Extraer los datos

Lee `scripts/gronze_extract.js` y pásalo **entero** a la herramienta de JavaScript del navegador, en esa pestaña, añadiendo al final la llamada:

```js
gronzeParaArchivo(await gronzeProfile({camino: 'camino-frances', from: 'Burgos', to: 'Sarria'}))
```

El script recorre las etapas de una en una (unas 3 peticiones por etapa, para no cargar a Gronze); con 15 etapas tarda alrededor de un minuto. `gronzeParaArchivo` devuelve el resultado como objeto con un campo de relleno (`zz_relleno`) para que sea lo bastante largo como para que la herramienta lo **guarde en un archivo** en vez de volcarlo en la conversación: el resultado dirá algo como "Full output saved to: <ruta>". Así nadie tiene que copiar miles de altitudes a mano.
- Si lanza un error, el mensaje dice qué falta y qué poblaciones son válidas. Corrige y repite. Las funciones quedan en la página (`window`) hasta que la pestaña navegue a otra página, así que para repetir basta con enviar la última línea; si da "is not defined", vuelve a pasar el archivo entero.
- Para depurar sin guardar nada, llama a `gronzeProfile(...)` sin `gronzeParaArchivo` y devuelve solo un resumen (por ejemplo, etapas y `warnings`).

### 4. Guardar los datos

Copia el archivo que guardó la herramienta a la carpeta de trabajo como `datos.json` (o usa su ruta directamente). `build_page.py` lo entiende tal cual: busca dentro el objeto con `stages` e ignora el envoltorio, el relleno y el texto de alrededor. Si en algún entorno el resultado vuelve en línea en lugar de en un archivo, guarda ese texto completo y sin tocar como `datos.json`; el paso 6 comprueba cuántas altitudes tiene cada etapa y avisa si falta algo.

### 5. Leer el resumen y escribir el titular

Ejecuta el script de construcción solo con los datos; no genera nada, imprime un resumen por etapa (km, acumulado, subida/bajada, altitud de inicio/mínima/máxima/final, duración, dificultad), el punto más alto, los totales, las variantes y los avisos:

```bash
python3 <ruta-de-la-skill>/scripts/build_page.py datos.json
```

Lee los avisos: "calibración dudosa" o "el gráfico cubre X km" indican que el perfil de esa etapa puede estar mal, y hay que decírselo al usuario. Con el resumen, busca la conclusión: dónde está el punto más alto, qué etapa sube más, cuál es la más larga, si hay una bajada fuerte, qué parte es llana. Luego crea `pagina.json`:

```json
{
  "title": "Perfil Camino Inglés",
  "h1": "El Camino Inglés solo sube de verdad una vez: de Betanzos a Bruma",
  "lead": "Las dos primeras etapas van junto a las rías con repechos cortos; la tercera sube de casi el nivel del mar a más de 450 m, y desde ahí se baja suave hasta Santiago.",
  "stops": ["Neda", "Presedo"],
  "stop_label": "Parada extra propuesta (plan de 7 días)",
  "note": "Las paradas extra son las del plan de viaje de 7 días."
}
```

- `h1` es **la conclusión** que alguien sacaría del perfil, no una etiqueta como "Perfil del Camino". Cada afirmación tiene que salir de los datos.
- `title` es corto (2–4 palabras): sale en la pestaña y en la galería de artefactos.
- `stops`, `stop_label` y `note` son opcionales. `short` (`{"Nombre largo": "Corto"}`) acorta etiquetas del gráfico. Ya se quita solo lo que va entre paréntesis y la segunda mitad de nombres como "Pamplona/Iruña".
- `labels`: con **más de 6 etapas**, la vista de todo el tramo solo marca inicios y finales de etapa y no caben todos los nombres. Pon aquí, **de más a menos importante**, las 8–12 poblaciones que sirven para orientarse: ciudades (León, Astorga), puertos o altos (Foncebadón, O Cebreiro) y alguna población intermedia conocida (Sahagún). Se rotulan en ese orden antes que el resto; las últimas caen primero si la pantalla es estrecha. Pueden ser poblaciones intermedias, no solo finales de etapa.

Ejemplo de tramo largo (Burgos–Sarria, 16 etapas):

```json
{
  "title": "Perfil Burgos–Sarria",
  "h1": "Seis de cada diez kilómetros son Meseta llana: lo duro empieza en Astorga",
  "lead": "De Burgos a Astorga son 10 etapas siempre entre 770 y 940 m. Después se sube a Foncebadón (+576 m), se bajan más de 1.100 m hasta Ponferrada y la etapa más larga y dura, Villafranca–O Cebreiro (27,8 km, +845 m), lleva a Galicia antes de bajar a Sarria.",
  "labels": ["León", "Astorga", "Ponferrada", "O Cebreiro", "Foncebadón", "Sahagún", "Carrión de los Condes", "Castrojeriz", "Frómista", "Villafranca del Bierzo"]
}
```

Los nombres de `stops` y `labels` tienen que escribirse como en Gronze (tildes aparte); si alguno no coincide, el script lo avisa.

### 6. Construir la página

```bash
python3 <ruta-de-la-skill>/scripts/build_page.py datos.json perfil.html --page pagina.json
```

Si falla, el mensaje dice qué etapa no cuadra: normalmente son datos incompletos, así que vuelve a extraerlos o a guardarlos.

### 7. Mirarla antes de entregarla

Abre `perfil.html` en el navegador y haz una captura de la vista completa y otra con una etapa ampliada; con más de 6 etapas, mira también la vista completa en una pantalla estrecha (por ejemplo con el tamaño de móvil del navegador), porque es donde menos nombres caben. Comprueba que las etiquetas no se pisan, que las poblaciones clave están rotuladas (si falta una importante, súbela en `labels`), que el perfil tiene sentido (los puertos conocidos donde deben) y que no hay saltos raros entre etapas. Al ampliar una etapa salen todas sus poblaciones.

### 8. Entregar

- Si hay una herramienta para publicar artefactos (por ejemplo `publish_files` del servidor claude-artifacts, o la herramienta Artifact), publica `perfil.html` como página con el `title` de `pagina.json` y el icono `map`. Sigue las reglas de publicación que dé esa herramienta. El diseño ya está resuelto, así que no hace falta rediseñar.
- Si no la hay, entrega el archivo HTML.

En la respuesta incluye el enlace o el archivo, y además:
- de 3 a 5 conclusiones del perfil (dónde está lo duro, el punto más alto, la etapa más larga);
- las variantes que no se han tomado, si las hay;
- los avisos del script, si los hay;
- de dónde salen los datos: distancias, subida, bajada y duración son de Gronze; las altitudes están leídas de sus gráficos y son aproximadas (±10 m).

## Buenas prácticas con Gronze

Gronze es una guía gratuita. El script pide las páginas de una en una y solo usa datos numéricos y nombres de poblaciones. Cita siempre a Gronze con un enlace (la página ya lo hace) y no copies sus textos ni sus fotos.
