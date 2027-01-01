import { isBuildingBlueprintId, readBuildingUnlocks } from '@mmo/shared';
import type { BuildingBlueprintId } from '@mmo/shared';
import type { Queryable } from './characters';

/** 读取账号已解锁的营建图纸；基础套始终包含，未知值丢弃。 */
export async function loadAccountBuildingUnlocks(db: Queryable, accountId: number): Promise<BuildingBlueprintId[]> {
  if (!Number.isSafeInteger(accountId) || accountId <= 0) return readBuildingUnlocks([]);
  const result = await db.query(
    'SELECT blueprint_id FROM account_building_unlocks WHERE account_id = $1 ORDER BY blueprint_id',
    [accountId],
  );
  const ids: BuildingBlueprintId[] = [];
  for (const row of result.rows) {
    if (isBuildingBlueprintId(row.blueprint_id)) ids.push(row.blueprint_id);
  }
  return readBuildingUnlocks(ids);
}
