import { useEffect, useRef, useState } from 'react';
import { images } from './assets';
import { generateMap, TILE_SIZE, Tile, Room } from './MapGen';
import type { GameStats } from '../pages/GameContainer';
import { useCanvasScene } from '../hooks/use-canvas-scene';
import { createKeyboardState, createMouseState } from './input';
import { advanceParticles, advancePopups, addPopup, spawnBurst, type Particle, type Popup } from './fx';
import { angleBetween, distance, vectorFromAngle } from './geometry';
import {
  createOffscreenCanvas,
  drawMeter,
  drawPixelText,
  drawRadialGlow,
  drawTorch,
  fillCircle,
  fillRect,
  strokeRect,
  withTransform,
} from './render';
import { PixelHeading, ScreenOverlay } from '../components/ScreenOverlay';

type GameCanvasProps = {
  onGameOver: (stats: GameStats) => void;
};

export function GameCanvas({ onGameOver }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const pausedRef = useRef(isPaused);
  pausedRef.current = isPaused;

  useEffect(() => {
    const handleKeyPause = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPaused(p => !p);
    };
    window.addEventListener('keydown', handleKeyPause);
    return () => window.removeEventListener('keydown', handleKeyPause);
  }, []);

  useCanvasScene(
    canvasRef,
    (ctx, canvas) => {
      // Offscreen light mask created once to avoid GC stutters
      const { canvas: lightMask, ctx: lctx } = createOffscreenCanvas(
        canvas.width,
        canvas.height,
      );

      let map = generateMap();
      let floor = 1;
      let camera = { x: map.startPos.x, y: map.startPos.y };

      let player = {
        x: map.startPos.x, y: map.startPos.y,
        vx: 0, vy: 0, w: 32, h: 48,
        speed: 3, hp: 100, maxHp: 100, atk: 15,
        level: 1, xp: 0, nextXp: 50,
        facingLeft: false,
        rollTimer: 0, rollCd: 0,
        attackTimer: 0, attackDir: 0,
        invincTimer: 0,
        weaponName: 'Wooden Sword'
      };

      let enemies: any[] = [];
      let projectiles: any[] = [];
      let particles: Particle[] = [];
      let drops: any[] = [];
      let popups: Popup[] = [];

      let kills = 0;
      let damageDealt = 0;
      let hitFlashTimer = 0;
      let levelUpTimer = 0;

      const keyboard = createKeyboardState();
      const mouse = createMouseState(canvas);

      const spawnEnemies = () => {
        enemies = [];
        map.rooms.forEach((room, i) => {
          if (i === 0) return;
          if (room.isBoss) {
            enemies.push({
              id: Math.random(), type: 'Boss',
              x: room.cx * TILE_SIZE, y: room.cy * TILE_SIZE,
              w: 48, h: 64, hp: 300 + floor*50, maxHp: 300 + floor*50, atk: 20 + floor*2, speed: 1.2,
              vx: 0, vy: 0, state: 'idle', timer: 0, flashCount: 0
            });
            for(let j=0; j<3; j++) spawnRandomEnemy(room);
          } else {
            const count = Math.floor(Math.random() * 3) + 2 + Math.floor(floor/2);
            for(let j=0; j<count; j++) spawnRandomEnemy(room);
          }
        });
      };

      const spawnRandomEnemy = (room: Room) => {
        const r = Math.random();
        let type = 'Zombie';
        let w = 32, h = 48, hp = 30, atk = 8, speed = 1.2;
        if (r > 0.8) { type = 'Creeper'; hp = 20; speed = 2.2; }
        else if (r > 0.5) { type = 'Skeleton'; hp = 20; atk = 12; speed = 1.5; }
        else if (r > 0.3) { type = 'Spider'; w = 40; h = 20; hp = 15; atk = 10; speed = 2.8; }

        hp *= (1 + (floor-1)*0.4);
        atk *= (1 + (floor-1)*0.2);

        enemies.push({
          id: Math.random(), type,
          x: room.x * TILE_SIZE + Math.random() * room.w * TILE_SIZE,
          y: room.y * TILE_SIZE + Math.random() * room.h * TILE_SIZE,
          w, h, hp, maxHp: hp, atk, speed, vx: 0, vy: 0, state: 'idle', timer: 0, flashCount: 0
        });
      };

      spawnEnemies();

      const isWall = (px: number, py: number) => {
        const tx = Math.floor(px / TILE_SIZE);
        const ty = Math.floor(py / TILE_SIZE);
        if (tx < 0 || tx >= map.width || ty < 0 || ty >= map.height) return true;
        return map.grid[ty][tx] === Tile.WALL;
      };

      const checkBoxCollision = (cx: number, cy: number, w: number, h: number) => {
        return isWall(cx - w/2, cy - h/2) || 
               isWall(cx + w/2, cy - h/2) || 
               isWall(cx - w/2, cy + h/2) || 
               isWall(cx + w/2, cy + h/2);
      };

      const moveEntityWithCollision = (ent: any) => {
        const boxW = Math.min(ent.w * 0.8, TILE_SIZE - 2);
        const boxH = Math.min(ent.h * 0.5, TILE_SIZE - 2);

        if (!checkBoxCollision(ent.x + ent.vx, ent.y - boxH/2, boxW, boxH)) {
          ent.x += ent.vx;
        }
        if (!checkBoxCollision(ent.x, ent.y + ent.vy - boxH/2, boxW, boxH)) {
          ent.y += ent.vy;
        }
      };

      const damagePlayer = (amt: number) => {
        if (player.invincTimer > 0) return;
        player.hp -= amt;
        player.invincTimer = 0.5;
        hitFlashTimer = 0.3;
      };

      const addXp = (amt: number) => {
        player.xp += amt;
        if (player.xp >= player.nextXp) {
           player.xp -= player.nextXp;
           player.level++;
           player.nextXp = Math.floor(player.nextXp * 1.5);
           player.maxHp += 10;
           player.hp = player.maxHp;
           player.atk += 2;
           levelUpTimer = 1.0;
        }
      };

      const nextFloor = () => {
        floor++;
        map = generateMap();
        player.x = map.startPos.x;
        player.y = map.startPos.y;
        camera = { x: player.x, y: player.y };
        spawnEnemies();
        projectiles = [];
        particles = [];
        drops = [];
        addPopup(popups, `Floor ${floor}`, player.x, player.y - 50, '#0ff', 2);
      };

      const frame = (_time: number, dt: number) => {
        if (player.hp <= 0) {
          onGameOver({ floors: floor, kills, damage: damageDealt });
          return false;
        }

        // Input / Movement
        const { dx, dy } = keyboard.moveVector();
        const isMoving = dx !== 0 || dy !== 0;
        if (isMoving) player.facingLeft = dx < 0;

        if (player.rollCd > 0) player.rollCd -= dt;
        if (player.rollTimer > 0) player.rollTimer -= dt;
        if (keyboard.pressed.roll && player.rollCd <= 0 && isMoving) {
          player.rollTimer = 0.4;
          player.rollCd = 1.0;
        }

        const speed = player.rollTimer > 0 ? player.speed * 2 : player.speed;
        player.vx = dx * speed * 60 * dt;
        player.vy = dy * speed * 60 * dt;
        moveEntityWithCollision(player);

        if (player.rollTimer > 0) {
           particles.push({ x: player.x, y: player.y, vx: 0, vy: -5, life: 0.3, c: '#555', s: 4 });
        }

        // Attack
        if (player.attackTimer > 0) player.attackTimer -= dt;
        if (player.invincTimer > 0) player.invincTimer -= dt;

        if (mouse.down && player.attackTimer <= 0 && player.rollTimer <= 0) {
          player.attackTimer = 0.35;
          const mx = mouse.x + camera.x - canvas.width/2;
          const my = mouse.y + camera.y - canvas.height/2;
          player.attackDir = Math.atan2(my - (player.y - 12), mx - player.x);

          enemies.forEach(e => {
            if (distance(e, player) < 80) {
              const angle = angleBetween(player, e);
              let angleDiff = Math.abs(angle - player.attackDir);
              if (angleDiff > Math.PI) angleDiff = 2*Math.PI - angleDiff;
              if (angleDiff < Math.PI / 2) {
                 e.hp -= player.atk;
                 damageDealt += player.atk;
                 const knockback = vectorFromAngle(player.attackDir, 12);
                 e.vx = knockback.x;
                 e.vy = knockback.y;
                 addPopup(popups, player.atk.toString(), e.x, e.y - 30, '#fff');
                 e.flashCount = 0.15; 
              }
            }
          });
        }

        // Update Enemies
        enemies = enemies.filter(e => {
          if (e.hp <= 0) {
            kills++;
            const xpAmount = e.type === 'Boss' ? 100 : e.type === 'Creeper' ? 20 : 12;
            drops.push({ type: 'xp', x: e.x, y: e.y, value: xpAmount, time: 0 });
            if (e.type === 'Boss' || Math.random() > 0.85) {
              drops.push({ type: 'health', x: e.x + 10, y: e.y + 10, time: 0 });
            }

            spawnBurst(particles, {
              x: e.x, y: e.y, count: 10, spread: 15, life: 1, randomLife: true, size: 5,
              color: e.type === 'Spider' ? '#e74c3c' : e.type === 'Skeleton' ? '#fff' : '#2ecc71',
            });
            return false;
          }

          if (e.flashCount > 0) e.flashCount -= dt;
          e.timer -= dt;

          const dist = distance(player, e);
          if (dist < 250) e.state = 'chase';
          else e.state = 'idle';

          let ex = 0, ey = 0;
          if (e.state === 'chase') {
             const ang = angleBetween(e, player);
             if (e.type === 'Skeleton' || e.type === 'Boss') {
               if (dist > 150) { ex = Math.cos(ang); ey = Math.sin(ang); } 
               else if (dist < 100) { ex = -Math.cos(ang); ey = -Math.sin(ang); }

               if (e.timer <= 0) {
                 e.timer = e.type === 'Boss' ? 1.5 : 2;
                 const angles = e.type === 'Boss' ? [ang - 0.2, ang, ang + 0.2] : [ang];
                 const projSpeed = e.type === 'Boss' ? 5 : 4;
                 angles.forEach(a => {
                   const v = vectorFromAngle(a, projSpeed);
                   projectiles.push({ x: e.x, y: e.y, vx: v.x, vy: v.y, life: 3, fromEnemy: true, dmg: e.atk });
                 });
               }
             } else if (e.type === 'Creeper') {
               if (dist < 50) { e.state = 'explode'; e.timer = 1.2; }
               else { ex = Math.cos(ang); ey = Math.sin(ang); }
             } else {
               ex = Math.cos(ang); ey = Math.sin(ang);
             }
          } else if (e.state === 'idle') {
             if (e.timer <= 0) {
               e.timer = 2; e.ang = Math.random() * Math.PI * 2;
             }
             ex = Math.cos(e.ang) * 0.5; ey = Math.sin(e.ang) * 0.5;
          }

          if (e.state === 'explode') {
            ex = 0; ey = 0;
            if (e.timer <= 0) {
               if (dist < 90) damagePlayer(40);
               spawnBurst(particles, { x: e.x, y: e.y, count: 30, spread: 20, life: 1, color: '#fff', size: 8 });
               return false;
            }
          }

          e.vx += ex * e.speed * dt * 25;
          e.vy += ey * e.speed * dt * 25;
          e.vx *= 0.8; 
          e.vy *= 0.8;
          moveEntityWithCollision(e);

          if (dist < 40 && e.state === 'chase' && (e.type === 'Zombie' || e.type === 'Spider')) {
             if (e.timer <= 0) {
               e.timer = 1;
               damagePlayer(e.atk);
             }
          }
          return true;
        });

        // Projectiles
        projectiles = projectiles.filter(p => {
          p.x += p.vx; p.y += p.vy; p.life -= dt;
          if (p.life <= 0 || isWall(p.x, p.y)) return false;
          if (p.fromEnemy && player.rollTimer <= 0 && distance(p, player) < 20) {
             damagePlayer(p.dmg);
             return false;
          }
          return true;
        });

        // Drops
        drops = drops.filter(d => {
          d.time += dt;
          const dist = distance(player, d);
          if (dist < 30) {
            if (d.type === 'xp') addXp(d.value);
            if (d.type === 'health') {
               player.hp = Math.min(player.maxHp, player.hp + 30);
               addPopup(popups, '+30 HP', player.x, player.y - 30, '#0f0', 1.5);
            }
            return false;
          }
          if (dist < 120 && d.type === 'xp') {
            d.x += (player.x - d.x) * dt * 6;
            d.y += (player.y - d.y) * dt * 6;
          }
          return true;
        });

        // Chests
        map.chests = map.chests.filter(c => {
          if (distance(player, c) < 40) {
            if (Math.random() > 0.5) {
              player.atk += 5;
              player.weaponName = 'Iron Sword';
              addPopup(popups, 'Weapon Upgraded!', player.x, player.y - 40, '#0ff', 2);
            } else {
              player.hp = player.maxHp;
              addPopup(popups, 'Max Health Restored!', player.x, player.y - 40, '#0f0', 2);
            }
            spawnBurst(particles, { x: c.x, y: c.y, count: 15, spread: 8, life: 1, color: '#ffd700', size: 5, upward: true });
            return false;
          }
          return true;
        });

        // Stairs
        const bossRoom = map.rooms.find(r=>r.isBoss);
        const bossRoomCenter = bossRoom
          ? { x: bossRoom.cx * TILE_SIZE, y: bossRoom.cy * TILE_SIZE }
          : null;
        if (bossRoomCenter && distance(player, bossRoomCenter) < 60) {
          if (enemies.length <= Math.floor(floor * 2)) {
            nextFloor();
          } else if (Math.random() < 0.05) {
            addPopup(popups, 'Clear enemies first!', bossRoomCenter.x, bossRoomCenter.y - 40, '#f00');
          }
        }

        // Particles & Popups
        particles = advanceParticles(particles, dt);
        popups = advancePopups(popups, dt);

        if (hitFlashTimer > 0) hitFlashTimer -= dt;
        if (levelUpTimer > 0) levelUpTimer -= dt;

        // Camera lerp
        camera.x += (player.x - camera.x) * 0.1;
        camera.y += (player.y - camera.y) * 0.1;

        // ----------- DRAW -----------
        fillRect(ctx, '#050505', 0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.translate(Math.floor(canvas.width/2 - camera.x), Math.floor(canvas.height/2 - camera.y));

        const startX = Math.max(0, Math.floor((camera.x - canvas.width/2) / TILE_SIZE) - 1);
        const endX = Math.min(map.width, Math.floor((camera.x + canvas.width/2) / TILE_SIZE) + 1);
        const startY = Math.max(0, Math.floor((camera.y - canvas.height/2) / TILE_SIZE) - 1);
        const endY = Math.min(map.height, Math.floor((camera.y + canvas.height/2) / TILE_SIZE) + 1);

        for (let y = startY; y < endY; y++) {
          for (let x = startX; x < endX; x++) {
            const tile = map.grid[y][x];
            const px = x * TILE_SIZE;
            const py = y * TILE_SIZE;
            if (tile === Tile.FLOOR) {
              fillRect(ctx, '#222', px, py, TILE_SIZE, TILE_SIZE);
              strokeRect(ctx, '#1a1a1a', px, py, TILE_SIZE, TILE_SIZE);
            } else {
              fillRect(ctx, '#0d0d0d', px, py, TILE_SIZE, TILE_SIZE);
              strokeRect(ctx, '#151515', px+1, py+1, TILE_SIZE-2, TILE_SIZE-2);
            }
          }
        }

        if (bossRoomCenter) {
          const { x: sx, y: sy } = bossRoomCenter;
          fillRect(ctx, '#000', sx - 20, sy - 20, 40, 40);
          ctx.fillStyle = '#222';
          ctx.beginPath(); ctx.moveTo(sx - 10, sy - 10); ctx.lineTo(sx + 10, sy - 10); ctx.lineTo(sx, sy + 10); ctx.fill();
        }

        drops.forEach(d => {
          const bob = Math.sin(d.time * 5) * 4;
          if (d.type === 'xp') {
            fillCircle(ctx, '#0ff', d.x, d.y + bob, 4);
          } else {
            fillRect(ctx, '#e74c3c', d.x - 5, d.y - 5 + bob, 10, 10);
          }
        });

        map.chests.forEach(c => {
          fillRect(ctx, '#5c4033', c.x - 15, c.y - 12, 30, 24);
          fillRect(ctx, '#3a2517', c.x - 15, c.y - 6, 30, 2);
          fillRect(ctx, '#ffd700', c.x - 4, c.y - 4, 8, 4);
        });

        enemies.forEach(e => {
          withTransform(ctx, () => {
            ctx.translate(e.x, e.y);
            if (e.flashCount > 0) ctx.globalCompositeOperation = 'lighter';

            if (e.type === 'Zombie') {
              fillRect(ctx, '#4a7c3f', -e.w/2, -e.h, e.w, e.h);
              fillRect(ctx, '#2c3e50', -e.w/2, -e.h/2, e.w, e.h/2);
            } else if (e.type === 'Skeleton') {
              fillRect(ctx, '#e8e8d0', -e.w/2, -e.h, e.w, e.h);
              ctx.fillStyle = '#8B4513'; ctx.beginPath(); ctx.arc(0, -e.h/2, 12, -Math.PI/2, Math.PI/2); ctx.stroke();
            } else if (e.type === 'Spider') {
              fillRect(ctx, '#111', -e.w/2 - 6, -6, 12, 3);
              fillRect(ctx, '#111', e.w/2 - 6, -6, 12, 3);
              fillRect(ctx, '#c0392b', -e.w/2, -e.h, e.w, e.h);
              fillRect(ctx, '#f00', -5, -e.h+4, 4, 4);
              fillRect(ctx, '#f00', 1, -e.h+4, 4, 4);
            } else if (e.type === 'Creeper') {
              const body = e.state === 'explode' && Math.sin(e.timer*30) > 0 ? '#fff' : '#27ae60';
              fillRect(ctx, body, -e.w/2, -e.h, e.w, e.h);
              fillRect(ctx, '#000', -6, -e.h+8, 4, 4);
              fillRect(ctx, '#000', 2, -e.h+8, 4, 4);
              fillRect(ctx, '#000', -2, -e.h+14, 4, 6);
            } else if (e.type === 'Boss') {
              ctx.shadowColor = '#9b59b6'; ctx.shadowBlur = 20;
              fillRect(ctx, '#e8e8d0', -e.w/2, -e.h, e.w, e.h);
              ctx.shadowBlur = 0;
              fillRect(ctx, '#f1c40f', -15, -e.h-12, 30, 12);
            }

            if (e.hp < e.maxHp) {
              drawMeter(ctx, {
                x: -15, y: -e.h - 12, w: 30, h: 4,
                ratio: e.hp / e.maxHp, fill: '#2ecc71', track: '#e74c3c',
              });
            }
          });
        });

        // Player
        withTransform(ctx, () => {
          ctx.translate(player.x, player.y);
          if (player.invincTimer > 0 && Math.sin(Date.now()/30)>0) ctx.globalAlpha = 0.5;
          if (player.facingLeft) ctx.scale(-1, 1);

          const skin = images.steveSkin;
          if (skin) {
            ctx.drawImage(skin, 8, 8, 8, 8, -16, -24, 32, 32); 
            ctx.drawImage(skin, 20, 20, 8, 12, -16, 8, 32, 24); 
          } else {
            fillRect(ctx, '#3498db', -16, -24, 32, 48);
          }

          if (player.attackTimer > 0.15) {
             withTransform(ctx, () => {
               const progress = (0.35 - player.attackTimer) / 0.2;
               ctx.rotate((progress * Math.PI) - Math.PI/4);
               fillRect(ctx, '#bdc3c7', 0, -6, 45, 12);
               fillRect(ctx, '#7f8c8d', 0, -6, 10, 12); // hilt
             });
          }
        });

        // Lighting Mask Overlay
        withTransform(ctx, () => {
          ctx.setTransform(1,0,0,1,0,0);

          fillRect(lctx, 'rgba(0,0,0,0.9)', 0, 0, lightMask.width, lightMask.height);
          lctx.globalCompositeOperation = 'destination-out';

          const drawLight = (wx: number, wy: number, rad: number) => {
             drawRadialGlow(
               lctx,
               wx - (camera.x - canvas.width/2),
               wy - (camera.y - canvas.height/2),
               rad,
             );
          };

          drawLight(player.x, player.y - 10, 180);
          map.torches.forEach(t => {
             drawLight(t.x, t.y, 140 + Math.random()*5);
          });

          ctx.drawImage(lightMask, 0, 0);
        });

        // Torches
        map.torches.forEach(t => drawTorch(ctx, t.x, t.y));

        projectiles.forEach(p => {
           fillRect(ctx, '#ecf0f1', p.x - 4, p.y - 2, 8, 4);
        });

        particles.forEach(p => {
           fillRect(ctx, p.c, p.x - p.s/2, p.y - p.s/2, p.s, p.s);
        });

        popups.forEach(p => {
           drawPixelText(ctx, p.text, p.x - 10, p.y, { size: 10, color: p.c });
        });

        ctx.restore(); 

        // HUD
        drawMeter(ctx, {
          x: 20, y: 20, w: 250, h: 24,
          ratio: player.hp / player.maxHp, fill: '#e74c3c', track: '#111',
        });
        drawPixelText(ctx, `HP: ${Math.floor(player.hp)}/${player.maxHp}`, 30, 37, { size: 12, color: '#fff' });

        drawPixelText(ctx, `FLOOR ${floor}`, canvas.width/2, 40, { size: 16, color: '#fff', centered: true });

        drawMeter(ctx, {
          x: 20, y: canvas.height - 44, w: 250, h: 24,
          ratio: player.xp / player.nextXp, fill: '#2ecc71', track: '#111',
        });
        drawPixelText(
          ctx,
          `LVL ${player.level} (${Math.floor((player.xp/player.nextXp)*100)}%)`,
          30, canvas.height - 27, { size: 12, color: '#fff' },
        );

        drawPixelText(ctx, `Weapon: ${player.weaponName}`, 20, canvas.height - 60, { size: 12, color: '#fff' });

        // Minimap
        const mmSize = 120;
        const mmX = canvas.width - mmSize - 20;
        const mmY = canvas.height - mmSize - 20;
        fillRect(ctx, 'rgba(0,0,0,0.6)', mmX, mmY, mmSize, mmSize);
        strokeRect(ctx, '#333', mmX, mmY, mmSize, mmSize);

        const scale = mmSize / (map.width * TILE_SIZE);
        withTransform(ctx, () => {
          ctx.translate(mmX, mmY);

          map.rooms.forEach(r => {
             fillRect(
               ctx,
               r.isBoss ? 'rgba(155, 89, 182, 0.6)' : 'rgba(255,255,255,0.2)',
               r.x * TILE_SIZE * scale, r.y * TILE_SIZE * scale,
               r.w * TILE_SIZE * scale, r.h * TILE_SIZE * scale,
             );
          });

          fillRect(ctx, '#0ff', player.x * scale - 1.5, player.y * scale - 1.5, 3, 3);

          enemies.forEach(e => {
             fillRect(ctx, '#e74c3c', e.x * scale - 1, e.y * scale - 1, 2, 2);
          });
        });

        // Screen Overlays
        if (hitFlashTimer > 0) {
          fillRect(ctx, `rgba(255, 0, 0, ${hitFlashTimer * 1.5})`, 0, 0, canvas.width, canvas.height);
        }

        if (levelUpTimer > 0) {
          fillRect(ctx, `rgba(255, 215, 0, ${levelUpTimer})`, 0, 0, canvas.width, canvas.height);
          drawPixelText(ctx, 'LEVEL UP!', canvas.width/2, canvas.height/3, { size: 40, color: '#fff', centered: true });
        }

        return true;
      };

      return {
        frame,
        dispose: () => {
          keyboard.dispose();
          mouse.dispose();
        },
      };
    },
    { pausedRef, pixelated: true },
  );

  return (
    <div className="relative">
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={600} 
        className="w-[800px] h-[600px] rounded-lg shadow-[0_0_50px_rgba(0,0,0,0.8)] cursor-crosshair"
      />
      {isPaused && (
        <ScreenOverlay anchor="absolute" className="bg-black/70 rounded-lg z-50">
          <PixelHeading
            className="text-white text-5xl mb-4 font-bold tracking-widest"
            shadow="4px 4px 0px #333"
          >
            PAUSED
          </PixelHeading>
          <p className="text-gray-400 text-lg">Press ESC to resume</p>
        </ScreenOverlay>
      )}
    </div>
  );
}
