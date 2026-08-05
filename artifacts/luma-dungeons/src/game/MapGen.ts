export const TILE_SIZE = 40;

export enum Tile {
  WALL = 0,
  FLOOR = 1,
}

export type Room = {
  x: number;
  y: number;
  w: number;
  h: number;
  isBoss: boolean;
  hasStairs: boolean;
  cx: number;
  cy: number;
};

export type MapData = {
  grid: number[][];
  rooms: Room[];
  width: number;
  height: number;
  startPos: { x: number; y: number };
  torches: { x: number; y: number }[];
  chests: { x: number; y: number }[];
};

export function generateMap(w = 60, h = 60): MapData {
  const grid = Array.from({ length: h }, () => Array(w).fill(Tile.WALL));
  const rooms: Room[] = [];
  const torches: { x: number; y: number }[] = [];
  const chests: { x: number; y: number }[] = [];

  const addRoom = (x: number, y: number, rw: number, rh: number) => {
    for (let iy = y; iy < y + rh; iy++) {
      for (let ix = x; ix < x + rw; ix++) {
        if (iy >= 0 && iy < h && ix >= 0 && ix < w) {
          grid[iy][ix] = Tile.FLOOR;
        }
      }
    }
    const room = {
      x, y, w: rw, h: rh,
      isBoss: false, hasStairs: false,
      cx: x + Math.floor(rw / 2),
      cy: y + Math.floor(rh / 2)
    };
    rooms.push(room);
    
    // Torches
    if (Math.random() > 0.3) {
      torches.push({ x: room.cx * TILE_SIZE, y: room.y * TILE_SIZE + 5 });
    }
    // Chests
    if (Math.random() > 0.8 && rooms.length > 1) {
      chests.push({ x: room.cx * TILE_SIZE, y: room.cy * TILE_SIZE });
    }
    return room;
  };

  const startRoom = addRoom(Math.floor(w / 2) - 3, Math.floor(h / 2) - 3, 6, 6);
  let numRooms = Math.floor(Math.random() * 5) + 8; // 8-12 rooms

  const carveCorridor = (x1: number, y1: number, x2: number, y2: number) => {
    let currX = x1, currY = y1;
    while (currX !== x2) {
      if (currX >= 0 && currX < w && currY >= 0 && currY < h) grid[currY][currX] = Tile.FLOOR;
      if (currY + 1 < h) grid[currY + 1][currX] = Tile.FLOOR; // 2 wide
      currX += Math.sign(x2 - currX);
    }
    while (currY !== y2) {
      if (currX >= 0 && currX < w && currY >= 0 && currY < h) grid[currY][currX] = Tile.FLOOR;
      if (currX + 1 < w) grid[currY][currX + 1] = Tile.FLOOR;
      currY += Math.sign(y2 - currY);
    }
  };

  for (let i = 0; i < numRooms - 1; i++) {
    const parent = rooms[Math.floor(Math.random() * rooms.length)];
    const dir = Math.floor(Math.random() * 4);
    const rw = Math.floor(Math.random() * 5) + 6;
    const rh = Math.floor(Math.random() * 5) + 6;
    let nx = parent.x, ny = parent.y;
    const dist = Math.floor(Math.random() * 4) + 4;
    
    if (dir === 0) ny -= (rh + dist);
    if (dir === 1) ny += (parent.h + dist);
    if (dir === 2) nx += (parent.w + dist);
    if (dir === 3) nx -= (rw + dist);
    
    if (nx > 2 && ny > 2 && nx + rw < w - 2 && ny + rh < h - 2) {
      const newRoom = addRoom(nx, ny, rw, rh);
      carveCorridor(parent.cx, parent.cy, newRoom.cx, newRoom.cy);
    }
  }

  // Boss room is furthest
  let maxDist = -1;
  let bossRoom = rooms[0];
  rooms.forEach(r => {
    const dist = Math.hypot(r.cx - startRoom.cx, r.cy - startRoom.cy);
    if (dist > maxDist) {
      maxDist = dist;
      bossRoom = r;
    }
  });
  
  bossRoom.isBoss = true;
  bossRoom.hasStairs = true;
  for(let iy = bossRoom.y - 2; iy < bossRoom.y + bossRoom.h + 2; iy++) {
    for(let ix = bossRoom.x - 2; ix < bossRoom.x + bossRoom.w + 2; ix++) {
       if (iy >= 0 && iy < h && ix >= 0 && ix < w) grid[iy][ix] = Tile.FLOOR;
    }
  }

  return {
    grid, rooms, width: w, height: h,
    startPos: { x: startRoom.cx * TILE_SIZE, y: startRoom.cy * TILE_SIZE },
    torches, chests
  };
}
