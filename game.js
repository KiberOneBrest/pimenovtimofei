(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');

  const leftJoy = document.getElementById('left-joystick');
  const rightJoy = document.getElementById('right-joystick');
  const leftStick = leftJoy.querySelector('.stick');
  const rightStick = rightJoy.querySelector('.stick');

  const btnBomb = document.getElementById('btn-bomb');
  const btnShield = document.getElementById('btn-shield');
  const btnAuto = document.getElementById('btn-auto');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('contextmenu', e => e.preventDefault());

  const player = {
    x: canvas.width / 2,
    y: canvas.height / 2,
    r: 15,
    speed: 3,
    maxHp: 100,
    hp: 100,
    attack: 10,
    armor: 0,
    range: 150,
    coins: 0,
  };

  let keys = {};
  let moveTarget = null;
  let lastMouse = { x: canvas.width / 2, y: canvas.height / 2 };

  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) {
      moveTarget = null;
    }
  });
  window.addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener('mousemove', e => {
    lastMouse.x = e.clientX;
    lastMouse.y = e.clientY;
  });

  let enemies = [];
  let bullets = [];
  let enemyBullets = [];
  let bombs = [];
  let wave = 1;
  let enemiesToSpawn = 5;
  let enemiesAlive = 0;
  let spawnCooldown = 0;
  let gameOver = false;

  const walls = [];

  function createWalls() {
    walls.length = 0;
    const w = canvas.width;
    const h = canvas.height;
    const size = 120;
    walls.push({ x: w * 0.25 - size / 2, y: h * 0.3 - size / 2, w: size, h: size });
    walls.push({ x: w * 0.7 - size / 2, y: h * 0.25 - size / 2, w: size, h: size });
    walls.push({ x: w * 0.3 - size / 2, y: h * 0.7 - size / 2, w: size, h: size });
    walls.push({ x: w * 0.7 - size / 2, y: h * 0.65 - size / 2, w: size, h: size });
    walls.push({ x: w * 0.5 - size / 2, y: h * 0.5 - size / 2, w: size, h: size });
  }
  createWalls();
  window.addEventListener('resize', createWalls);

  function spawnEnemy(isBoss = false) {
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = Math.random() * canvas.width; y = -30; }
    else if (side === 1) { x = Math.random() * canvas.width; y = canvas.height + 30; }
    else if (side === 2) { x = -30; y = Math.random() * canvas.height; }
    else { x = canvas.width + 30; y = Math.random() * canvas.height; }

    const baseHp = 30 + wave * 5;
    const baseSpeed = 1 + wave * 0.05;
    const baseDamage = 5 + wave * 1;

    const isRanged = !isBoss && wave >= 3 && Math.random() < 0.35;

    enemies.push({
      x, y,
      r: isBoss ? 35 : 18,
      hp: isBoss ? baseHp * 5 : baseHp,
      maxHp: isBoss ? baseHp * 5 : baseHp,
      speed: isBoss ? baseSpeed * 0.8 : baseSpeed,
      damage: isBoss ? baseDamage * 2 : baseDamage,
      isBoss,
      isRanged,
      shootCd: 0
    });

    enemiesAlive++;
  }

  function startWave() {
    enemies = [];
    bullets = [];
    enemyBullets = [];
    bombs = [];
    enemiesToSpawn = 5 + wave * 2;
    enemiesAlive = 0;
    spawnCooldown = 0;
  }

  let shootCooldown = 0;
  let autoFire = true;

  canvas.addEventListener('click', e => {
    if (gameOver) return;
    shootAt(e.clientX, e.clientY);
  });

  canvas.addEventListener('mousedown', e => {
    if (gameOver) return;
    if (e.button === 2) {
      moveTarget = { x: e.clientX, y: e.clientY };
    }
  });

  function shootAt(tx, ty) {
    if (shootCooldown > 0) return;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const len = Math.hypot(dx, dy) || 1;
    bullets.push({
      x: player.x,
      y: player.y,
      vx: (dx / len) * 8,
      vy: (dy / len) * 8,
      r: 4,
      damage: player.attack,
      maxDist: player.range,
      dist: 0,
    });
    shootCooldown = 10;
  }

  function autoShoot() {
    if (!autoFire) return;
    if (shootCooldown > 0) return;
    if (enemies.length === 0) return;
    let nearest = null;
    let nearestDist = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < nearestDist && d <= player.range) {
        nearestDist = d;
        nearest = e;
      }
    }
    if (nearest) {
      shootAt(nearest.x, nearest.y);
    }
  }

  window.addEventListener('keydown', e => {
    if (gameOver) return;
    const key = e.key;
    if (key === '1' && player.coins >= 20) { player.coins -= 20; player.speed += 0.2; }
    if (key === '2' && player.coins >= 20) { player.coins -= 20; player.attack += 2; }
    if (key === '3' && player.coins >= 20) { player.coins -= 20; player.maxHp += 20; player.hp += 20; }
    if (key === '4' && player.coins >= 40) { player.coins -= 40; player.armor += 1; }
    if (key === '5' && player.coins >= 40) { player.range += 20; player.coins -= 40; }

    if (key === '7') {
      throwBomb();
    }
  });

  function throwBomb() {
    if (gameOver) return;
    let dirX = 0, dirY = -1;
    let target = null;
    let best = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < best) { best = d; target = e; }
    }
    if (target) {
      dirX = target.x - player.x;
      dirY = target.y - player.y;
      const len = Math.hypot(dirX, dirY) || 1;
      dirX /= len; dirY /= len;
    }
    bombs.push({
      x: player.x,
      y: player.y,
      vx: dirX * 5,
      vy: dirY * 5,
      r: 6,
      timer: 60,
      exploded: false
    });
  }

  let shieldActive = false;
  let shieldTimer = 0;
  let shieldCooldown = 0;

  function activateShield() {
    if (gameOver) return;
    if (shieldCooldown > 0 || shieldActive) return;
    shieldActive = true;
    shieldTimer = 120; // 2 секунды при 60 FPS
    shieldCooldown = 8 * 60; // 8 секунд
    for (const e of enemies) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 120) {
        const force = 6;
        e.x += (dx / d) * force;
        e.y += (dy / d) * force;
      }
    }
  }

  function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function resolveCircleRect(obj, r) {
    for (const w of walls) {
      if (circleRectCollide(obj.x, obj.y, r, w.x, w.y, w.w, w.h)) {
        const cx = Math.max(w.x, Math.min(obj.x, w.x + w.w));
        const cy = Math.max(w.y, Math.min(obj.y, w.y + w.h));
        const dx = obj.x - cx;
        const dy = obj.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const overlap = r - dist;
        obj.x += (dx / dist) * overlap;
        obj.y += (dy / dist) * overlap;
      }
    }
  }

  function update() {
    if (gameOver) return;

    let mx = 0, my = 0;

    if (keys['w'] || keys['arrowup']) my -= 1;
    if (keys['s'] || keys['arrowdown']) my += 1;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;

    if (mx === 0 && my === 0 && moveTarget) {
      const dx = moveTarget.x - player.x;
      const dy = moveTarget.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 5) {
        mx = dx / dist;
        my = dy / dist;
      } else {
        moveTarget = null;
      }
    }

    mx += mobileMove.x;
    my += mobileMove.y;

    const len = Math.hypot(mx, my) || 1;
    if (mx !== 0 || my !== 0) {
      mx /= len; my /= len;
      player.x += mx * player.speed;
      player.y += my * player.speed;
    }

    player.x = Math.max(player.r, Math.min(canvas.width - player.r, player.x));
    player.y = Math.max(player.r, Math.min(canvas.height - player.r, player.y));

    resolveCircleRect(player, player.r);

    if (enemiesToSpawn > 0) {
      if (spawnCooldown <= 0) {
        const isBossWave = (wave % 10 === 0);
        spawnEnemy(isBossWave && enemiesToSpawn === 1);
        enemiesToSpawn--;
        spawnCooldown = 30;
      } else spawnCooldown--;
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      if (e.isRanged && d < 260) {
        if (e.shootCd <= 0) {
          const vx = (dx / d) * 3;
          const vy = (dy / d) * 3;
          enemyBullets.push({
            x: e.x,
            y: e.y,
            vx,
            vy,
            r: 4,
            damage: e.damage
          });
          e.shootCd = 90;
        } else {
          e.shootCd--;
        }
        e.x += (dx / d) * (e.speed * 0.3);
        e.y += (dy / d) * (e.speed * 0.3);
      } else {
        e.x += (dx / d) * e.speed;
        e.y += (dy / d) * e.speed;
      }

      resolveCircleRect(e, e.r);

      if (Math.hypot(player.x - e.x, player.y - e.y) < player.r + e.r) {
        if (!shieldActive) {
          const dmg = Math.max(1, e.damage - player.armor);
          player.hp -= dmg * 0.1;
          if (player.hp <= 0) { player.hp = 0; gameOver = true; }
        }
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.x += b.vx;
      b.y += b.vy;

      let hitWall = false;
      for (const w of walls) {
        if (b.x > w.x && b.x < w.x + w.w && b.y > w.y && b.y < w.y + w.h) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        enemyBullets.splice(i, 1);
        continue;
      }

      if (Math.hypot(b.x - player.x, b.y - player.y) < player.r + b.r) {
        if (!shieldActive) {
          const dmg = Math.max(1, b.damage - player.armor);
          player.hp -= dmg;
          if (player.hp <= 0) { player.hp = 0; gameOver = true; }
        }
        enemyBullets.splice(i, 1);
      } else if (b.x < -20 || b.x > canvas.width + 20 || b.y < -20 || b.y > canvas.height + 20) {
        enemyBullets.splice(i, 1);
      }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx;
      b.y += b.vy;
      b.dist += Math.hypot(b.vx, b.vy);

      let hitWall = false;
      for (const w of walls) {
        if (b.x > w.x && b.x < w.x + w.w && b.y > w.y && b.y < w.y + w.h) {
          hitWall = true;
          break;
        }
      }
      if (hitWall || b.dist > b.maxDist) {
        bullets.splice(i, 1);
        continue;
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.hypot(b.x - e.x, b.y - e.y) < b.r + e.r) {
          e.hp -= b.damage;
          bullets.splice(i, 1);
          if (e.hp <= 0) {
            enemies.splice(j, 1);
            enemiesAlive--;
            player.coins += e.isBoss ? 100 : 5;
          }
          break;
        }
      }
    }

    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i];
      if (!bomb.exploded) {
        bomb.x += bomb.vx;
        bomb.y += bomb.vy;
        bomb.timer--;
        resolveCircleRect(bomb, bomb.r);
        if (bomb.timer <= 0) {
          bomb.exploded = true;
          const radius = 80;
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            const d = Math.hypot(e.x - bomb.x, e.y - bomb.y);
            if (d <= radius) {
              e.hp -= player.attack * 3;
              if (e.hp <= 0) {
                enemies.splice(j, 1);
                enemiesAlive--;
                player.coins += e.isBoss ? 100 : 5;
              }
            }
          }
        }
      } else {
        bombs.splice(i, 1);
      }
    }

    if (shieldActive) {
      shieldTimer--;
      if (shieldTimer <= 0) {
        shieldActive = false;
      }
    }
    if (shieldCooldown > 0) shieldCooldown--;

    autoShoot();

    if (enemiesToSpawn === 0 && enemiesAlive <= 0 && enemies.length === 0) {
      wave++;
      startWave();
    }

    if (shootCooldown > 0) shootCooldown--;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#333';
    for (const w of walls) {
      ctx.fillRect(w.x, w.y, w.w, w.h);
    }

    ctx.fillStyle = shieldActive ? '#81d4fa' : '#4caf50';
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    if (shieldActive) {
      ctx.strokeStyle = 'rgba(129,212,250,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    const hpBarWidth = 140;
    const hpRatio = player.hp / player.maxHp;
    ctx.fillStyle = '#000';
    ctx.fillRect(10, canvas.height - 25, hpBarWidth, 15);
    ctx.fillStyle = '#f44336';
    ctx.fillRect(10, canvas.height - 25, hpBarWidth * hpRatio, 15);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(10, canvas.height - 25, hpBarWidth, 15);

    for (const e of enemies) {
      ctx.fillStyle = e.isBoss ? '#ff9800' : (e.isRanged ? '#03a9f4' : '#e91e63');
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();

      const w = e.r * 2;
      const ratio = e.hp / e.maxHp;
      ctx.fillStyle = '#000';
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, w, 4);
      ctx.fillStyle = '#f44336';
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, w * ratio, 4);
    }

    ctx.fillStyle = '#fff';
    for (const b of bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffeb3b';
    for (const b of enemyBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const bomb of bombs) {
      if (!bomb.exploded) {
        ctx.fillStyle = '#ff5722';
        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, bomb.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,87,34,0.5)';
        ctx.beginPath();
        ctx.arc(bomb.x, bomb.y, 80, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ui.innerText =
      `Волна: ${wave}\n` +
      `HP: ${player.hp.toFixed(0)} / ${player.maxHp}\n` +
      `Скорость: ${player.speed.toFixed(1)}  Атака: ${player.attack}  Броня: ${player.armor}  Дальность: ${player.range}\n` +
      `Монеты: ${player.coins}\n` +
      `Управление: ПК — WASD/мышь/ПКМ, Телефон — джойстики, 💣, 🛡, AUTO\n` +
      (gameOver ? 'Игра окончена. Обнови страницу.' : (autoFire ? 'Автострельба: ВКЛ' : 'Автострельба: ВЫКЛ'));

  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  const mobileMove = { x: 0, y: 0 };
  const mobileShootDir = { x: 0, y: 0 };

  function setupJoystick(joyElem, stickElem, callbackVec) {
    let active = false;
    let id = null;
    const rect = () => joyElem.getBoundingClientRect();
    const maxRadius = rect().width / 2;

    function handleStart(e) {
      for (const t of e.changedTouches) {
        const r = rect();
        if (t.clientX >= r.left && t.clientX <= r.right &&
            t.clientY >= r.top && t.clientY <= r.bottom) {
          if (!active) {
            active = true;
            id = t.identifier;
          }
        }
      }
    }

    function handleMove(e) {
      if (!active) return;
      for (const t of e.changedTouches) {
        if (t.identifier === id) {
          const r = rect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          let dx = t.clientX - cx;
          let dy = t.clientY - cy;
          const dist = Math.hypot(dx, dy);
          let nx = 0, ny = 0;
          if (dist > 0) {
            const clamped = Math.min(dist, maxRadius - 10);
            nx = dx / dist;
            ny = dy / dist;
            dx = nx * clamped;
            dy = ny * clamped;
          }
          stickElem.style.transform = `translate(${dx}px, ${dy}px)`;
          callbackVec.x = nx;
          callbackVec.y = ny;
        }
      }
    }

    function handleEnd(e) {
      if (!active) return;
      for (const t of e.changedTouches) {
        if (t.identifier === id) {
          active = false;
          id = null;
          stickElem.style.transform = 'translate(-50%, -50%)';
          callbackVec.x = 0;
          callbackVec.y = 0;
        }
      }
    }

    window.addEventListener('touchstart', handleStart, { passive: false });
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('touchend', handleEnd, { passive: false });
    window.addEventListener('touchcancel', handleEnd, { passive: false });
  }

  setupJoystick(leftJoy, leftStick, mobileMove);
  setupJoystick(rightJoy, rightStick, mobileShootDir);

  function updateMobileShooting() {
    if (mobileShootDir.x !== 0 || mobileShootDir.y !== 0) {
      if (shootCooldown <= 0) {
        const tx = player.x + mobileShootDir.x * 100;
        const ty = player.y + mobileShootDir.y * 100;
        shootAt(tx, ty);
      }
    }
  }

  const _oldUpdate = update;
  update = function() {
    _oldUpdate();
    updateMobileShooting();
  };

  btnBomb.addEventListener('click', () => {
    throwBomb();
  });

  btnShield.addEventListener('click', () => {
    activateShield();
  });

  btnAuto.addEventListener('click', () => {
    autoFire = !autoFire;
    if (autoFire) {
      btnAuto.classList.remove('auto-off');
    } else {
      btnAuto.classList.add('auto-off');
    }
  });

  startWave();
  loop();
})();
