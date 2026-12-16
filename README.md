# Neon Bastion

**Tower defense para el teléfono, en desarrollo (v1.0).** Juego de navegador en JavaScript puro, sin frameworks ni paso
de compilación. Parte de la familia Neon de [games.johnandrestrujillo.com](https://games.johnandrestrujillo.com/play).

- **Probar:** https://jatezzz.github.io/neon-bastion/

## La saga de Lumen · Capítulo 5: El asedio del Núcleo

Neon Bastion es el final de la saga que empieza en Neon Raiders y sigue en Neon Bricks, Neon Stack y Neon Command
([LORE.md](LORE.md), y la página [La saga](https://games.johnandrestrujillo.com/saga)). Al terminar, la tarjeta trae la
última palabra de Iris y el enlace a la saga completa.

## La historia

Lumen es una ciudad hecha de luz. Todo lo que su gente vivió se guarda en el Núcleo. Nul era el limpiador de Lumen:
borraba los recuerdos que dolían, y cada uno se quedaba en él. Ahora carga con todo el dolor de la ciudad y quiere
ahorrárselo a todos. Nunca lastima a nadie: solo apaga lo que recuerdan, sector por sector, con mucha cortesía.
Tú eres Iris, la última centinela: levantas balizas, corres a donde haga falta y salvas los 12 sectores.

Nul no siempre fue así. Hubo un invierno que no terminaba, el Invierno Largo, y la ciudad entera le pidió que se lo
llevara. También olvidó habérselo pedido: Nul se quedó solo con el dolor de todos. Las otras centinelas fueron
aceptando el descanso que Nul les ofrecía, una a una. Y cada amanecer Nul borra
la noche anterior: por eso hay que volver a defender Lumen cada día, y solo Nul recuerda cómo jugaste ayer.

- **Los 12 sectores** son barrios con nombre: Los Cumpleaños, La Calle Larga, Las Canciones… hasta El Umbral, el último
  antes del Núcleo.
- **Los Ecos** son los jefes de los sectores 4 y 8: el Eco del Invierno y el Eco de Ámbar, recuerdos tan grandes que
  tomaron forma dentro de Nul. Al vencerlos, el recuerdo vuelve a Lumen.
- **Las balizas** (tus torres): Pulso, la de los latidos; Cañón, la de las campanas; Hielo, la de lo que no quieres que
  cambie; Arco, la de lo que une.
- **Los Borrados** (los enemigos): el Borrado común, el Fugaz, la Ceniza y la Losa.
- Cada final tiene su epílogo.

## Cómo se juega

- Toca una casilla libre para ver la torre y su alcance; tócala otra vez para construir.
- Toca una torre para mejorarla (3 niveles), venderla o elegir a quién dispara: primero, último, más fuerte o grupo.
- El rayo del Pulso atraviesa toda la fila y la bala del Cañón golpea lo que cruza antes de explotar.
- Toca el camino para mandar a Iris. Con su barra de poder usa Empuje (3 casillas atrás), Nova (golpe en área) y Desvío (6 casillas atrás por 5 s).
- Desde el sector 9, Nul te lee: los Borrados resisten un 40 % a la torre que más daño hizo. Empuje y Desvío lo
  confunden, así que a quien mueve Iris se le olvida esa defensa.
- Antes del sector 12, Nul le ofrece a Iris borrar su soledad. **Aceptar** termina la partida en el final «Iris descansa» (sin la batalla final, con menos puntos); **Rechazar**, o dejar pasar 20 s, lleva al último sector y al final de siempre. La elección queda grabada como una acción más, así que la repetición da el mismo resultado.
- Cada día hay un camino nuevo, igual para todos.

*English: a tower defense for the phone, work in progress. Plain JavaScript, no build step.*

## Cómo está hecho

La simulación corre a paso fijo de 120 Hz y solo las acciones del jugador la cambian, así que una partida grabada se
puede repetir y da el mismo puntaje (`node tests/sim.js`).

Código original de John Andrés Trujillo, con [licencia MIT](LICENSE).

**Licencias:** el código es MIT ([LICENSE](LICENSE)). La historia, los personajes y el arte de La saga de Lumen son CC BY-NC 4.0 ([LICENSE-HISTORIA.md](LICENSE-HISTORIA.md)). Las obras de fans son bienvenidas: [FAN-WORKS.md](FAN-WORKS.md).
