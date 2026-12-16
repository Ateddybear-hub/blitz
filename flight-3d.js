const host = document.querySelector('#three-flight');
const screen = document.querySelector('.flight-screen');
const flight = window.flightGameState;

if (host && screen && flight) {
  initializeFlight3D();
}

async function initializeFlight3D() {
  let renderer;

  try {
    const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(54, 1, .1, 420);
    const cameraTarget = new THREE.Vector3();
    const cameraLookTarget = new THREE.Vector3();
    const cameraShakeOffset = new THREE.Vector3();
    const settings = { segmentLength: 125, segmentCount: 10, speed: 23, elapsed: 0, lastHit: -2000 };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const terrainStyles = [
      { name: 'ALPINE PASS', sky: '#8faeae', low: '#304b48', high: '#8d9a8b', peak: 12 },
      { name: 'RED CANYON', sky: '#d8946f', low: '#613d36', high: '#bd7758', peak: 10 },
      { name: 'ARCTIC RIDGE', sky: '#a7c3ca', low: '#465c68', high: '#d3ddd8', peak: 13 },
      { name: 'COASTAL RUN', sky: '#77aeb2', low: '#286064', high: '#81a18e', peak: 5 }
    ];
    const targetSchedule = Array.from({ length: flight.targetCount }, (_, index) => ({
      at: 1.8 + index * 1.2,
      x: Math.sin(index * 1.71) * 7.4,
      y: Math.cos(index * 1.27) * 2.65,
      velocityX: Math.sin(index * .73) * 1.25,
      velocityY: Math.cos(index * .59) * .24
    }));
    let nextTargetIndex = 0;
    let activeTerrain = -1;
    let cameraShakeAt = -1000;
    let cameraShakeStrength = 0;
    let targetKillAt = -1000;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);

    scene.fog = new THREE.Fog(terrainStyles[0].sky, 72, 235);
    scene.background = new THREE.Color(terrainStyles[0].sky);
    scene.add(new THREE.HemisphereLight(0xe4f0e5, 0x45513f, 2.1));
    const sunlight = new THREE.DirectionalLight(0xffe6bd, 2.6);
    sunlight.position.set(-20, 32, 18);
    scene.add(sunlight);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(3.3, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffdfa0 })
    );
    sun.position.set(31, 24, -120);
    scene.add(sun);

    const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xe7eeea, transparent: true, opacity: .6 });
    for (let index = 0; index < 20; index++) {
      const cloud = new THREE.Group();
      for (let puff = 0; puff < 3; puff++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), cloudMaterial);
        mesh.scale.set(2.4 + (puff % 2), .48 + (puff % 2) * .16, .8);
        mesh.position.set(puff * 1.7 - 1.7, puff % 2 ? .18 : 0, 0);
        cloud.add(mesh);
      }
      cloud.position.set((index % 2 ? -1 : 1) * (22 + index % 5 * 5), 8 + index % 4 * 3, -18 - index * 16);
      scene.add(cloud);
    }

    const jet = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: '#d3f36b', metalness: .48, roughness: .35, flatShading: true });
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#27342f', metalness: .65, roughness: .3, flatShading: true });
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: '#9ad9db', metalness: .68, roughness: .2, flatShading: true });
    const afterburnerFlames = [];

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 1.65);
    wingShape.lineTo(3.55, -.45);
    wingShape.lineTo(3.18, -1.42);
    wingShape.lineTo(.54, -.72);
    wingShape.lineTo(.38, -1.7);
    wingShape.lineTo(0, -1.32);
    wingShape.lineTo(-.38, -1.7);
    wingShape.lineTo(-.54, -.72);
    wingShape.lineTo(-3.18, -1.42);
    wingShape.lineTo(-3.55, -.45);
    wingShape.closePath();
    const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(wingShape, { depth: .12, bevelEnabled: false }), paint);
    wing.rotation.x = -Math.PI / 2;
    wing.position.y = -.04;
    jet.add(wing);

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(.23, .36, 3.2, 8), paint);
    fuselage.rotation.x = -Math.PI / 2;
    fuselage.position.z = -.05;
    jet.add(fuselage);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(.235, 1.05, 8), paint);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.05;
    jet.add(nose);

    for (const side of [-1, 1]) {
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, 1.4, 8), darkMetal);
      engine.rotation.x = -Math.PI / 2;
      engine.position.set(side * .38, -.08, 1.3);
      jet.add(engine);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(.135, .16, .08, 8), new THREE.MeshBasicMaterial({ color: 0xffa45b }));
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.set(side * .38, -.08, 2.04);
      jet.add(exhaust);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(.13, .78, 8), new THREE.MeshBasicMaterial({ color: 0xff873f, transparent: true, opacity: .82, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * .38, -.08, 2.52);
      flame.visible = false;
      jet.add(flame);
      afterburnerFlames.push(flame);
      const tailShape = new THREE.Shape();
      tailShape.moveTo(0, 0);
      tailShape.lineTo(side * .9, -.35);
      tailShape.lineTo(side * .62, -1.25);
      tailShape.lineTo(side * .18, -.95);
      tailShape.closePath();
      const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(tailShape, { depth: .07, bevelEnabled: false }), darkMetal);
      fin.rotation.x = -Math.PI / 2;
      fin.position.set(0, .13, 1.1);
      jet.add(fin);
    }

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(.31, 12, 8), canopyMaterial);
    canopy.scale.set(.74, .55, 1.65);
    canopy.position.set(0, .27, -1.1);
    jet.add(canopy);
    jet.position.set(0, .4, 0);
    scene.add(jet);

    const gunMaterial = new THREE.MeshStandardMaterial({ color: '#202a26', metalness: .8, roughness: .28 });
    const gunTurret = new THREE.Group();
    gunTurret.position.set(0, -.22, -1.88);
    jet.add(gunTurret);
    const gunMount = new THREE.Mesh(new THREE.BoxGeometry(.34, .15, .4), darkMetal);
    gunMount.position.z = -.1;
    gunTurret.add(gunMount);
    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, .9, 8), gunMaterial);
    gunBarrel.rotation.x = -Math.PI / 2;
    gunBarrel.position.z = -.55;
    gunTurret.add(gunBarrel);
    const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd275, transparent: true, opacity: .9 }));
    muzzleFlash.position.z = -.99;
    muzzleFlash.visible = false;
    gunTurret.add(muzzleFlash);

    const targets = [];
    const projectiles = [];
    const targetPaint = new THREE.MeshStandardMaterial({ color: '#f2784b', emissive: '#581b0c', emissiveIntensity: .35, metalness: .35, roughness: .42, flatShading: true });
    const targetTrim = new THREE.MeshStandardMaterial({ color: '#27342f', metalness: .65, roughness: .3, flatShading: true });
    const targetWingShape = new THREE.Shape();
    targetWingShape.moveTo(0, 1.1);
    targetWingShape.lineTo(2.6, -.28);
    targetWingShape.lineTo(2.25, -.78);
    targetWingShape.lineTo(.35, -.52);
    targetWingShape.lineTo(0, -.95);
    targetWingShape.lineTo(-.35, -.52);
    targetWingShape.lineTo(-2.25, -.78);
    targetWingShape.lineTo(-2.6, -.28);
    targetWingShape.closePath();
    const targetWingGeometry = new THREE.ExtrudeGeometry(targetWingShape, { depth: .1, bevelEnabled: false });
    const targetBodyGeometry = new THREE.CylinderGeometry(.2, .28, 2.1, 8);
    const targetNoseGeometry = new THREE.ConeGeometry(.21, .72, 8);
    const projectileGeometry = new THREE.CylinderGeometry(.025, .025, 1.25, 6);
    const playerProjectileMaterial = new THREE.MeshBasicMaterial({ color: '#ffe6a1', toneMapped: false });
    const enemyProjectileMaterial = new THREE.MeshBasicMaterial({ color: '#ff634f', toneMapped: false });
    const aimReticle = document.querySelector('#aim-reticle');
    const aimPointer = new THREE.Vector2();
    const aimRaycaster = new THREE.Raycaster();
    const aimWorldPoint = new THREE.Vector3();
    let triggerHeld = false;
    let fireRequested = false;
    let nextPlayerShotAt = 0;

    function spawnTarget(profile) {
      const target = new THREE.Group();
      const targetMaterial = targetPaint.clone();
      const wings = new THREE.Mesh(targetWingGeometry, targetMaterial);
      wings.rotation.x = -Math.PI / 2;
      wings.position.y = -.02;
      target.add(wings);
      const body = new THREE.Mesh(targetBodyGeometry, targetMaterial);
      body.rotation.x = -Math.PI / 2;
      target.add(body);
      const nose = new THREE.Mesh(targetNoseGeometry, targetMaterial);
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = -1.3;
      target.add(nose);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(.9, .08, .42), targetTrim);
      tail.position.set(0, .12, .8);
      target.add(tail);
      const turret = new THREE.Group();
      turret.position.set(0, .34, -.08);
      const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(.24, .3, .16, 8), targetTrim);
      turret.add(turretBase);
      const turretBarrel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .72, 8), gunMaterial);
      turretBarrel.rotation.x = -Math.PI / 2;
      turretBarrel.position.z = -.37;
      turret.add(turretBarrel);
      target.add(turret);
      target.position.set(profile.x, profile.y, -105);
      target.rotation.y = Math.PI;
      target.userData.turret = turret;
      target.userData.paint = targetMaterial;
      target.userData.velocityX = profile.velocityX;
      target.userData.velocityY = profile.velocityY;
      target.userData.health = 2;
      target.userData.nextShotAt = performance.now() + 700;
      target.userData.shotsRemaining = 3;
      scene.add(target);
      targets.push(target);
    }

    function removeTarget(index) {
      targets[index].userData.paint.dispose();
      scene.remove(targets[index]);
      targets.splice(index, 1);
    }

    function clearTargetsAndShots() {
      targets.forEach((target) => {
        scene.remove(target);
        target.userData.paint.dispose();
      });
      projectiles.forEach((projectile) => scene.remove(projectile));
      targets.length = 0;
      projectiles.length = 0;
    }

    function updateAim(event) {
      const bounds = screen.getBoundingClientRect();
      aimPointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      );
      aimReticle.style.left = `${event.clientX - bounds.left}px`;
      aimReticle.style.top = `${event.clientY - bounds.top}px`;
      screen.classList.add('aiming');
    }

    function findAimPoint() {
      camera.updateMatrixWorld(true);
      aimRaycaster.setFromCamera(aimPointer, camera);
      const targetHit = aimRaycaster.intersectObjects(targets, true)[0];
      if (targetHit) {
        aimWorldPoint.copy(targetHit.point);
        screen.classList.add('target-locked');
        return true;
      }
      screen.classList.remove('target-locked');
      const directionZ = aimRaycaster.ray.direction.z;
      if (Math.abs(directionZ) < .0001) return false;
      const distance = (-180 - aimRaycaster.ray.origin.z) / directionZ;
      if (distance <= 0) return false;
      aimRaycaster.ray.at(distance, aimWorldPoint);
      return true;
    }

    function createProjectile(origin, direction, team) {
      const material = team === 'player' ? playerProjectileMaterial : enemyProjectileMaterial;
      const weaponProfile = team === 'player' ? flight.weapons[flight.loadout.weapon] : null;
      const projectile = new THREE.Mesh(projectileGeometry, material);
      projectile.position.copy(origin);
      projectile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      projectile.userData.velocity = direction.clone().multiplyScalar(weaponProfile ? weaponProfile.speed : 74);
      projectile.userData.team = team;
      projectile.userData.damage = weaponProfile ? weaponProfile.damage : 1;
      projectile.userData.life = team === 'player' ? 2.2 : 4;
      scene.add(projectile);
      projectiles.push(projectile);
      return projectile;
    }

    function segmentDistanceSquared(start, end, point) {
      const segment = end.clone().sub(start);
      const lengthSquared = segment.lengthSq();
      const fraction = lengthSquared ? THREE.MathUtils.clamp(point.clone().sub(start).dot(segment) / lengthSquared, 0, 1) : 0;
      return point.distanceToSquared(start.clone().addScaledVector(segment, fraction));
    }

    function updatePlayerGun(now, delta) {
      if (flight.aircraft.gameOver) {
        triggerHeld = false;
        fireRequested = false;
        return;
      }
      if (!findAimPoint()) return;
      jet.updateMatrixWorld(true);
      const localAimPoint = jet.worldToLocal(aimWorldPoint.clone());
      const localAimDirection = localAimPoint.sub(gunTurret.position);
      const horizontalDistance = Math.hypot(localAimDirection.x, localAimDirection.z);
      const desiredYaw = Math.atan2(-localAimDirection.x, -localAimDirection.z);
      const desiredPitch = Math.atan2(localAimDirection.y, horizontalDistance);
      gunTurret.rotation.y = dampAngle(gunTurret.rotation.y, desiredYaw, 14, delta);
      gunTurret.rotation.x = THREE.MathUtils.damp(gunTurret.rotation.x, desiredPitch, 14, delta);
      jet.updateMatrixWorld(true);
      const shouldFire = fireRequested || triggerHeld && now >= nextPlayerShotAt;
      fireRequested = false;
      if (!shouldFire || now < nextPlayerShotAt) return;
      const muzzle = gunTurret.localToWorld(new THREE.Vector3(0, 0, -.99));
      createProjectile(muzzle, aimWorldPoint.clone().sub(muzzle).normalize(), 'player');
      muzzleFlash.visible = true;
      muzzleFlash.userData.hideAt = now + 65;
      nextPlayerShotAt = now + flight.weapons[flight.loadout.weapon].cooldown;
    }

    function dampAngle(current, target, smoothing, delta) {
      const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
      return current + difference * (1 - Math.exp(-smoothing * delta));
    }

    function kickCamera(now, strength) {
      if (reducedMotion) return;
      if (now - cameraShakeAt > 480) cameraShakeStrength = 0;
      cameraShakeAt = now;
      cameraShakeStrength = Math.max(cameraShakeStrength, strength);
    }

    screen.addEventListener('pointermove', updateAim);
    screen.addEventListener('pointerleave', () => screen.classList.remove('aiming', 'target-locked'));
    screen.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || flight.aircraft.gameOver || !screen.classList.contains('webgl-live')) return;
      event.preventDefault();
      updateAim(event);
      triggerHeld = true;
      fireRequested = true;
    });
    window.addEventListener('pointerup', () => { triggerHeld = false; });
    window.addEventListener('pointercancel', () => { triggerHeld = false; });
    window.addEventListener('blur', () => { triggerHeld = false; });

    let explosion = null;
    let explosionPlayed = false;

    function triggerExplosion() {
      jet.visible = false;
      screen.classList.add('destroyed');
      projectiles.forEach((projectile) => scene.remove(projectile));
      projectiles.length = 0;
      const group = new THREE.Group();
      group.position.copy(jet.position);
      const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xffb05c, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), coreMaterial);
      group.add(core);
      const sparks = [];
      for (let index = 0; index < 38; index++) {
        const material = new THREE.MeshBasicMaterial({ color: index % 3 ? 0xff713b : 0xffdc83, transparent: true, opacity: .95 });
        const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(.16 + Math.random() * .14, 0), material);
        const direction = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        spark.userData.velocity = direction.multiplyScalar(5 + Math.random() * 13);
        spark.userData.spin = (Math.random() - .5) * 9;
        group.add(spark);
        sparks.push(spark);
      }
      scene.add(group);
      explosion = { group, core, coreMaterial, sparks, startedAt: performance.now() };
      explosionPlayed = true;
    }

    function clearExplosion() {
      if (explosion) {
        scene.remove(explosion.group);
        explosion.core.geometry.dispose();
        explosion.coreMaterial.dispose();
        explosion.sparks.forEach((spark) => {
          spark.geometry.dispose();
          spark.material.dispose();
        });
      }
      explosion = null;
      jet.visible = true;
      screen.classList.remove('destroyed');
    }

    function resetSortie() {
      clearExplosion();
      explosionPlayed = false;
      settings.elapsed = 0;
      settings.lastHit = -2000;
      nextTargetIndex = 0;
      nextPlayerShotAt = 0;
      cameraShakeAt = -1000;
      cameraShakeStrength = 0;
      targetKillAt = -1000;
      triggerHeld = false;
      fireRequested = false;
      gunTurret.rotation.set(0, 0, 0);
      muzzleFlash.visible = false;
      terrainSegments.forEach((group) => { group.position.z = group.userData.startZ; });
      activeTerrain = -1;
      setTerrain(0);
      clearTargetsAndShots();
    }

    window.addEventListener('flightreset', resetSortie);

    function animateExplosion(now, delta) {
      if (!explosion) return;
      const age = (now - explosion.startedAt) / 1000;
      explosion.core.scale.setScalar(.25 + age * 5.2);
      explosion.coreMaterial.opacity = Math.max(0, .9 - age * .62);
      explosion.sparks.forEach((spark) => {
        spark.position.addScaledVector(spark.userData.velocity, delta);
        spark.userData.velocity.y -= delta * 5;
        spark.rotation.x += spark.userData.spin * delta;
        spark.rotation.y += spark.userData.spin * delta * .7;
        spark.material.opacity = Math.max(0, 1 - age / 2.4);
      });
      if (age > 2.4) {
        scene.remove(explosion.group);
        explosion.core.geometry.dispose();
        explosion.coreMaterial.dispose();
        explosion.sparks.forEach((spark) => {
          spark.geometry.dispose();
          spark.material.dispose();
        });
        explosion = null;
      }
    }

    function makeTerrainGeometry(terrainIndex, segmentIndex) {
      const style = terrainStyles[terrainIndex];
      const columns = 36;
      const rows = 22;
      const positions = [];
      const colors = [];
      const indices = [];
      const lowColor = new THREE.Color(style.low);
      const highColor = new THREE.Color(style.high);
      const phase = segmentIndex * 1.73;
      for (let row = 0; row <= rows; row++) {
        const z = -settings.segmentLength * row / rows;
        for (let column = 0; column <= columns; column++) {
          const x = -44 + 88 * column / columns;
          const edge = Math.max(0, (Math.abs(x) - 7) / 37);
          const ridges = Math.abs(Math.sin(x * .21 + phase + row * .38) * Math.cos(x * .075 - row * .19));
          const crags = Math.sin(x * .49 + phase * .7 + row * .3) * Math.sin(row * .7 + phase) * .8;
          const height = -5 + Math.pow(edge, style.name === 'COASTAL RUN' ? 1.4 : .62) * style.peak * (.48 + ridges) + crags * edge;
          positions.push(x, height, z);
          const elevation = THREE.MathUtils.clamp((height + 5) / (style.peak + 1), 0, 1);
          const color = lowColor.clone().lerp(highColor, elevation * .9);
          colors.push(color.r, color.g, color.b);
        }
      }
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const current = row * (columns + 1) + column;
          const next = current + columns + 1;
          indices.push(current, current + 1, next, next, current + 1, next + 1);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    }

    const terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, metalness: .02, flatShading: true, side: THREE.DoubleSide });
    const terrainSegments = [];
    for (let index = 0; index < settings.segmentCount; index++) {
      const group = new THREE.Group();
      group.position.z = -index * settings.segmentLength;
      group.userData.startZ = group.position.z;
      group.userData.segmentIndex = index;
      const mesh = new THREE.Mesh(makeTerrainGeometry(index % terrainStyles.length, index), terrainMaterial);
      group.add(mesh);
      scene.add(group);
      terrainSegments.push(group);
    }

    function setTerrain(index) {
      if (index === activeTerrain) return;
      activeTerrain = index;
      const style = terrainStyles[index];
      scene.background.set(style.sky);
      scene.fog.color.set(style.sky);
      document.querySelector('#terrain-name').textContent = style.name;
    }

    function resize() {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    let lastFrame = performance.now();
    function animate(now) {
      const delta = Math.min((now - lastFrame) / 1000, .05);
      lastFrame = now;
      const state = flight.aircraft;
      if (!state.gameOver) settings.elapsed += delta;
      if (state.gameOver && !explosionPlayed) triggerExplosion();
      const terrainIndex = Math.min(terrainStyles.length - 1, Math.floor(settings.elapsed / 32));
      setTerrain(terrainIndex);

      const speedTuning = Number(document.querySelector('#build-speed').value);
      const throttleFactor = .75 + Number(document.querySelector('#throttle').value) / 100 * .5;
      const activeMode = document.querySelector('.mode-switch button.active')?.dataset.mode;
      const modeMultiplier = { CRUISE: 1, COMBAT: 1.22, BURN: 1.58 }[activeMode] || 1;
      const boostMultiplier = activeMode === 'BURN' ? .85 + Number(document.querySelector('#build-boost').value) * .03 : 1;
      const temporaryBoost = state.boostRemaining > 0 ? 1.4 : 1;
      const travelSpeed = state.gameOver ? 0 : (settings.speed + speedTuning * .7) * throttleFactor * modeMultiplier * boostMultiplier * state.forwardSpeed * temporaryBoost;
      terrainSegments.forEach((group) => {
        if (group.position.z <= settings.segmentLength) group.position.z += travelSpeed * delta;
      });

      const width = Math.max(1, flight.width);
      const height = Math.max(1, flight.height);
      const planeX = ((state.x / width) - .5) * 17;
      const planeY = (.5 - state.y / height) * 9;
      jet.position.set(planeX, planeY + .4, 0);
      const keyboardBank = Number(state.inputs.bankLeft) - Number(state.inputs.bankRight);
      const bank = THREE.MathUtils.clamp(-state.velocityX / 1050 + keyboardBank * .34, -.72, .72);
      const pitch = THREE.MathUtils.clamp(-state.velocityY / 1650, -.3, .3);
      jet.rotation.z = THREE.MathUtils.damp(jet.rotation.z, bank, 7, delta);
      jet.rotation.x = THREE.MathUtils.damp(jet.rotation.x, pitch, 6, delta);
      jet.rotation.y = THREE.MathUtils.damp(jet.rotation.y, -bank * .22, 5, delta);
      paint.color.set(getComputedStyle(document.documentElement).getPropertyValue('--jet-paint').trim() || '#d3f36b');
      const burning = activeMode === 'BURN';
      afterburnerFlames.forEach((flame) => {
        flame.visible = burning;
        flame.scale.y = burning ? 1 : .01;
      });
      const establishingBlend = reducedMotion ? 1 : THREE.MathUtils.smoothstep(settings.elapsed, 0, 3.2);
      cameraTarget.set(planeX * .22 - bank * 1.3, 4.2 + planeY * .22 + Math.abs(bank) * .7, 10.5);
      cameraTarget.x -= (1 - establishingBlend) * 7.5;
      cameraTarget.y += (1 - establishingBlend) * 2.4;
      cameraTarget.z -= (1 - establishingBlend) * 1.6;
      const shakeAge = now - cameraShakeAt;
      const shakeEnvelope = Math.max(0, 1 - shakeAge / 480);
      const shake = cameraShakeStrength * shakeEnvelope;
      cameraShakeOffset.set(Math.sin(now * .071) * shake, Math.cos(now * .093) * shake * .7, Math.sin(now * .057) * shake * .35);
      cameraTarget.add(cameraShakeOffset);
      camera.position.lerp(cameraTarget, 1 - Math.exp(-3.2 * delta));
      cameraLookTarget.set(planeX * .12, planeY * .12, -16);
      cameraLookTarget.x -= (1 - establishingBlend) * 1.1;
      camera.lookAt(cameraLookTarget);
      camera.rotateZ(-bank * .2);
      const killPunch = reducedMotion ? 0 : Math.max(0, 1 - (now - targetKillAt) / 300);
      camera.fov = THREE.MathUtils.damp(camera.fov, 54 + Math.abs(state.velocityX) / 1050 * 8 - killPunch * 2.4, 3, delta);
      camera.updateProjectionMatrix();
      updatePlayerGun(now, delta);

      if (!state.gameOver && nextTargetIndex < targetSchedule.length && settings.elapsed >= targetSchedule[nextTargetIndex].at) {
        spawnTarget(targetSchedule[nextTargetIndex]);
        state.targetsSpawned++;
        nextTargetIndex++;
        flight.refreshHealth();
      }
      for (let index = targets.length - 1; index >= 0; index--) {
        if (state.gameOver) break;
        const target = targets[index];
        target.position.z += travelSpeed * .78 * delta;
        target.position.x += target.userData.velocityX * delta;
        target.position.y += target.userData.velocityY * delta;
        target.rotation.z = -target.userData.velocityX * .035;
        target.updateMatrixWorld(true);
        const playerLocalPosition = target.worldToLocal(jet.position.clone());
        const turretDirection = playerLocalPosition.sub(target.userData.turret.position);
        const turretHorizontal = Math.hypot(turretDirection.x, turretDirection.z);
        const turretYaw = Math.atan2(-turretDirection.x, -turretDirection.z);
        const turretPitch = Math.atan2(turretDirection.y, turretHorizontal);
        target.userData.turret.rotation.y = dampAngle(target.userData.turret.rotation.y, turretYaw, 5, delta);
        target.userData.turret.rotation.x = THREE.MathUtils.damp(target.userData.turret.rotation.x, turretPitch, 5, delta);
        target.updateMatrixWorld(true);
        if (target.userData.shotsRemaining > 0 && now >= target.userData.nextShotAt && target.position.z < -8) {
          const enemyMuzzle = target.userData.turret.localToWorld(new THREE.Vector3(0, 0, -.74));
          const playerLead = jet.position.clone().add(new THREE.Vector3(state.velocityX / width * 12, -state.velocityY / height * 7, 0));
          createProjectile(enemyMuzzle, playerLead.sub(enemyMuzzle).normalize(), 'enemy');
          target.userData.shotsRemaining--;
          target.userData.nextShotAt = now + 850;
        }
        if (target.position.z > -3) {
          if (Math.hypot(target.position.x - planeX, target.position.y - planeY) < 2.8 && now - settings.lastHit > 1000) {
            state.health = Math.max(0, state.health - 15);
            state.lastHit = now;
            settings.lastHit = now;
            kickCamera(now, .52);
            flight.refreshHealth();
            if (state.health === 0) state.gameOver = true;
          }
          removeTarget(index);
        }
      }
      for (let index = projectiles.length - 1; index >= 0; index--) {
        if (state.gameOver) break;
        const projectile = projectiles[index];
        const previousPosition = projectile.position.clone();
        projectile.position.addScaledVector(projectile.userData.velocity, delta);
        projectile.userData.life -= delta;
        let hit = false;
        if (projectile.userData.team === 'player') {
          const hitIndex = targets.findIndex((target) => segmentDistanceSquared(previousPosition, projectile.position, target.position) < 2.8 * 2.8);
          if (hitIndex !== -1) {
            const target = targets[hitIndex];
            target.userData.health -= projectile.userData.damage;
            target.userData.paint.emissive.set(target.userData.health > 0 ? '#e5b34e' : '#f2784b');
            target.userData.paint.emissiveIntensity = .9;
            state.score += 150;
            if (target.userData.health <= 0) {
              removeTarget(hitIndex);
              state.score += 350;
              state.health = Math.min(100, state.health + 5);
              flight.earnCoins(10);
              targetKillAt = now;
              kickCamera(now, .16);
            }
            flight.refreshHealth();
            hit = true;
          }
        } else if (segmentDistanceSquared(previousPosition, projectile.position, jet.position) < 1.55 * 1.55 && now - settings.lastHit > 700) {
          state.health = Math.max(0, state.health - 10);
          state.lastHit = now;
          settings.lastHit = now;
          kickCamera(now, .4);
          flight.refreshHealth();
          if (state.health === 0) state.gameOver = true;
          hit = true;
        }
        if (hit || projectile.userData.life <= 0 || projectile.position.z < -240 || projectile.position.z > 4) {
          scene.remove(projectile);
          projectiles.splice(index, 1);
        }
      }
      if (muzzleFlash.visible && now >= muzzleFlash.userData.hideAt) muzzleFlash.visible = false;

      animateExplosion(now, delta);
      renderer.render(scene, camera);
      screen.classList.add('webgl-live');
      requestAnimationFrame(animate);
    }

    requestAnimationFrame(animate);
  } catch (error) {
    renderer?.dispose();
    console.warn('3D flight renderer unavailable; using the built-in flight view.', error);
  }
}