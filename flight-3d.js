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
    const settings = { segmentLength: 64, segmentCount: 7, speed: 23, elapsed: 0, nextRing: 1.8, lastHit: -2000 };
    const terrainStyles = [
      { name: 'ALPINE PASS', sky: '#8faeae', low: '#304b48', high: '#8d9a8b', peak: 12 },
      { name: 'RED CANYON', sky: '#d8946f', low: '#613d36', high: '#bd7758', peak: 10 },
      { name: 'ARCTIC RIDGE', sky: '#a7c3ca', low: '#465c68', high: '#d3ddd8', peak: 13 },
      { name: 'COASTAL RUN', sky: '#77aeb2', low: '#286064', high: '#81a18e', peak: 5 }
    ];
    let activeTerrain = -1;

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
    const clouds = [];
    for (let index = 0; index < 11; index++) {
      const cloud = new THREE.Group();
      for (let puff = 0; puff < 3; puff++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), cloudMaterial);
        mesh.scale.set(2.4 + (puff % 2), .48 + (puff % 2) * .16, .8);
        mesh.position.set(puff * 1.7 - 1.7, puff % 2 ? .18 : 0, 0);
        cloud.add(mesh);
      }
      cloud.position.set((index % 2 ? -1 : 1) * (22 + index % 4 * 5), 8 + index % 3 * 3, -18 - index * 24);
      cloud.userData.speed = .7 + index % 3 * .15;
      scene.add(cloud);
      clouds.push(cloud);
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
    let explosion = null;
    let hasExploded = false;

    function triggerExplosion() {
      jet.visible = false;
      screen.classList.add('destroyed');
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
      hasExploded = true;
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
      hasExploded = false;
      jet.visible = true;
      screen.classList.remove('destroyed');
    }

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
      group.userData.segmentIndex = index;
      const mesh = new THREE.Mesh(makeTerrainGeometry(index % terrainStyles.length, index), terrainMaterial);
      group.add(mesh);
      scene.add(group);
      terrainSegments.push(group);
    }

    const ringGeometry = new THREE.TorusGeometry(4.2, .16, 8, 48);
    const ringMaterial = new THREE.MeshStandardMaterial({ color: '#ff9468', emissive: '#5d1d0d', emissiveIntensity: .65, metalness: .25, roughness: .35 });
    const rings = [];

    function spawnRing() {
      const ring = new THREE.Mesh(ringGeometry, ringMaterial.clone());
      ring.position.set((Math.random() - .5) * 12, Math.random() * 5.6 - 2.8, -105);
      ring.userData.checked = false;
      scene.add(ring);
      rings.push(ring);
    }

    function setTerrain(index) {
      if (index === activeTerrain) return;
      activeTerrain = index;
      const style = terrainStyles[index];
      scene.background.set(style.sky);
      scene.fog.color.set(style.sky);
      document.querySelector('#terrain-name').textContent = style.name;
      terrainSegments.forEach((group) => {
        const mesh = group.children[0];
        mesh.geometry.dispose();
        mesh.geometry = makeTerrainGeometry(index, group.userData.segmentIndex);
      });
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
      settings.elapsed += delta;
      const state = flight.aircraft;
      if (state.gameOver && !hasExploded) triggerExplosion();
      if (!state.gameOver && hasExploded) {
        clearExplosion();
        settings.elapsed = 0;
        settings.nextRing = 1.8;
        settings.lastHit = -2000;
        rings.forEach((ring) => {
          scene.remove(ring);
          ring.material.dispose();
        });
        rings.length = 0;
      }
      const terrainIndex = Math.floor(settings.elapsed / 16) % terrainStyles.length;
      setTerrain(terrainIndex);

      const speedTuning = Number(document.querySelector('#build-speed').value);
      const travelSpeed = settings.speed + speedTuning * .7;
      terrainSegments.forEach((group) => {
        group.position.z += travelSpeed * delta;
        if (group.position.z > settings.segmentLength) {
          group.position.z -= settings.segmentLength * settings.segmentCount;
          group.userData.segmentIndex += settings.segmentCount;
          const mesh = group.children[0];
          mesh.geometry.dispose();
          mesh.geometry = makeTerrainGeometry(terrainIndex, group.userData.segmentIndex);
        }
      });

      const width = Math.max(1, flight.width);
      const height = Math.max(1, flight.height);
      const planeX = ((state.x / width) - .5) * 17;
      const planeY = (.5 - state.y / height) * 9;
      jet.position.set(planeX, planeY + .4, 0);
      const bank = THREE.MathUtils.clamp(-state.velocityX / 1050, -.62, .62);
      const pitch = THREE.MathUtils.clamp(-state.velocityY / 1650, -.3, .3);
      jet.rotation.z = THREE.MathUtils.damp(jet.rotation.z, bank, 7, delta);
      jet.rotation.x = THREE.MathUtils.damp(jet.rotation.x, pitch, 6, delta);
      jet.rotation.y = THREE.MathUtils.damp(jet.rotation.y, -bank * .22, 5, delta);
      paint.color.set(getComputedStyle(document.documentElement).getPropertyValue('--jet-paint').trim() || '#d3f36b');
      const activeMode = document.querySelector('.mode-switch button.active')?.dataset.mode;
      const burning = activeMode === 'BURN';
      afterburnerFlames.forEach((flame, index) => {
        flame.visible = burning;
        flame.scale.y = burning ? .8 + Math.sin(now * .025 + index) * .25 : .01;
      });
      clouds.forEach((cloud) => {
        cloud.position.z += travelSpeed * cloud.userData.speed * delta;
        if (cloud.position.z > 18) cloud.position.z = -190 - Math.random() * 45;
      });
      const cameraShake = now - state.lastHit < 420 ? Math.sin(now * .045) * .14 : 0;
      cameraTarget.set(planeX * .22 - bank * 1.3, 4.2 + planeY * .22 + Math.abs(bank) * .7 + cameraShake, 10.5);
      camera.position.lerp(cameraTarget, 1 - Math.exp(-3.2 * delta));
      cameraLookTarget.set(planeX * .12, planeY * .12, -16);
      camera.lookAt(cameraLookTarget);
      camera.rotateZ(-bank * .2);
      camera.fov = THREE.MathUtils.damp(camera.fov, 54 + Math.abs(state.velocityX) / 1050 * 8, 3, delta);
      camera.updateProjectionMatrix();

      if (settings.elapsed >= settings.nextRing) {
        spawnRing();
        settings.nextRing += Math.max(1.05, 1.9 - settings.elapsed * .006);
      }
      for (let index = rings.length - 1; index >= 0; index--) {
        const ring = rings[index];
        ring.position.z += travelSpeed * delta;
        ring.rotation.z += delta * .35;
        if (ring.position.z > -1 && !ring.userData.checked) {
          ring.userData.checked = true;
          const gateDistance = Math.hypot(ring.position.x - planeX, ring.position.y - planeY);
          if (gateDistance < 2.8) {
            ring.material.color.set('#d3f36b');
            ring.material.emissive.set('#5b7022');
            state.score += 250;
            flight.refreshHealth();
          } else if (gateDistance < 4.8) {
            if (now - settings.lastHit > 1000) {
              ring.material.color.set('#f2784b');
              ring.material.emissive.set('#702713');
              state.health = Math.max(0, state.health - 10);
              state.lastHit = now;
              settings.lastHit = now;
              flight.refreshHealth();
              if (state.health === 0) state.gameOver = true;
            }
          }
        }
        if (ring.position.z > 14) {
          scene.remove(ring);
          ring.material.dispose();
          rings.splice(index, 1);
        }
      }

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