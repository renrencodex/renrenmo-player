import { BUILDING_BLUEPRINT_IDS, blueprintProblem } from '@mmo/shared';
import type { PlacedBuilding } from '@mmo/shared';
import type { Queryable } from './characters';

export interface LoadedBuildings {
  buildings: PlacedBuilding[];
  cleared: { x: number; z: number }[];
}

/** 读取主世界全部建筑和已清除树石；损坏的单条 blueprint 跳过，不让一条坏档挡住启动。 */
export async function loadWorldBuildings(db: Queryable, mapSeed: number): Promise<LoadedBuildings> {
  const result = await db.query(
    `SELECT id, character_id, origin_x, origin_z, blueprint, revision
     FROM world_buildings WHERE map_seed = $1 ORDER BY id`, [mapSeed],
  );
  const buildings: PlacedBuilding[] = [];
  for (const row of result.rows) {
    const id = row.id;
    const owner = row.character_id;
    const originX = row.origin_x, originZ = row.origin_z, revision = row.revision;
    if (typeof id !== 'string' || typeof owner !== 'number' || !Number.isSafeInteger(owner) ||
      typeof originX !== 'number' || typeof originZ !== 'number' || !Number.isInteger(originX) || !Number.isInteger(originZ) ||
      typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1) continue;
    let blueprint: unknown = row.blueprint;
    if (typeof blueprint === 'string') {
      try { blueprint = JSON.parse(blueprint); } catch { continue; }
    }
    if (blueprintProblem(blueprint, { unlocked: BUILDING_BLUEPRINT_IDS, requireDoor: false, allowEmpty: false })) continue;
    buildings.push({ id, ownerCharacterId: owner, originX, originZ, revision,
      blueprint: blueprint as PlacedBuilding['blueprint'] });
  }
  const cleared = await db.query('SELECT x, z FROM world_cleared_nature WHERE map_seed = $1', [mapSeed]);
  const cells: { x: number; z: number }[] = [];
  for (const row of cleared.rows) {
    if (typeof row.x === 'number' && typeof row.z === 'number' && Number.isInteger(row.x) && Number.isInteger(row.z))
      cells.push({ x: row.x, z: row.z });
  }
  return { buildings, cleared: cells };
}
