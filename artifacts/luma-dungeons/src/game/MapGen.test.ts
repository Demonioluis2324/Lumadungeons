import { afterEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE, Tile, generateMap, type MapData } from './MapGen';

/**
 * Makes Math.random deterministic by cycling through `values`, so map
 * generation can be asserted on exactly.
 */
function stubRandom(values: number[]) {
  let index = 0;
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    const value = values[index % values.length];
    index++;
    return value;
  });
}

function floorCount(map: MapData): number {
  return map.grid.flat().filter((tile) => tile === Tile.FLOOR).length;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generateMap', () => {
  it('returns a grid matching the requested dimensions', () => {
    const map = generateMap(40, 30);

    expect(map.width).toBe(40);
    expect(map.height).toBe(30);
    expect(map.grid).toHaveLength(30);
    expect(map.grid.every((row) => row.length === 40)).toBe(true);
  });

  it('defaults to a 60x60 map', () => {
    const map = generateMap();

    expect(map.width).toBe(60);
    expect(map.height).toBe(60);
  });

  it('only emits wall and floor tiles', () => {
    const map = generateMap(40, 40);

    const values = new Set(map.grid.flat());
    expect([...values].sort()).toEqual([Tile.WALL, Tile.FLOOR].sort());
  });

  it('carves a 6x6 start room at the centre and starts the player there', () => {
    const map = generateMap(40, 40);
    const startRoom = map.rooms[0];

    expect(startRoom).toMatchObject({ x: 17, y: 17, w: 6, h: 6, cx: 20, cy: 20 });
    expect(map.startPos).toEqual({
      x: startRoom.cx * TILE_SIZE,
      y: startRoom.cy * TILE_SIZE,
    });
    for (let y = startRoom.y; y < startRoom.y + startRoom.h; y++) {
      for (let x = startRoom.x; x < startRoom.x + startRoom.w; x++) {
        expect(map.grid[y][x]).toBe(Tile.FLOOR);
      }
    }
  });

  it('marks exactly one boss room, which also holds the stairs', () => {
    const map = generateMap(40, 40);

    const bossRooms = map.rooms.filter((room) => room.isBoss);
    expect(bossRooms).toHaveLength(1);
    expect(bossRooms[0].hasStairs).toBe(true);
    expect(map.rooms.filter((room) => room.hasStairs)).toHaveLength(1);
  });

  it('picks the room furthest from the start as the boss room', () => {
    const map = generateMap(60, 60);
    const start = map.rooms[0];
    const distance = (room: { cx: number; cy: number }) =>
      Math.hypot(room.cx - start.cx, room.cy - start.cy);
    const bossRoom = map.rooms.find((room) => room.isBoss)!;

    for (const room of map.rooms) {
      expect(distance(room)).toBeLessThanOrEqual(distance(bossRoom));
    }
  });

  it('clears a two tile ring of floor around the boss room', () => {
    const map = generateMap(60, 60);
    const boss = map.rooms.find((room) => room.isBoss)!;

    for (let y = boss.y - 2; y < boss.y + boss.h + 2; y++) {
      for (let x = boss.x - 2; x < boss.x + boss.w + 2; x++) {
        if (y < 0 || y >= map.height || x < 0 || x >= map.width) continue;
        expect(map.grid[y][x]).toBe(Tile.FLOOR);
      }
    }
  });

  it('keeps every room inside the map bounds', () => {
    const map = generateMap(60, 60);

    for (const room of map.rooms) {
      expect(room.x).toBeGreaterThanOrEqual(0);
      expect(room.y).toBeGreaterThanOrEqual(0);
      expect(room.x + room.w).toBeLessThanOrEqual(map.width);
      expect(room.y + room.h).toBeLessThanOrEqual(map.height);
      expect(room.cx).toBe(room.x + Math.floor(room.w / 2));
      expect(room.cy).toBe(room.y + Math.floor(room.h / 2));
    }
  });

  it('places torches and chests on tile-aligned pixel coordinates', () => {
    const map = generateMap(60, 60);

    for (const torch of map.torches) {
      expect(torch.x % TILE_SIZE).toBe(0);
      expect((torch.y - 5) % TILE_SIZE).toBe(0);
    }
    for (const chest of map.chests) {
      expect(chest.x % TILE_SIZE).toBe(0);
      expect(chest.y % TILE_SIZE).toBe(0);
    }
    expect(map.chests.length).toBeLessThanOrEqual(map.rooms.length - 1);
    expect(map.torches.length).toBeLessThanOrEqual(map.rooms.length);
  });

  it('never emits a chest for the start room', () => {
    // 0.9 > 0.8, so the chest roll always succeeds — the start room must
    // still be skipped because it is the first room.
    stubRandom([0.9]);

    const map = generateMap(60, 60);

    const startRoom = map.rooms[0];
    expect(
      map.chests.some(
        (chest) =>
          chest.x === startRoom.cx * TILE_SIZE &&
          chest.y === startRoom.cy * TILE_SIZE,
      ),
    ).toBe(false);
  });

  it('skips torches and chests when the random rolls fail', () => {
    // 0.1 fails both the torch (> 0.3) and chest (> 0.8) rolls.
    stubRandom([0.1]);

    const map = generateMap(60, 60);

    expect(map.torches).toEqual([]);
    expect(map.chests).toEqual([]);
  });

  it('generates a single room when every candidate falls out of bounds', () => {
    // Every roll resolves to 0, so candidate rooms are always placed above
    // the start room — which does not fit on a 20x20 map.
    stubRandom([0]);

    const map = generateMap(20, 20);

    expect(map.rooms).toHaveLength(1);
    expect(map.rooms[0].isBoss).toBe(true);
    expect(map.startPos).toEqual({
      x: map.rooms[0].cx * TILE_SIZE,
      y: map.rooms[0].cy * TILE_SIZE,
    });
  });

  it('carves corridors connecting each placed room to its parent', () => {
    stubRandom([0.5]);

    const map = generateMap(60, 60);

    expect(map.rooms.length).toBeGreaterThan(1);
    // Every room centre is walkable and the map has more floor than the
    // rooms alone, which can only come from carved corridors.
    const roomArea = map.rooms.reduce((sum, room) => sum + room.w * room.h, 0);
    expect(floorCount(map)).toBeGreaterThan(roomArea);
    for (const room of map.rooms) {
      expect(map.grid[room.cy][room.cx]).toBe(Tile.FLOOR);
    }
  });

  it('is deterministic for a fixed random sequence', () => {
    stubRandom([0.42, 0.13, 0.87, 0.55]);
    const first = generateMap(50, 50);
    vi.restoreAllMocks();

    stubRandom([0.42, 0.13, 0.87, 0.55]);
    const second = generateMap(50, 50);

    expect(second).toEqual(first);
  });
});
