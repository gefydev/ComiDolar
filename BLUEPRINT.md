# Project Blueprint: ComiDólar 💵💰

Este documento detalla la estructura técnica, funcional y el contexto (lore) del proyecto **ComiDólar** (Comisión de Dólar del Colegio Nacional de Buenos Aires). Debe actualizarse de forma obligatoria con cada cambio estructural o funcional relevante en el código.

---

## 1. Contexto y Propósito del Proyecto (Lore)

ComiDólar nació el **5 de octubre de 2022**, fundado por **Genaro Febbo Yapur (Gena)**, estudiante del Colegio Nacional de Buenos Aires (CNBA).
Surgió originalmente como un grupo de WhatsApp para seguir la cotización diaria del Dólar Blue y del Dólar Oficial en un contexto de alta volatilidad cambiaria. El grupo de WhatsApp se convirtió en una comunidad de aprendizaje y debate sobre finanzas y economía que alcanzó rápidamente el límite de **1025 miembros** (el máximo técnico permitido por WhatsApp).

Para expandir el alcance de la comunidad, se desarrolló la plataforma web **comidolar.com.ar**, la cual sirve como centro de información en tiempo real, calculadora impositiva y blog educativo.

---

## 2. Ficha Técnica y Stack Tecnológico

El proyecto está construido sobre una arquitectura moderna orientada a la performance, SEO y soporte para islas interactivas.

- **Framework Principal:** [Astro v7.4](https://astro.build/) con salida estática y adaptador `@astrojs/vercel`. Solo `/` y `/calculadora` (`prerender = false`) se renderizan en el servidor con ISR de 60 s.
- **Cotizaciones:** módulo único `src/lib/cotizaciones.ts` (DolarApi, respaldo CriptoYa; lectura por `casa`, validación y timeout). El navegador las refresca cada minuto y al volver a la pestaña (`cotizaciones-cliente.ts`), y guarda la última en `localStorage`. Si fallan las dos fuentes en el servidor, la página responde 503 para que ISR conserve la última versión buena.
- **Framework de UI (Islas):** [React v19.3](https://react.dev/) para la herramienta "Tu Futuro" (el resto del sitio es HTML con scripts chicos).
- **Estilos:** [Tailwind CSS v4.3](https://tailwindcss.com/) integrado vía `@tailwindcss/vite` (configuración moderna y performante).
- **Donantes:** API de solo lectura (PostgREST sobre Postgres en Coolify) en `donantes.comidolar.com.ar`, consultada desde el navegador (`src/lib/donantes.ts`). Sin credenciales en el sitio.
- **Manejador de Paquetes:** [Bun](https://bun.sh/) (debe usarse siempre para scripts, instalaciones y ejecuciones).
- **Hosting:** Optimizado para Vercel (`vercel.json` configurado).
- **CI:** `.github/workflows/ci.yml` corre `bun run lint`, `bun run test` y `bun run build` en cada PR.
- **Librerías de UI Clave:**
  - `markdown-it` y `sanitize-html` para el procesamiento seguro de posts del blog.
  - `@astrojs/mdx` (v7.0.8) para poder usar componentes Astro dentro de los posts `.mdx`.

---

## 3. Arquitectura de Archivos y Directorios

La estructura de directorios sigue los estándares de Astro con aliases definidos en [tsconfig.json](./tsconfig.json):

```
/home/elgena/Proyectos/ComiDolar/
├── .agents/                    # Directorio de habilidades personalizadas para agentes de IA
│   └── skills/                 # Skills especializadas (SEO, Tailwind, React, Bun, etc.)
├── public/                     # Recursos estáticos (imágenes, fuentes, manifest.json)
│   └── assets/img/             # Assets visuales del sitio y favicons
├── src/
│   ├── components/             # Componentes de interfaz (Astro y React)
│   ├── content/                # Colecciones de contenido Markdown (Blog)
│   │   └── blog/               # Entradas del blog del sitio
│   ├── content.config.ts       # Esquema y definición de tipos para colecciones
│   ├── decks/                  # Presentaciones nativas (deck.json + slides/*.html) que renderiza SlideDeck.astro
│   ├── db/                     # Archivos de datos estáticos y lógica de mockeo/pagos
│   │   └── carrerasUba.ts      # Base de datos de materias del CBC y equivalencias de carreras
│   ├── layouts/                # Plantillas HTML base para las páginas
│   │   └── layout.astro        # Layout global del sitio con soporte SEO y transiciones
│   ├── lib/                    # Utilidades de código y configuraciones de clientes (cotizaciones, donantes)
│   ├── pages/                  # Enrutamiento basado en archivos
│   ├── styles/                 # Hojas de estilo globales
│   │   └── global.css          # CSS global con configuración de temas y variables
│   └── types/                  # Definición de tipos TypeScript globales
├── astro.config.mjs            # Configuración de Astro e integraciones
├── package.json                # Dependencias y scripts de construcción
├── tsconfig.json               # Configuración de TypeScript y aliases como "@/components"
└── vercel.json                 # Reglas de redirección, headers y configuración para Vercel
```

---

## 4. Detalle de Rutas y Páginas (`src/pages/`)

El enrutamiento es estático y dinámico, estructurado de la siguiente forma:

1. **Página de Inicio (`/` - `src/pages/index.astro`):**
   - Render en servidor con ISR y refresco en el navegador (ver **Cotizaciones**).
   - Bloque de la calculadora con dos ejemplos y las ocho fichas (`FichaCotizacion.astro`, datos en `src/lib/fichas.ts`), un espacio de anuncio y la presentación del proyecto.

2. **Calculadora de Dólar Tarjeta (`/calculadora` - `src/pages/calculadora/index.astro`):**
   - Cuatro casos: compra en el exterior (30 %), servicio digital (en dólares: 30 % + IVA 21 % + IIBB; en pesos: sin 30 %), viaje en pesos (30 %) y envío del exterior (franquicia US$400, 5 por año, máximo US$3.000; derechos solo sobre el excedente si queda cupo, sobre todo el valor sin cupo).
   - Fórmulas en `src/lib/calculadora.ts`, desglose en `src/lib/ticket.ts` (mismo código en servidor y navegador), formulario en `src/lib/calculadora-pagina.ts`. Con tests.
   - Alícuotas de Ingresos Brutos en `PROVINCIAS`: solo CABA confirmada; lo no confirmado es editable y avisa.
   - Preguntas frecuentes en `src/db/faqCalculadora.ts` (página y JSON-LD `FAQPage`). Dos espacios de anuncio (`calculadora-1` y `calculadora-2`).
   - Subruta `/calculadora/servicios`: lista de servicios digitales alcanzados.

3. **Página de Donaciones (`/donaciones` - `src/pages/donaciones.astro`):**
   - Explica el carácter sin fines de lucro de la comisión e invita a realizar aportes voluntarios.
   - Utiliza `PaymentMethod.astro` para mostrar métodos de pago (CBU y alias asociados a Genaro Febbo Yapur):
     - _Mercado Pago:_ alias `el.gena` | CBU `0000003100092757058924` (billetera virtual)
     - _Banco Provincia:_ alias `el.gena.prov` | CBU `0140012003401253312851`
     - _Banco Nación:_ alias `el.gena.bna` | CBU `0110015030001511859447`
     - _Banco Ciudad:_ alias `el.gena.cdad` | CBU `0290020910000602047211`
     - _Banco Santander:_ alias `el.gena.std` | CBU `0720032830000001024851`
     - _NaranjaX:_ alias `el.gena.nja` | CBU `4530000800016413921560` (billetera virtual)
   - Incorpora `Donantes.astro` para listar las contribuciones recibidas en tiempo real consultando la API de donantes; si falla muestra la última copia con su fecha o un botón para reintentar.

4. **Grupo de WhatsApp (`/whatsapp` - `src/pages/whatsapp.astro`):**
   - Página puente con diseño limpio para redirigir al link de invitación oficial del grupo: `https://chat.whatsapp.com/CA29UgWsmr32O0kH6NysG2`.

5. **Blog (`/blog` - `src/pages/blog.astro` y `src/pages/blog/[...slug].astro`):**
   - Renderiza las entradas de blog a partir del contenido de `src/content/blog/` mediante la API Content Layer de Astro (usando el loader `glob` en `src/content.config.ts`), donde las entradas se identifican a través de su `id` en lugar del antiguo `slug`.
   - Los posts con `draft: true` no se publican: todas las páginas, el RSS y el sitemap leen con `getPosts()` (`src/lib/blog.ts`).
   - Soporte para búsquedas por etiquetas (`tag/`), temas (`tema/`) y autores (`autor/`).
   - Los posts actuales son:
     - `comprar-exterior-barato.md`: Guía de compras en Amazon usando la tarifa plana de $5 e importando con dólar MEP (opción recomendada por ser más económica que el dólar tarjeta).
     - `eliminacion-impuesto-pais.md`: Detalle del impacto de la eliminación del Impuesto PAIS a fines de 2024.
     - `resultados-encuesta-cenba-2024.md` / `resultados-encuesta-cenba-2025.md`: Resultados de las encuestas electorales del Centro de Estudiantes del CNBA (embed de Canva).
     - `resultados-encuesta-cenba-2026.mdx`: Resultados de la encuesta 2026, con la presentación embebida de forma nativa mediante `<SlideDeck deck="cenba-2026" />`.
   - Los posts pueden ser `.md` o `.mdx`. En `.mdx` se importan componentes con el alias `@/`. El feed `rss.xml.ts` descarta las líneas `import`/`export` de MDX antes de renderizar el cuerpo.
     - `sugerencias-comidolar-2026.md`: Formulario interactivo para sugerencias e ideas de cara al 2026.
     - `lanzamiento-herramienta-futuro.md`: Anuncio y guía interactiva sobre la nueva herramienta de equivalencias del CBC y comparación con 6to año.

- **Detalle de cada dólar (`/dolar-oficial`, `-tarjeta`, `-blue`, `-mep`, `-ccl`, `-cripto`, `-mayorista`):** valor en vivo (ISR 60 s y refresco en el navegador), gráfico SVG de los últimos 10 días (ArgentinaDatos, en el servidor, `src/lib/historial.ts`), textos y preguntas (`src/db/textosCotizacion.ts`) con `FAQPage`. Los tipos están en `src/lib/tipos.ts`; las fichas de la home enlazan a cada uno.

- **Carrusel de la home (`Destacados.astro`, `src/lib/carrusel.ts`):** calculadora (con el `h1`) y la última noticia del blog (`getPosts`, imagen `opengraph/blog/<slug>.webp`). Scroll-snap nativo, flechas y puntos, sin avance automático.

6. **Páginas Institucionales y SEO:**
   - `privacidad.astro` (Políticas de privacidad y tratamiento de datos).
   - `terminos.astro` (Términos y condiciones de uso del portal).
   - `404.astro` (Página de error personalizada).
   - Generación automática de feeds y mapas de sitio en `rss.xml.ts` y `sitemap.xml.ts` (solo indexables, sin barra final).
   - JSON-LD: `WebSite` y `Organization` en todas las páginas, `BreadcrumbList` en las internas (`src/lib/seo.ts`; cada página pasa `metadata.migas`).
   - Imágenes para compartir 1200×630 generadas en el build (`src/lib/og.ts`, `src/pages/og/[nombre].png.ts`, plantillas en `src/assets/og/`). Cada página pasa `metadata.og.nombre`.

7. **Página de Articulación del CBC ("Tu Futuro" - `/futuro` - `src/pages/futuro.astro`):**
   - Compara las materias necesarias para cualquier carrera de la UBA con las aprobadas de forma automática al egresar de 5to año (resolución `RESCS-2026-890-E-UBA-REC`).
   - Muestra las opciones y estimaciones temporales del CBC regular frente al 6to año de CNBA o Pellegrini.
   - Enlace directo a los documentos PDF oficiales de los planes y resoluciones.

- **Mango (`/mango`):** todavía no lanzado. `astro.config.mjs` compila `src/mango/paginas/proximamente.astro` (noindex, sin anuncios ni código del juego) y solo con `MANGO_HABILITADO=1` en local o previews de Vercel (`src/mango/acceso.ts`; en producción exige `MANGO_HABILITADO=lanzamiento`) compila el juego, `src/mango/paginas/juego.astro`:
  - 1 peso = 1 año con el valor de venta de la cotización elegida. Zona jugable: 1580-1799; fuera de ella, aviso de zona en desarrollo.
  - Contenido en `src/mango/contenido/*.json`, validado en el build (`validar.ts`). `datos.ts` solo manda al navegador los eventos con `publicable: true`.
  - Reglas puras en `logica.ts` (un evento cada 15 min, sin repetir en 2 h, tope de 24 h acumuladas, desenlace al azar salvo en eventos `sinAzar`), monedas según `contenido/economia.json` (`economia.ts`: tope diario de 180 y saldo máximo), 59 logros con 12 secretos (`logros.ts`, `contenido/logros.json`; los que dependen de funciones futuras figuran como "pronto"), monedas animadas y carteles de logro y sombrero (`premios.ts`, dentro de los diálogos; nada en sensibles), 8 personalidades con globos de diálogo (`?personalidad=turro` en las pruebas; nada en eventos sensibles), partida en `localStorage` `mango.v1` (`guardado.ts`), tablero en Canvas (`escena.ts`, con objetos animados y apariciones al azar; quieto con `prefers-reduced-motion`) e interfaz DOM (`juego.ts`). Colecciones por época (`colecciones.ts`, `contenido/colecciones.json`: 4 de 6 piezas; el legendario se entrega al completarlas, sin campo nuevo en el guardado) y su pantalla con los cofres (`colecciones-ui.ts`, dentro de la hoja «Más»). Efemérides (`efemerides.ts`, `contenido/efemerides.json`, `efemerides-ui.ts`): 9 fiestas (8 patrias y de época de fecha fija, y el carnaval, que se calcula cada año: lunes = Pascua gregoriana −48 días) que duran 7 días desde la fecha (hora de Buenos Aires, solo con la hora confirmada por el servidor), vuelven cada año y entregan una vez una pieza de temporada; 4 fechas sensibles con un mensaje sobrio, sin premios (ese día no hay minijuegos). Se guarda `efemerideVista` (lista de «id-año», una por fiesta y año; dos fiestas pueden pisarse y valen las dos) y `efemerideSensible` (día). Acceso «Efemérides» en la hoja «Más». Avisos al celular (Web Push; `avisos/reglas.ts` puras y compartidas, `avisos/servidor.ts` con la API `/api/mango/avisos/[accion]`, `avisos/ui.ts` en Ajustes, `push`/`notificationclick` en `public/sw.js`, cron diario en `vercel.json` a las 12 de Buenos Aires): apagados por defecto, un interruptor por tipo, oferta única tras 5 días jugados, máximo 1 por día, nunca de 22 a 9, se cortan tras 3 sin abrir, nada en fechas sensibles. El servidor guarda por dispositivo (Upstash, sin código de partida): suscripción, tipos, última visita, pronóstico esperando, racha, último envío y sin abrir. Requiere `MANGO_VAPID_PUBLICA`, `MANGO_VAPID_PRIVADA`, `MANGO_VAPID_CONTACTO` y `CRON_SECRET`; sin ellas no hay avisos. Tests en `tests/mango*.test.ts`.
  - Ropero (`ropero.ts`, `ropero-ui.ts`, `vestir.ts`): 8 espacios, canje, vidriera semanal, 3 conjuntos y cotización principal (cambia cada 7 días; solo con ella las historias dan piezas). Catálogo en `contenido/accesorios.json`; dibujos de Diseño en `public/mango/accesorios/` y `contenido/piezas.json`; sin dibujo, forma provisoria.
  - Viaje en el tiempo como apuesta (`travesia.ts`, `travesia-ui.ts`, `salto.ts` con el haz de Diseño en `public/mango/viaje/`): 500 monedas, 2 eventos con 50 % de pieza de época cada uno, sorteado y guardado al pagar; red de seguridad tras 2 viajes completos sin nada; 1 por día y 2 por semana con la hora del servidor; sin eventos sensibles. Cotización y punto guardado quedan congelados mientras dura.
  - Misiones, cofres y regreso (`misiones.ts`, `misiones-ui.ts`): 3 diarias y 1 semanal (textos de Borges; las que piden funciones futuras no se ofrecen) que dan barro, sellos y cofres, nunca monedas; cofre de regreso tras 3 días o más, 1 cada 30; la racha queda en pausa al faltar. Se sortean y cobran con la hora del servidor (`ahoraReal()` en `juego.ts`).
  - Una sola pestaña juega a la vez (Web Locks, `adquirirPestana` en `juego.ts`): la partida vive en `localStorage` y dos pestañas que escriben juntas se pisan. La segunda ve un aviso y puede pasar el juego a su pestaña (la otra se recarga con el aviso). Sin Web Locks, `cambiar` reintenta si otra pestaña guardó en el medio.
  - Minijuegos (`minijuegos.ts`, `minijuegos-ui.ts`, `minijuegos/`; arte de Diseño en `public/mango/minijuegos/`): Lluvia de monedas, Memoria de billetes, El nido del hornero (60 s: soltar bolitas de barro justo sobre el nido; `nido-nucleo.ts`, `nido.ts`), El vuelto (60 s: dar el vuelto justo con monedas de 1, 5 y 10 antes de que el cliente se canse; es de cuentas, sin reflejos; `vuelto-nucleo.ts`, `vuelto.ts`) y Vuelo del hornero (hasta 90 s: aletear entre ramas con 3 plumas; `vuelo-nucleo.ts`, `vuelo.ts`); los de lienzo comparten `campo.ts`. Piezas por 5 oros: Nido a085, Vuelto a084, Vuelo a087 (a confirmar con Gena). Umbrales bronce/plata/oro por juego en `UMBRALES` (Nido 16/25/38 y reducido 14/21/27; Vuelto 9/15/25; Vuelo 7/11/28 y reducido 7/11/35), medidos con jugadores simulados; topes de puntaje y duración en `posible` (Nido 91 capas, Vuelto 80, Vuelo 1,25 ramas por segundo). Arte de los tres: definitivo de Diseño (`fondo-nido`, `nido-*`, `fondo-vuelo`, `vuelo-*`, `pluma*`, `vuelto-*` en `public/mango/minijuegos/`); El vuelto muestra un cliente (chingolo, cardenal amarillo o tero, según el número de cliente) que se alegra o se molesta; `vuelto-caja.png` queda sin usar. 3 partidas pagas por día entre todos los juegos (se descuentan al empezar), medalla bronce 4 / plata 7 / oro 10, subtope de 40 monedas por día dentro del tope, +5 por el juego del día, 1 de barro por partida paga y una pieza por juego con 5 oros en días distintos. Sin minijuegos tras un evento sensible; la partida se corta si la pestaña se oculta. Umbrales medidos con jugadores simulados (`minijuegos/simulacion.ts`, `bun scripts/mango-umbrales.ts`): Lluvia 44/51/59 monedas (con movimiento reducido, que cae más lento: 40/48/59), Memoria 17/13/9 jugadas (bronce/plata/oro); Mango se dibuja detrás de monedas y cascotes. Memoria no tiene tiempo mínimo. En Lluvia Mango se dibuja con la ropa puesta (sin fondo ni efecto). El movimiento mantiene la celda entera dentro del campo. Las monedas y los cascotes chocan con la silueta del cuadro del cuerpo por píxeles visibles, sin accesorios; si cambia el arte, se regenera con `bun scripts/mango-siluetas.ts`. `ahoraReal()` no pasa del día conocido mientras la hora del servidor no se confirma.
  - ¿Sube o baja? (`subebaja.ts` reglas, `subebaja-ui.ts` pantalla, `serie.ts` y `GET /api/mango/serie?casa=` en el servidor): se elige una cotización (las 6 del juego) y se adivina si su próximo valor publicado será más alto o más bajo que el último. Un día válido es el que la fuente (ArgentinaDatos) publicó un valor nuevo: la serie del servidor deja solo los días cuyo valor (compra o venta) cambió, así que fines de semana y feriados repetidos no cuentan. Una jugada por día válido entre todas las cotizaciones (`ultimoPronostico`), +5 si acierta dentro del subtope de minijuegos, no gasta partidas ni arriesga monedas; si queda igual no pasa nada. Se resuelve con la fecha de la cotización (nunca la del equipo); `resolver` quita el pronóstico y paga en el mismo paso. Un pronóstico más viejo que la serie (30 días) vence sin resultado. 15 s para decidir, sin límite con movimiento reducido; el aviso "Es un juego, no es consejo financiero" siempre visible. Sin juego tras un evento sensible. Activa la misión d14 y el logro Buen ojo.
  - Libreta y ánimo (`libreta.ts`, `libreta-ui.ts`, `contenido/libreta.json`, dibujos en `public/mango/libreta/`): cada historia jugada añade una página al destino con fecha, dibujo, nota y fuentes. Las partidas anteriores recuperan páginas de las historias ya guardadas. C4, C5 y C15 comparten las páginas de 1650-C y 1650-J. Los sensibles llevan una nota neutra y el dibujo de la vela. La portada muestra los sellos de misiones y completar un destino muestra su insignia. Leer no paga monedas; sí cuenta para las misiones existentes. El ánimo siempre es positivo y no afecta la economía. El mate se puede cebar una vez por día con la hora del servidor y apagar en Ajustes. Se respaldan las páginas visitadas y leídas, la fecha del mate y su ajuste. Con movimiento reducido no se animan las páginas ni el mate.
  - Nido y barro (`nido.ts` reglas, `nido-ui.ts` pantalla, `contenido/nido.json`, arte en `public/mango/nido/`): 6 niveles que se compran con monedas y barro (200/5, 350/10, 550/15, 800/20, 1100/25, 1500/30; 4500 monedas y 105 de barro en total). Gastar solo baja el saldo y no libera tope del día. El nido es solo para mostrar: no da monedas ni sube topes. Desde el nivel 4 el perchero cuelga las últimas 3 piezas conseguidas que tengan ícono. Activa los logros Nido propio (nivel 3) y Nido lleno (nivel 6). El nivel (`nido`, 0 a 6) se guarda y viaja en el respaldo.
  - Barra de accesos (`.accesos` en `juego.astro`, íconos de Diseño en `public/mango/iconos/`): 4 lugares fijos, en una grilla de 4 columnas: Viajar, Misiones, Juegos y Más. «Más» abre una hoja inferior (`#m-mas`) con Nido, Libreta, Logros y Ajustes y lo que se sume en los próximos bloques; los accesos nuevos entran ahí y la barra no se agranda. Se cierra con ✕, Escape y tocando afuera solo si el toque empieza y termina en el fondo. Los avisos con número (`.punto`, `pintarAccesos` en `juego.ts`): Misiones suma pendientes y cofres, Libreta cuenta páginas sin leer, Nido avisa si alcanza para el próximo nivel y Más suma lo de adentro y se apaga al abrirlo. Los carteles de aviso (`#m-carteles`) no pasan sobre la barra: el que no entra espera y cuenta sus 5 s desde que se ve.
  - Época 1800–1849 (zona jugable 1580–1849; escena Buenos Aires `contenido/escenas/buenos-aires-1810.json`, 401 historias publicables): los eventos de esa época no van en la página sino en `contenido/eventos/tramos/<década>.json`, y `manifest.json` marca desde qué década se bajan por tramos (`diferidos: 1800`). `datos.ts` arma el contenido una sola vez: la página trae solo los eventos de 1580–1799 y la lista `tramos` (década, años que cubre y URL con hash); cada tramo (`/mango/tramos/<década>.json`, archivo estático que genera `paginas/tramo.json.ts`, solo con el juego habilitado) lleva los eventos de esa década y sus páginas de la libreta (destino «1800-1849»). `tramos.ts` baja lo que falta cuando Mango llega a esos años o abre la libreta, precarga el vecino a menos de 3 años y reintenta si no hay conexión; `actualizar` de `juego.ts` no cambia de año ni corre turnos hasta tener los tramos del rango (años del turno, punto guardado, evento pendiente y viaje). Carga inicial de `/mango` comprimida (HTML con el JSON + JS, gzip): 113,3 KB antes y 115,3 KB después; cada tramo pesa 12–16 KB. Batallas: `azar: "mango"` en el evento (sensible con azar; solo para historias históricas): el hecho está en la intro, igual para todas las ramas, y los desenlaces con y sin suerte solo cuentan qué le pasa a Mango (`validar.ts` rechaza años, monedas, premios, resultados como «victoria» o «ganó la batalla», ramas iguales o ausentes). No pagan nada en ninguna rama (ni monedas, ni bono, ni racha, ni pieza; `jugar` en `logica.ts`, y `validar.ts` rechaza ramas que hablen de monedas o premios): el azar solo decide qué rama se cuenta, sin festejo, sin «Hubo suerte» y sin carteles de logro. Los objetos de escena aceptan `desde` y `hasta` (años, inclusive; sin ellos, siempre): se ven según el año que se está mirando (`vigente` en `escena.ts`); la Pirámide de Mayo desde 1811 y el arco de la Recova desde 1804. Atajos de revisión (`prueba.ts`; los decide el build, no el host: `atajosHabilitados` los apaga con `VERCEL_ENV=production` o `MANGO_HABILITADO=lanzamiento`, aunque el deploy responda en un alias `*.vercel.app`; `juego.astro` manda `atajos` en el JSON y además hace falta un host de prueba: local, `*.vercel.app` o `*.trycloudflare.com`): `?anio=`, `?turno=` (segundos entre turnos) y `?evento=<ID>` (si la historia corresponde al año actual, reemplaza el evento pendiente y ningún turno nuevo la pisa hasta resolverla. Si está fuera de su rango, los turnos siguen normalmente — `fijarEvento` y `sostenerEvento` en `prueba.ts`; con `?evento=` solo, el año sale del id si cabe, si no del primer año del rango y si no de la década: `anioDeFicha`; `tests/mango-prueba.test.ts` recorre las 631 fichas y `scripts/mango-barrido-eventos.ts` abre cada una en Chromium móvil desde una partida nueva). Piezas a101–a118 (la galera civil a105 es la ya existente `galera`, con el dibujo nuevo): 4 por historia (1812-03, 1812-01, 1810-05 y 1834-01), 6 de época y 7 comunes por canje y el marco «Estampa porteña»; sin destino de viaje todavía (falta la miniatura de la escena y los logros por destino). El extremo «1799» del logro de ver el tablero ya no depende del fin de la zona.
  - Época 1850–1899 (zona jugable 1–1899; escena Buenos Aires `contenido/escenas/buenos-aires-1850.json`, desde 1850 hasta 1899, tras la de 1810 sin pasto genérico en la unión 1849→1850 y con el borde de la zona en 1899): 50 historias publicables en `contenido/eventos/tramos/1850|1860|1870|1880|1890.json` (hitos de año exacto y prácticas de tramo con `rango`: tipo `cotidiano`, `anio` null; 8 batallas con `azar: "mango"` sin monedas, 6 sensibles sin azar). La fecha del cese de los aguateros (AGUAT-1850-69) no está confirmada y el tramo llega hasta las aguas corrientes de 1869 sin fijar año. En `escenas/buenos-aires-1850.json` `desde` y `hasta` son años inclusive; los `hasta` del diseño (exclusivos) se pasaron a `hasta - 1` (recova hasta 1883, carreta hasta 1879, tranvía a caballo hasta 1896, obras del puerto 1887–1888, puerto desde 1889). Piezas a119–a136 por canje (9 de época a 450 y 9 comunes a 150), con `destino` = sus años (miriñaque 1860–1879, polisón 1870–1899, reloj 1857–1899, bombacha y canotier 1880–1899: tramo aproximado de «fines del siglo XIX», sin año de la fuente). Destino de libreta «1850-1899» (los hitos; las prácticas de tramo van a «Otras»). El tutorial y el logro «Todos los tramos» toman la zona y la cantidad de escenas del manifiesto. Sin destino de viaje todavía (falta decidir cuáles). `tests/mango-epoca-1850.test.ts`.
  - Épocas 1–1516 y 1517–1579 (zona jugable 1–1849; 165 historias publicables, ninguna en la página): `contenido/eventos/tramos/<siglo>.json` (`0`, `200`… `1500`; el archivo es el siglo del primer año de la ficha, y el `alcance` del tramo en la lista `tramos` va del primer al último año de sus fichas, así que Roma 1–400 se baja desde cualquier año de esos cuatro siglos). `manifest.json › diferidosAntes: 1580` marca que las décadas anteriores también van por tramos; el `id` del tramo es string (década desde 1800, siglo antes de 1580) y la ruta es `/mango/tramos/[id].json`. Las fichas de tramo (`tipo: "cotidiano"`, `anio: null`) llevan `rango: [primer año, último año]` y valen para cualquiera de esos años con el sorteo de siempre (sin repetir en 2 h); los hitos de año exacto (`tipo: "historico"`) llevan `rango: [año, año]` y `anio`, y salen solo ese año. `validar.ts` exige que el año caiga en el rango, que antes de 1580 la `decada` sea la del primer año del rango y que cada año de la zona tenga exactamente una escena. Las escenas arqueológicas («Mientras tanto, en el Río de la Plata» / «en el noroeste») llevan ese encabezado al comienzo de la intro y un campo opcional `escena` (id de un fondo de `manifest.json › fondos`, que no depende del año): mientras la historia está pendiente y Mango se mira de cerca (cámara a menos de un año de él, sin viaje en curso), `escena.ts` pinta ese fondo en vez del de la ciudad y `juego.ts` muestra su `lugar`; al resolverla (o al explorar lejos) vuelve la escena del año. No se guarda nada nuevo: se deduce del evento pendiente. Las 5 fichas rioplatenses usan `rio-plata-antes-1580` y AM-TAMBO (1470–1515) `valle-calchaqui-tambo`. Los 13 sensibles van sin azar y no hay batallas con azar antes de 1580. Escenas por año (una por ciudad): roma-imperial 1–329, constantinopla-330 330–399, ravena-425 400–700, aquisgran-800 701–900, cordoba-califal-950 901–1000, toledo-1075 1001–1100, paris-1163 1101–1200, ruan-1250 1201–1300, paris-1348 1301–1400, florencia-1450 1401–1500, sevilla-1503 1501–1509, sanlucar-1510 1510–1516, rio-plata-antes-1580 1517–1579 (ciudad-medieval no se usa todavía). Las páginas de la libreta tienen destinos nuevos (1-400, 401-700, 701-900, 901-1100, 1101-1400, 1401-1516, 1517-1579; antes de 1580 también las fichas de tramo van a su época, por su primer año) y `tramos.ts › guardar` las ordena por tramo cronológico, no por orden de llegada; la libreta reintenta bajarlas cada 4 s (o al volver la conexión) mientras está abierta. El hito BSAS-1580 del catálogo no tiene texto: ya está la fundación de Buenos Aires de 1580. Carga inicial de `/mango` (HTML + JS, gzip): 115,5 KB antes y 117,2 KB después (escenas, manifiesto y destinos de la libreta). Sin destino de viaje ni logros por época todavía. Logro «Todos los tramos» (id `cuatro-tramos`, antes «Cuatro tramos de 1580 a 1799»; quien ya lo tiene lo conserva): hay que jugar en cada tramo de la zona, o sea cada escena de `manifest.json › escenas`; `logros.ts › anotarEscena` anota el hito `escena-<id>` al jugar una historia con azar (o batalla) en ese tramo (`jugar` recibe las escenas), `tramosJugados` cuenta además los cuatro tramos viejos de 1580–1799 por el lugar que les toca, y `datos.ts` fija `meta` y los textos (`{tramos}`, `{desde}`, `{hasta}` en `logros.json`) desde el manifiesto, así crecen solos con cada época. La copia de respaldo admite hasta 120 hitos. El paso 6 del tutorial usa las marcas `{desde}` y `{hasta}` de `tutorial.json`, que `datos.ts` reemplaza con la `zona` del manifiesto (no se escribe a mano). El diálogo de un «Mientras tanto» con `escena` propia (fuera de un viaje) lleva `data-fondo` y se achica (máx. 56 % de la altura, sin velo, pegado abajo, sin el globo de Mango) para que se vea su fondo (`mango.css › #m-evento[data-fondo]`); el resto de los eventos no cambia. Uniones entre escenas (`uniones.ts`, lógica pura con `tests/mango-uniones.test.ts`; `escena.ts › pintar`): cada escena trae su propio cielo, horizonte y suelo en los bordes de sus 4 capas (nada de franja de pasto pampeano); entre dos escenas distintas hay un fundido tramado de 48 px (24 columnas de cada una, Bayer 4×4, píxeles enteros con su alfa, cada escena prolongada en espejo del otro lado del corte), por capa y con el parallax de esa capa, cacheado por par+capa; la misma escena consigo misma no lleva fundido, y fuera de la zona (antes del año 1 y después de 1849) cada capa usa el borde de la escena del extremo en espejo cada 48 columnas, sin el rectángulo liso de antes. Con un «Mientras tanto» (`escenaFija`) todas las tiras son la misma escena: sin fundido. El fundido (y las capas del vecino) solo se arma si su franja entra en el lienzo.
  - Cinemáticas de eventos (`src/mango/cine.ts` lógica pura, `cine-ui.ts` DOM dentro de `#m-evento`; diseño de Davinci en `Shared/comidolar-mango/diseno/cinematicas/`). El campo `cine` de la ficha (`completa` | `sobria` | `corta`; validado en `validar.ts`, la completa exige `escena`) decide cuáles arrancan solas, sin «¡Pasó algo! Ver»: completa en todos los «Mientras tanto» (6), sobria en Plaza de Mayo y Malvinas (1976-C, -D, -G, -K, fuera de la zona jugable por ahora), corta en los hitos 25-V-1810, 9-VII-1816, golpe de 1976 y 1983 (1810-03, 1816-05, 1976-A, 1976-I); sin `cine`, todo sigue como antes (tramo, azar menor, efemérides). Primera vez completa por ficha, después corta: `estado.cines` (ids, tope 300) viaja en el respaldo (`respaldo/partida.ts`, también en `huella`). Una sensible o `sobria` va sin tramado, sin paneo y con fundidos lineales. Salta con clic, Esc, Enter, Espacio o «Saltar»: va al final sin resolver el evento. Movimiento reducido: fundido de 0,4 s al final. Entra sola solo con la pantalla libre (sin otro diálogo, viaje ni salto); si no, espera. `Vista.paneo` mueve la cámara sin cambiar de escena y `escena.reservar()` sube la escena sobre las opciones. Solo en pruebas, `?evento=ID&cine=completa|sobria|corta` fuerza una versión. Pruebas: `tests/mango-cine.test.ts` y `scripts/mango-cine-e2e.ts`; el barrido `scripts/mango-barrido-eventos.ts` espera la cinemática en las fichas que la llevan.
  - Escenas e imágenes en `public/mango/` (medidas nativas, ampliadas por enteros). Un anuncio debajo del área de juego (`mango`).
  - Respaldo anónimo con código `MANGO-XXXX-XXXX` (`src/mango/respaldo/`, API en `src/pages/api/mango/[accion].ts`, fuera de ISR). Almacén intercambiable: Upstash con `KV_REST_API_URL` y `KV_REST_API_TOKEN` (o `UPSTASH_REDIS_REST_*`), memoria en desarrollo o con `MANGO_ALMACEN=memoria`; sin ninguno, el respaldo no se ofrece. El enlace de traspaso lleva el código en el fragmento y la página recarga sin él antes de la analítica. Preview local: `bun run build && bun scripts/mango-preview.ts`.
  - Solo en `localhost`, `*.trycloudflare.com` y `*.vercel.app`: `?anio=1652` fija el año y `?turno=20` acorta el turno a 20 s.

---

## 5. Arquitectura de Componentes Clave (`src/components/`)

- **`layout.astro` (Layout principal):**
  - Administra todas las etiquetas meta cruciales para SEO (título, meta descripción, canonical) y OpenGraph/Twitter Cards.
  - Habilita `ClientRouter` (View Transitions) para navegación instantánea sin recarga de página.
  - Implementa la inyección de PostHog para analíticas y AdSense diferido.
- **`Header.astro` y `Footer.astro`:**
  - Marca, píldoras de navegación (con `aria-current`) y botón "Instalar", que solo aparece si tocarlo sirve: con el aviso del navegador, o con los pasos para iPhone, iPad y Safari de Mac (`src/lib/instalacion.ts` decide, `src/lib/instalar.ts` actúa y mide en PostHog). No hay menú lateral.
- **App instalable y sin conexión:** `public/manifest.json` (íconos `maskable` y `monochrome`, atajos) y `public/sw.js`, que no guarda páginas: sin red, o con el servidor caído (5xx o 15 s sin respuesta), muestra `public/offline.html` con la última cotización guardada en el dispositivo y su fecha. Si cambia `sw.js` o `offline.html`, subir la versión de `CACHE`.
- **`AdSlot.astro`:** espacio de publicidad responsive con alto reservado (250 px; 90 px desde 900 px) en cada página pública (menos la 404). La unidad de cada ubicación está en `src/config/anuncios.ts` y el script se carga una vez, diferido (`src/lib/anuncios.ts`). Sin anuncios automáticos. El script se pide cuando un espacio está por verse, con la primera interacción o a los 12 s (`src/lib/al-usar.ts`). PostHog, con la primera interacción o a los 10 s (no cuenta a quien se va antes sin tocar nada). Si Google no tiene anuncio (`data-ad-status="unfilled"`) el espacio queda invisible, y se quita solo si todavía no se había visto (sin saltos).
- **`Lore.astro`:**
  - Componente que obtiene textos del archivo estático `src/db/lores.ts` y los renderiza según la sección actual para otorgar profundidad histórica al portal.
- **`Donantes.astro`:** lista de donantes por año, con búsqueda y orden, leída de la API de solo lectura.
- **`PaymentMethod.astro`:**
  - Cada medio de pago con el color del banco en el borde, CBU/alias completos y botón de copiar.
- **`FutureCalculator.tsx` (React):**
  - Componente interactivo que permite seleccionar el colegio de egreso (CNBA o Pelle), la facultad y la carrera deseada.
  - Calcula automáticamente porcentajes de avance del CBC, materias restantes, estimación del tiempo de egreso y compara de forma pedagógica el camino de egresar en 5to vs hacer 6to año.
- **`SlideDeck.astro` (presentaciones nativas, sin Canva):**
  - Uso en un post `.mdx`: `import SlideDeck from "@/components/SlideDeck.astro";` y luego `<SlideDeck deck="cenba-2026" />` (prop opcional `title` para la etiqueta accesible).
  - Lee `src/decks/<deck>/deck.json` (`title`, `order` con los ids de las diapositivas y `fonts` con links de Google Fonts) y cada `src/decks/<deck>/slides/<id>.html` (una `<section>` de 1920×1080 con estilos inline). Las imágenes viven en `public/assets/decks/<deck>/`.
  - `src/lib/decks.ts` prepara el HTML en build: quita las notas del orador (`<aside>`), convierte `<x-icon>` en SVG inline, agrega `loading="lazy"` desde la segunda diapositiva y extrae el título de cada una para la barra de progreso.
  - Renderiza dentro de un Shadow DOM declarativo para que los estilos `.markdown` del blog no rompan las diapositivas (`src/components/slide-deck/deck.css`), escalando el lienzo con `ResizeObserver`.
  - `src/components/slide-deck/deck-element.ts` define el custom element `<cd-slide-deck>`: flechas, Inicio/Fin, barra espaciadora, swipe en celulares, clic en la diapositiva (izquierda vuelve, derecha avanza), barra de progreso clickeable, pantalla completa con la tecla F (con rotación automática a horizontal en celulares en vertical) y enlace directo a cada diapositiva con `#<deck>-<número>`. Funciona también tras la navegación del `ClientRouter`.

---

## 6. Configuración de Estilo y Sistema de Diseño

Dirección "Ticket": tokens claro/oscuro (`prefers-color-scheme`), tipografía Archivo auto-alojada, sin sombras ni degradados, un color + ícono + etiqueta por tipo de dólar y controles de al menos 44 px. Todo en [global.css](./src/styles/global.css). PostHog se carga después de la página, solo visitas y eventos.

---

## 7. Protocolos de Mantenimiento y Calidad de Código

Para cualquier modificación sobre el repositorio, se deben cumplir los siguientes pasos:

1. **Validación de Código:** Ejecutar herramientas de análisis estático y formateo tras realizar cualquier cambio.
2. **Actualización de Documentos:** Cualquier cambio estructural, nuevo componente, integración o ruta requiere actualizar inmediatamente este archivo `BLUEPRINT.md`.
