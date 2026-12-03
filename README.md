# Neon Bastion

**Tower defense para el teléfono, en desarrollo (v0.5).** Juego de navegador en JavaScript puro, sin frameworks ni paso
de compilación. Parte de la familia Neon de [games.johnandrestrujillo.com](https://games.johnandrestrujillo.com/play).

- **Probar:** https://jatezzz.github.io/neon-bastion/

## La historia

Lumen es una ciudad hecha de luz. Todo lo que su gente vivió se guarda en el Núcleo. Nul nació para limpiar lo que
sobraba; un día decidió que sobraba todo, y ahora manda a sus Borrados a apagar la memoria, sector por sector.
Tú eres Vega, la última centinela: levantas balizas, corres a donde haga falta y salvas los 12 sectores.

## Cómo se juega

- Toca una casilla libre para ver la torre y su alcance; tócala otra vez para construir.
- Toca una torre para mejorarla (3 niveles), venderla o elegir a quién dispara: primero, último, más fuerte o grupo.
- El rayo del Pulso atraviesa toda la fila y la bala del Cañón golpea lo que cruza antes de explotar.
- Toca el camino para mandar a Vega. Con su barra de poder usa Empuje (3 casillas atrás), Nova (golpe en área) y Desvío (6 casillas atrás por 5 s).
- Cada día hay un camino nuevo, igual para todos.

*English: a tower defense for the phone, work in progress. Plain JavaScript, no build step.*

## Cómo está hecho

La simulación corre a paso fijo de 120 Hz y solo las acciones del jugador la cambian, así que una partida grabada se
puede repetir y da el mismo puntaje (`node tests/sim.js`).

Código original de John Andrés Trujillo, con [licencia MIT](LICENSE).
