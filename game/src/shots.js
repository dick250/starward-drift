// Starward Drift — screenshot scenes for ?shot=<name>. Each scene is staged
// by playing the game's own rules forward (starting the run, scanning real
// planets, opening a real survey), never by painting a fake frame, so the
// pictures in screenshots/ are honest renders of the game itself.

export function stageShot(game, name, params) {
  const home = game.system;
  if (name === 'title') return; // The title screen over the home system.

  game.start();

  if (name === 'flight') {
    const first = home.planets[0];
    const second = home.planets[1];
    if (first) game.scan(first);
    if (second) game.scan(second);
    game.addLog('Hearth Station confirms three Astra Relic signatures in the outer systems.');
    const target = home.planets.find((p) => p.type === 'verdant') || first;
    if (target) {
      target.angle = -0.7;
      target.x = Math.cos(target.angle) * target.orbit;
      target.y = Math.sin(target.angle) * target.orbit;
      game.ship.x = target.x - target.radius - 52;
      game.ship.y = target.y + 26;
      game.ship.angle = 0.4;
      game.camera.x = game.ship.x;
      game.camera.y = game.ship.y;
    }
    return;
  }

  if (name === 'survey') {
    // Travel (in state, as a warp would leave it) to a system with a ruined
    // world, scan it, and open its survey panel.
    let idx = -1;
    let planet = null;
    game.sector.systems.forEach((sys, i) => {
      const p = sys.planets.find((pl) => pl.type === 'ruined');
      if (p && idx === -1) { idx = i; planet = p; }
    });
    if (idx === -1) { planet = home.planets[0]; idx = 0; }
    game.systemIndex = idx;
    game.system.visited = true;
    game.updateStation();
    planet.angle = 0.8;
    planet.x = Math.cos(planet.angle) * planet.orbit;
    planet.y = Math.sin(planet.angle) * planet.orbit;
    game.scan(planet);
    game.ship.x = planet.x + planet.radius + 40;
    game.ship.y = planet.y;
    game.camera.x = game.ship.x;
    game.camera.y = game.ship.y;
    game.openSurvey(planet);
    return;
  }

  if (name === 'map') {
    game.sector.systems[1].visited = true;
    game.fuel = 76;
    game.addLog('Warped to ' + game.sector.systems[1].name + ' (−24 fuel).');
    game.systemIndex = 1;
    game.updateStation();
    game.toggleMap(true);
    game.syncHud();
    return;
  }
}
