# Neon Bastion

**Tower defense para el teléfono, en desarrollo (v0.9).** Juego de navegador en JavaScript puro, sin frameworks ni paso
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
