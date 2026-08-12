import React, { useEffect, useRef, useState } from 'react';
import { images } from './assets';
import { generateMap, TILE_SIZE, Tile, Room, MapData } from './MapGen';
import type { GameStats } from '../pages/GameContainer';

type GameCanvasProps = {
  onGameOver: (stats: GameStats) => void;
};

export function GameCanvas({ onGameOver }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const pausedRef = useRef(isPaused);
  pausedRef.current = isPaused;

  useEffect(() => {
    const handleKeyPause = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPaused(p => !p);
    };
    window.addEventListener('keydown', handleKeyPause);
    return () => window.removeEventListener('keydown', handleKeyPause);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setFatalError('This browser could not provide a 2D canvas context, so the game cannot run.');
      return;
    }
    ctx.imageSmoothingEnabled = false;

    // Create offscreen light mask once to avoid GC stutters
    const lightMask = document.createElement('canvas');
    lightMask.width = 800;
    lightMask.height = 600;
    const lctx = lightMask.getContext('2d');
    if (!lctx) {
      setFatalError('This browser could not provide a 2D canvas context, so the game cannot run.');
      return;
    }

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
    let particles: any[] = [];
    let drops: any[] = [];
    let popups: any[] = [];
    
    let kills = 0;
    let damageDealt = 0;
    let hitFlashTimer = 0;
    let levelUpTimer = 0;

    const keys = { w: false, a: false, s: false, d: false, space: false };
    const mouse = { x: 0, y: 0, down: false };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') keys.w = true;
      if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') keys.s = true;
      if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') keys.a = true;
      if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') keys.d = true;
      if (e.key === ' ') keys.space = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') keys.w = false;
      if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') keys.s = false;
      if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') keys.a = false;
      if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') keys.d = false;
      if (e.key === ' ') keys.space = false;
    };
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    const handleMouseDown = () => { mouse.down = true; };
    const handleMouseUp = () => { mouse.down = false; };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mouseup', handleMouseUp);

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
      popups.push({ text: `Floor ${floor}`, x: player.x, y: player.y - 50, life: 2, c: '#0ff' });
    };

    let lastTime = performance.now();
    let frameId: number;

    const loop = (time: number) => {
      frameId = requestAnimationFrame(loop);
      try {
        step(time);
      } catch (err) {
        cancelAnimationFrame(frameId);
        console.error('Game loop crashed:', err);
        setFatalError(
          err instanceof Error ? err.message : 'The game loop stopped unexpectedly.',
        );
      }
    };

    const step = (time: number) => {

      if (pausedRef.current) {
        lastTime = time;
        return;
      }

      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      if (player.hp <= 0) {
        cancelAnimationFrame(frameId);
        onGameOver({ floors: floor, kills, damage: damageDealt });
        return;
      }

      // Input / Movement
      let dx = 0, dy = 0;
      if (keys.w) dy -= 1;
      if (keys.s) dy += 1;
      if (keys.a) dx -= 1;
      if (keys.d) dx += 1;

      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        dx /= len; dy /= len;
        player.facingLeft = dx < 0;
      }

      if (player.rollCd > 0) player.rollCd -= dt;
      if (player.rollTimer > 0) player.rollTimer -= dt;
      if (keys.space && player.rollCd <= 0 && (dx !== 0 || dy !== 0)) {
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
          const dist = Math.hypot(e.x - player.x, e.y - player.y);
          if (dist < 80) {
            const angle = Math.atan2(e.y - player.y, e.x - player.x);
            let angleDiff = Math.abs(angle - player.attackDir);
            if (angleDiff > Math.PI) angleDiff = 2*Math.PI - angleDiff;
            if (angleDiff < Math.PI / 2) {
               e.hp -= player.atk;
               damageDealt += player.atk;
               e.vx = Math.cos(player.attackDir) * 12;
               e.vy = Math.sin(player.attackDir) * 12;
               popups.push({ text: player.atk.toString(), x: e.x, y: e.y - 30, life: 1, c: '#fff' });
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
          
          for(let i=0; i<10; i++) {
            particles.push({
              x: e.x, y: e.y, 
              vx: (Math.random()-0.5)*15, vy: (Math.random()-0.5)*15,
              life: 0.5 + Math.random()*0.5, 
              c: e.type === 'Spider' ? '#e74c3c' : e.type === 'Skeleton' ? '#fff' : '#2ecc71', 
              s: 5
            });
          }
          return false;
        }

        if (e.flashCount > 0) e.flashCount -= dt;
        e.timer -= dt;

        const dist = Math.hypot(player.x - e.x, player.y - e.y);
        if (dist < 250) e.state = 'chase';
        else e.state = 'idle';

        let ex = 0, ey = 0;
        if (e.state === 'chase') {
           const ang = Math.atan2(player.y - e.y, player.x - e.x);
           if (e.type === 'Skeleton' || e.type === 'Boss') {
             if (dist > 150) { ex = Math.cos(ang); ey = Math.sin(ang); } 
             else if (dist < 100) { ex = -Math.cos(ang); ey = -Math.sin(ang); }
             
             if (e.timer <= 0) {
               e.timer = e.type === 'Boss' ? 1.5 : 2;
               if (e.type === 'Boss') {
                 [-0.2, 0, 0.2].forEach(off => {
                   projectiles.push({ x: e.x, y: e.y, vx: Math.cos(ang+off)*5, vy: Math.sin(ang+off)*5, life: 3, fromEnemy: true, dmg: e.atk });
                 });
               } else {
                 projectiles.push({ x: e.x, y: e.y, vx: Math.cos(ang)*4, vy: Math.sin(ang)*4, life: 3, fromEnemy: true, dmg: e.atk });
               }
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
             for(let i=0; i<30; i++) particles.push({ x: e.x, y: e.y, vx: (Math.random()-0.5)*20, vy: (Math.random()-0.5)*20, life: 1, c: '#fff', s: 8 });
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
        if (p.fromEnemy && player.rollTimer <= 0 && Math.hypot(p.x - player.x, p.y - player.y) < 20) {
           damagePlayer(p.dmg);
           return false;
        }
        return true;
      });

      // Drops
      drops = drops.filter(d => {
        d.time += dt;
        const dist = Math.hypot(player.x - d.x, player.y - d.y);
        if (dist < 30) {
          if (d.type === 'xp') addXp(d.value);
          if (d.type === 'health') {
             player.hp = Math.min(player.maxHp, player.hp + 30);
             popups.push({ text: '+30 HP', x: player.x, y: player.y-30, life: 1.5, c: '#0f0' });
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
        if (Math.hypot(player.x - c.x, player.y - c.y) < 40) {
          if (Math.random() > 0.5) {
            player.atk += 5;
            player.weaponName = 'Iron Sword';
            popups.push({ text: 'Weapon Upgraded!', x: player.x, y: player.y-40, life: 2, c: '#0ff' });
          } else {
            player.hp = player.maxHp;
            popups.push({ text: 'Max Health Restored!', x: player.x, y: player.y-40, life: 2, c: '#0f0' });
          }
          for(let i=0; i<15; i++) particles.push({ x: c.x, y: c.y, vx: (Math.random()-0.5)*8, vy: -(Math.random()*8), life: 1, c: '#ffd700', s: 5 });
          return false;
        }
        return true;
      });

      // Stairs
      const bossRoom = map.rooms.find(r=>r.isBoss);
      if (bossRoom && Math.hypot(player.x - bossRoom.cx*TILE_SIZE, player.y - bossRoom.cy*TILE_SIZE) < 60) {
        if (enemies.length <= Math.floor(floor * 2)) {
          nextFloor();
        } else if (Math.random() < 0.05) {
          popups.push({ text: 'Clear enemies first!', x: bossRoom.cx*TILE_SIZE, y: bossRoom.cy*TILE_SIZE-40, life: 1, c: '#f00' });
        }
      }

      // Particles & Popups
      particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; p.life -= dt; return p.life > 0; });
      popups = popups.filter(p => { p.y -= dt * 25; p.life -= dt; return p.life > 0; });

      if (hitFlashTimer > 0) hitFlashTimer -= dt;
      if (levelUpTimer > 0) levelUpTimer -= dt;

      // Camera lerp
      camera.x += (player.x - camera.x) * 0.1;
      camera.y += (player.y - camera.y) * 0.1;

      // ----------- DRAW -----------
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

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
            ctx.fillStyle = '#222';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#1a1a1a';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
          } else {
            ctx.fillStyle = '#0d0d0d';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#151515';
            ctx.strokeRect(px+1, py+1, TILE_SIZE-2, TILE_SIZE-2);
          }
        }
      }

      if (bossRoom) {
        const sx = bossRoom.cx * TILE_SIZE;
        const sy = bossRoom.cy * TILE_SIZE;
        ctx.fillStyle = '#000'; ctx.fillRect(sx - 20, sy - 20, 40, 40);
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.moveTo(sx - 10, sy - 10); ctx.lineTo(sx + 10, sy - 10); ctx.lineTo(sx, sy + 10); ctx.fill();
      }

      drops.forEach(d => {
        const bob = Math.sin(d.time * 5) * 4;
        if (d.type === 'xp') {
          ctx.fillStyle = '#0ff';
          ctx.beginPath(); ctx.arc(d.x, d.y + bob, 4, 0, Math.PI*2); ctx.fill();
        } else {
          ctx.fillStyle = '#e74c3c';
          ctx.fillRect(d.x - 5, d.y - 5 + bob, 10, 10);
        }
      });

      map.chests.forEach(c => {
        ctx.fillStyle = '#5c4033'; ctx.fillRect(c.x - 15, c.y - 12, 30, 24);
        ctx.fillStyle = '#3a2517'; ctx.fillRect(c.x - 15, c.y - 6, 30, 2);
        ctx.fillStyle = '#ffd700'; ctx.fillRect(c.x - 4, c.y - 4, 8, 4);
      });

      enemies.forEach(e => {
        ctx.save();
        ctx.translate(e.x, e.y);
        if (e.flashCount > 0) ctx.globalCompositeOperation = 'lighter';
        
        if (e.type === 'Zombie') {
          ctx.fillStyle = '#4a7c3f'; ctx.fillRect(-e.w/2, -e.h, e.w, e.h);
          ctx.fillStyle = '#2c3e50'; ctx.fillRect(-e.w/2, -e.h/2, e.w, e.h/2);
        } else if (e.type === 'Skeleton') {
          ctx.fillStyle = '#e8e8d0'; ctx.fillRect(-e.w/2, -e.h, e.w, e.h);
          ctx.fillStyle = '#8B4513'; ctx.beginPath(); ctx.arc(0, -e.h/2, 12, -Math.PI/2, Math.PI/2); ctx.stroke();
        } else if (e.type === 'Spider') {
          ctx.fillStyle = '#111';
          ctx.fillRect(-e.w/2 - 6, -6, 12, 3); ctx.fillRect(e.w/2 - 6, -6, 12, 3);
          ctx.fillStyle = '#c0392b'; ctx.fillRect(-e.w/2, -e.h, e.w, e.h);
          ctx.fillStyle = '#f00'; ctx.fillRect(-5, -e.h+4, 4, 4); ctx.fillRect(1, -e.h+4, 4, 4);
        } else if (e.type === 'Creeper') {
          ctx.fillStyle = e.state === 'explode' && Math.sin(e.timer*30) > 0 ? '#fff' : '#27ae60';
          ctx.fillRect(-e.w/2, -e.h, e.w, e.h);
          ctx.fillStyle = '#000';
          ctx.fillRect(-6, -e.h+8, 4, 4); ctx.fillRect(2, -e.h+8, 4, 4);
          ctx.fillRect(-2, -e.h+14, 4, 6);
        } else if (e.type === 'Boss') {
          ctx.shadowColor = '#9b59b6'; ctx.shadowBlur = 20;
          ctx.fillStyle = '#e8e8d0'; ctx.fillRect(-e.w/2, -e.h, e.w, e.h);
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#f1c40f'; ctx.fillRect(-15, -e.h-12, 30, 12);
        }
        
        if (e.hp < e.maxHp) {
          ctx.fillStyle = '#e74c3c'; ctx.fillRect(-15, -e.h - 12, 30, 4);
          ctx.fillStyle = '#2ecc71'; ctx.fillRect(-15, -e.h - 12, 30 * (e.hp/e.maxHp), 4);
        }
        ctx.restore();
      });

      // Player
      ctx.save();
      ctx.translate(player.x, player.y);
      if (player.invincTimer > 0 && Math.sin(Date.now()/30)>0) ctx.globalAlpha = 0.5;
      if (player.facingLeft) ctx.scale(-1, 1);
      
      const skin = images.steveSkin;
      if (skin) {
        ctx.drawImage(skin, 8, 8, 8, 8, -16, -24, 32, 32); 
        ctx.drawImage(skin, 20, 20, 8, 12, -16, 8, 32, 24); 
      } else {
        ctx.fillStyle = '#3498db';
        ctx.fillRect(-16, -24, 32, 48);
      }

      if (player.attackTimer > 0.15) {
         ctx.save();
         const progress = (0.35 - player.attackTimer) / 0.2;
         ctx.rotate((progress * Math.PI) - Math.PI/4);
         ctx.fillStyle = '#bdc3c7';
         ctx.fillRect(0, -6, 45, 12);
         ctx.fillStyle = '#7f8c8d';
         ctx.fillRect(0, -6, 10, 12); // hilt
         ctx.restore();
      }
      ctx.restore();

      // Lighting Mask Overlay
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      
      lctx.fillStyle = 'rgba(0,0,0,0.9)';
      lctx.fillRect(0,0,800,600);
      lctx.globalCompositeOperation = 'destination-out';
      
      const drawLight = (wx: number, wy: number, rad: number) => {
         const sx = wx - (camera.x - canvas.width/2);
         const sy = wy - (camera.y - canvas.height/2);
         const grad = lctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
         grad.addColorStop(0, 'rgba(255,255,255,1)');
         grad.addColorStop(1, 'rgba(255,255,255,0)');
         lctx.fillStyle = grad;
         lctx.beginPath(); lctx.arc(sx, sy, rad, 0, Math.PI*2); lctx.fill();
      };

      drawLight(player.x, player.y - 10, 180);
      map.torches.forEach(t => {
         drawLight(t.x, t.y, 140 + Math.random()*5);
      });
      
      ctx.drawImage(lightMask, 0, 0);
      ctx.restore();

      // Torches
      map.torches.forEach(t => {
         ctx.fillStyle = '#8B4513'; ctx.fillRect(t.x - 2, t.y - 5, 4, 12);
         ctx.fillStyle = '#ff8c00'; ctx.fillRect(t.x - 3, t.y - 8, 6, 6);
      });

      projectiles.forEach(p => {
         ctx.fillStyle = '#ecf0f1';
         ctx.fillRect(p.x - 4, p.y - 2, 8, 4);
      });

      particles.forEach(p => {
         ctx.fillStyle = p.c;
         ctx.fillRect(p.x - p.s/2, p.y - p.s/2, p.s, p.s);
      });

      popups.forEach(p => {
         ctx.fillStyle = p.c;
         ctx.font = '10px "Press Start 2P"';
         ctx.fillText(p.text, p.x - 10, p.y);
      });
      
      ctx.restore(); 

      // HUD
      ctx.fillStyle = '#111'; ctx.fillRect(20, 20, 250, 24);
      ctx.fillStyle = '#e74c3c'; ctx.fillRect(20, 20, 250 * (player.hp/player.maxHp), 24);
      ctx.fillStyle = '#fff'; ctx.font = '12px "Press Start 2P"'; 
      ctx.fillText(`HP: ${Math.floor(player.hp)}/${player.maxHp}`, 30, 37);
      
      ctx.font = '16px "Press Start 2P"';
      ctx.fillStyle = '#fff';
      const textW = ctx.measureText(`FLOOR ${floor}`).width;
      ctx.fillText(`FLOOR ${floor}`, canvas.width/2 - textW/2, 40);
      
      ctx.fillStyle = '#111'; ctx.fillRect(20, canvas.height - 44, 250, 24);
      ctx.fillStyle = '#2ecc71'; ctx.fillRect(20, canvas.height - 44, 250 * (player.xp/player.nextXp), 24);
      ctx.fillStyle = '#fff'; ctx.font = '12px "Press Start 2P"';
      ctx.fillText(`LVL ${player.level} (${Math.floor((player.xp/player.nextXp)*100)}%)`, 30, canvas.height - 27);
      
      ctx.fillText(`Weapon: ${player.weaponName}`, 20, canvas.height - 60);

      // Minimap
      const mmSize = 120;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(canvas.width - mmSize - 20, canvas.height - mmSize - 20, mmSize, mmSize);
      ctx.strokeStyle = '#333';
      ctx.strokeRect(canvas.width - mmSize - 20, canvas.height - mmSize - 20, mmSize, mmSize);
      
      const scale = mmSize / (map.width * TILE_SIZE);
      ctx.save();
      ctx.translate(canvas.width - mmSize - 20, canvas.height - mmSize - 20);
      
      map.rooms.forEach(r => {
         ctx.fillStyle = r.isBoss ? 'rgba(155, 89, 182, 0.6)' : 'rgba(255,255,255,0.2)';
         ctx.fillRect(r.x * TILE_SIZE * scale, r.y * TILE_SIZE * scale, r.w * TILE_SIZE * scale, r.h * TILE_SIZE * scale);
      });
      
      ctx.fillStyle = '#0ff';
      ctx.fillRect(player.x * scale - 1.5, player.y * scale - 1.5, 3, 3);
      
      ctx.fillStyle = '#e74c3c';
      enemies.forEach(e => {
         ctx.fillRect(e.x * scale - 1, e.y * scale - 1, 2, 2);
      });
      ctx.restore();

      // Screen Overlays
      if (hitFlashTimer > 0) {
        ctx.fillStyle = `rgba(255, 0, 0, ${hitFlashTimer * 1.5})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      
      if (levelUpTimer > 0) {
        ctx.fillStyle = `rgba(255, 215, 0, ${levelUpTimer})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = '40px "Press Start 2P"';
        const w = ctx.measureText('LEVEL UP!').width;
        ctx.fillText('LEVEL UP!', canvas.width/2 - w/2, canvas.height/3);
      }
    };
    
    frameId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div className="relative">
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={600} 
        className="w-[800px] h-[600px] rounded-lg shadow-[0_0_50px_rgba(0,0,0,0.8)] cursor-crosshair"
      />
      {fatalError && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 rounded-lg bg-black/90 p-8 text-center">
          <h2 className="text-2xl font-bold text-red-500">The dungeon collapsed</h2>
          <p className="max-w-md break-words text-sm text-gray-300">{fatalError}</p>
          <button
            className="border-2 border-gray-600 px-4 py-2 text-white hover:bg-gray-800"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      )}
      {!fatalError && isPaused && (
        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center rounded-lg z-50">
          <h2 className="text-white text-5xl mb-4 font-bold tracking-widest" style={{ textShadow: '4px 4px 0px #333' }}>PAUSED</h2>
          <p className="text-gray-400 text-lg">Press ESC to resume</p>
        </div>
      )}
    </div>
  );
}
