import { paysMilitary, type MilitaryEvent } from './military';
import { storedChange } from './relicStore';
import type { RelicChange } from './relicStore';
import type { CharacterClass, BagStack, VillageAssets, TalentState, TalentSpecId } from '@mmo/shared';
import { readGemList, isItemId, readAffixMap, readAffixes, readBag, readBlessingMap, readBonusList, readBonusMap, readEnhanceMap, readAwakenMap, readEquipment, readGemMap, readRunePouch, readSocketMap, readTalentState, sanitizeAwakening, sanitizeBlessing, sanitizeEnhance, sanitizeOpenedSockets, sanitizeXp, MAX_LEVEL } from '@mmo/shared';
import type { Affix, BonusAffix, BuildingBlueprint, BuildingBlueprintId, ChestState, GemId, ItemId } from '@mmo/shared';
import type { CharacterState, Queryable } from './characters';
import { DragonConflictError } from './dragonStore';

export interface LootStack {
  ownerId: number;
  item: ItemId;
  count: number;
  x: number;
  z: number;
  /** 装备掉落携带的随机词条。 */
  affixes?: readonly Affix[];
  /** 装备掉落携带的随机特殊属性。 */
  bonus?: readonly BonusAffix[];
  /** 装备掉落的铁匠强化等级。 */
  enhance?: number;
  /** 掉落的强化祝福值层数。 */
  blessing?: number;
  /** 掉落的装备已额外开启的符文孔数。 */
  openedSockets?: number;
  /** 旧版单颗主手宝石字段。 */
  gem?: GemId;
  /** 装备携带的全部宝石。 */
  gems?: readonly GemId[];
  /** 巨龙传奇觉醒阶数。 */
  awaken?: number;
  /** 省略时使用普通 PvP 掉落窗口；首领私有奖励用更长的存活时间。 */
  exclusiveMs?: number;
  lifetimeMs?: number;
  /** 队伍分配名单与窗口；落库时按距结算时刻的毫秒保存。 */
  party?: LootParty;
}

/** 落地后的队伍名单与窗口。结算时刻由数据库确认，所以只保存相对时长。 */
export interface LootParty {
  eligibleIds: readonly number[];
  /** 距结算时刻多少毫秒后对名单外的人公开。 */
  publicMs: number;
  /** 归属人独占窗口；省略表示没有独占。 */
  reserved?: { characterId: number; reservedMs: number };
}

export interface SavedLootStack extends LootStack {
  key: string;
  settledAt: number;
  publicAt?: number;
  expiresAt?: number;
  /** 读库时把队伍窗口换算成的绝对时间；世界内部统一使用服务器时钟。 */
  partyEligibleIds?: number[];
  partyPublicAt?: number;
  reservedFor?: { characterId: number; until: number };
}

export type BuildingChange =
  | { op: 'create'; id: string; mapSeed: number; originX: number; originZ: number; revision: number; blueprint: BuildingBlueprint }
  | { op: 'update'; id: string; mapSeed: number; expectedRevision: number; revision: number; originX: number; originZ: number; blueprint: BuildingBlueprint }
  | { op: 'remove'; id: string; mapSeed: number; expectedRevision: number }
  | { op: 'clear'; mapSeed: number; cells: readonly { x: number; z: number }[] };

export type LootTransfer = { military?: readonly MilitaryEvent[] } & (
  | { kind: 'dragon'; worldKey: string; encounter: number; stacks: readonly LootStack[] }
  | { kind: 'chest'; worldKey: string; objectId: string; generation: number; cooldownMs: number; stacks: readonly LootStack[] }
  | { kind: 'inventory'; returnedGear?: readonly BagStack[] }
  | { kind: 'talents'; classId: CharacterClass; revision: number; spec: TalentSpecId | null; investment: Readonly<Record<string, number>> }
  | { kind: 'skills'; classId: CharacterClass; revision: number; ranks: Readonly<Record<string, number>> }
  | { kind: 'village'; assets: VillageAssets }
  | { kind: 'relic'; change: RelicChange; assets?: VillageAssets }
  | { kind: 'discard'; stacks: readonly LootStack[] }
  | { kind: 'death'; stacks: readonly LootStack[] }
  | { kind: 'pickup'; key: string; before: number; count: number }
  | { kind: 'building'; change: BuildingChange }
  | { kind: 'blueprint'; change: { accountId: number; blueprintId: BuildingBlueprintId } });

/** 只有普通背包快照不依赖其他角色、世界状态或退装待领区。 */
export function isPlainInventory(transfer: LootTransfer): boolean {
  return transfer.kind === 'inventory' && !transfer.military?.length && !transfer.returnedGear?.length;
}

interface TransferResult {
  id: string;
  settledAt: number;
  conflict?: TalentState;
  skillConflict?: boolean;
}

/** 读取已提交的天赋状态；未选择路线时使用空状态。 */
export function storedTalents(row: Record<string, unknown>, classId: CharacterClass): TalentState {
  const revision = row.talent_revision;
  if (!Number.isSafeInteger(revision) || (revision as number) < 0) throw new Error('天赋存档版本无效');
  const raw = { spec: row.talent_spec ?? null, investment: row.talent_investment ?? {}, revision };
  const state = readTalentState(raw, classId, MAX_LEVEL);
  if (!state) throw new Error('天赋存档无效');
  return state;
}

/** 同一笔交易里同种装备可能有多件（词条不同），序号避免撞键。 */
export function lootKey(transferId: string, item: ItemId, index = 0): string {
  return `${transferId}:${item}:${index}`;
}

/** 一条 SQL 同时记录幂等标识、角色存档和掉落增减。网络中断后用同一个标识重试。 */
export async function writeLootTransfer(
  db: Queryable,
  id: string,
  characterId: number,
  state: CharacterState,
  transfer: LootTransfer,
): Promise<TransferResult> {
  const pickup = transfer.kind === 'pickup' ? transfer : null;
  const chest = transfer.kind === 'chest' ? transfer : null;
  const dragon = transfer.kind === 'dragon' ? transfer : null;
  const stacks = 'stacks' in transfer
    ? transfer.stacks.map((stack, index) => ({
        ...stack, id: lootKey(id, stack.item, index), owner_id: stack.ownerId,
        affixes: stack.affixes ?? null, bonus: stack.bonus ?? null, enhance: stack.enhance ?? 0,
        blessing: stack.blessing ?? 0, sockets: stack.openedSockets ?? 0,
        gem: stack.gem ?? stack.gems?.[0] ?? null,
        gems: stack.gems?.length ? stack.gems : stack.gem ? [stack.gem] : null, awaken: stack.awaken ?? 0,
        exclusive_ms: stack.exclusiveMs, lifetime_ms: stack.lifetimeMs,
        party: stack.party ?? null,
      }))
    : [];
  const assets = 'assets' in transfer ? transfer.assets : undefined;
  // 只有天赋事务触碰天赋列。先锁定预览版本，再写入本次路线与加点、经验快照和幂等凭据。
  const talents = transfer.kind === 'talents' ? transfer : undefined;
  const skills = transfer.kind === 'skills' ? transfer : undefined;
  const building = transfer.kind === 'building' ? transfer.change : undefined;
  const buildingGuard = building ? 'AND NOT EXISTS (SELECT 1 FROM pvp_loot_transfers WHERE id = $1::uuid)' : '';
  const buildingOperation = !building ? '' : building.op === 'create'
    ? `INSERT INTO world_buildings (id, map_seed, character_id, origin_x, origin_z, blueprint, revision)
       SELECT $42::uuid, $43::int, $2::int, $44::int, $45::int, $46::jsonb, $47::int
       WHERE $41::text = 'create' AND $48::int = 0 ${buildingGuard}
       ON CONFLICT (id) DO NOTHING RETURNING id`
    : building.op === 'update'
    ? `UPDATE world_buildings SET origin_x = $44, origin_z = $45, blueprint = $46::jsonb, revision = $47, updated_at = now()
       WHERE id = $42::uuid AND character_id = $2 AND map_seed = $43 AND revision = $48
         AND $41::text = 'update' ${buildingGuard} RETURNING id`
    : building.op === 'remove'
    ? `DELETE FROM world_buildings WHERE id = $42::uuid AND character_id = $2 AND map_seed = $43
         AND revision = $48 AND $41::text = 'remove' AND $44::int = 0 AND $45::int = 0 AND $46::jsonb IS NULL
         AND $47::int = 0 ${buildingGuard} RETURNING id`
    : `INSERT INTO world_cleared_nature (map_seed, x, z, cleared_by)
       SELECT $43::int, c.x, c.z, $2::int
       FROM jsonb_to_recordset($46::jsonb) AS c(x int, z int)
       WHERE $41::text = 'clear' AND $42::uuid IS NULL AND $44::int = 0 AND $45::int = 0
         AND $47::int = 0 AND $48::int = 0 ${buildingGuard}
       ON CONFLICT (map_seed, x, z) DO UPDATE SET cleared_by = EXCLUDED.cleared_by, cleared_at = now()
       RETURNING x`;
  const blueprint = transfer.kind === 'blueprint' ? transfer.change : undefined;
  const blueprintSql = blueprint ? `, blueprint_result AS MATERIALIZED (
    INSERT INTO account_building_unlocks (account_id, blueprint_id)
    SELECT $41::int, $42::text
    WHERE $8 IS NULL AND $17 IS NULL AND $21 IS NULL AND $23::jsonb IS NULL
      AND NOT EXISTS (SELECT 1 FROM pvp_loot_transfers WHERE id = $1::uuid)
    ON CONFLICT (account_id, blueprint_id) DO NOTHING
    RETURNING blueprint_id
  )` : '';
  const blueprintCondition = blueprint ? 'AND EXISTS (SELECT 1 FROM blueprint_result)' : '';
  const blueprintParams = blueprint ? [blueprint.accountId, blueprint.blueprintId] : [];
  const buildingSql = building ? `, building_result AS MATERIALIZED (${buildingOperation})` : '';
  const buildingCondition = building ? 'AND EXISTS (SELECT 1 FROM building_result)' : '';
  const buildingParams = !building ? [] : building.op === 'clear'
    ? ['clear', null, building.mapSeed, 0, 0, JSON.stringify(building.cells), 0, 0]
    : building.op === 'remove'
    ? ['remove', building.id, building.mapSeed, 0, 0, null, 0, building.expectedRevision]
    : building.op === 'create'
    ? ['create', building.id, building.mapSeed, building.originX, building.originZ,
      JSON.stringify(building.blueprint), building.revision, 0]
    : ['update', building.id, building.mapSeed, building.originX, building.originZ,
      JSON.stringify(building.blueprint), building.revision, building.expectedRevision];
  const reserveAttributes = talents ? `AND EXISTS (
    SELECT 1 FROM characters WHERE id = $2 AND talent_revision = $41 AND class_id = $42
      AND NOT profession_pending FOR UPDATE)`
    : skills ? `AND EXISTS (
    SELECT 1 FROM characters WHERE id = $2 AND skill_revision = $45 AND class_id = $46
      AND NOT profession_pending FOR UPDATE)` : '';
  const addAttributes = talents ? `talent_spec = $43, talent_investment = $44::jsonb,
    talent_revision = talent_revision + 1,`
    : skills ? `skill_ranks = $47::jsonb, skill_revision = skill_revision + 1,` : '';
  const gear = readEquipment(state.equipment, state.weapon);
  const blessingParam = 41 + (talents ? 4 : skills ? 7 : 0) + buildingParams.length + blueprintParams.length;
  const socketParam = blessingParam + 1;
  const gemParam = socketParam + 1;
  const awakenParam = gemParam + 1;
  // 两条路径共用快照列与参数编号，避免装备、任务等字段只在一种事务里保存。
  const snapshot = `x = $3, z = $4, hp = $5, items = $6::jsonb, weapon = $7,
         weapon_gem = $36::text, pickaxe = COALESCE($37::text, pickaxe),
         expedition = $12::jsonb, bag_slots = $13::jsonb, equipment = $14::jsonb,
         equipment_affixes = $28::jsonb, equipment_bonus = $40::jsonb, equipment_enhance = $32::jsonb,
         equipment_blessing = $${blessingParam}::jsonb, equipment_sockets = $${socketParam}::jsonb, equipment_gems = $${gemParam}::jsonb, equipment_awaken = $${awakenParam}::jsonb, mana = $29, focus = $33, runes = $30::jsonb,
         xp = $15, quests = $16::jsonb, skill_ranks = $38::jsonb, skill_revision = $39,
         updated_at = now()`;
  const receipt = `SELECT extract(epoch FROM settled_at)::float8 * 1000 AS settled_at FROM applied
     UNION ALL
     SELECT extract(epoch FROM settled_at)::float8 * 1000 FROM pvp_loot_transfers WHERE id = $1`;
  // 高频存档无需规划掉落、宝箱、遗迹、巨龙或军功写入。仍在同一语句内抢占凭据，
  // 且只接受空的附加参数，防止误走此路径时只保存角色而遗漏关联操作。
  const sql = isPlainInventory(transfer) ? `WITH reserved AS (
       INSERT INTO pvp_loot_transfers (id, character_id, settled_at)
       SELECT $1::uuid, $2::int, clock_timestamp()
       WHERE ($8::text, $9::int, $10::int, $17::text, $18::text, $19::int, $21::text, $22::int,
              $23::jsonb, $24::jsonb, $25::int, $26::int, $27::int, $31::int, $35::jsonb) IS NULL
         AND $11::jsonb = '[]'::jsonb AND $20::double precision = 0 AND $34::jsonb = '[]'::jsonb
       ON CONFLICT (id) DO NOTHING RETURNING settled_at
     ), applied AS (
       UPDATE characters SET ${snapshot}
       FROM reserved WHERE characters.id = $2 RETURNING reserved.settled_at
     )
     ${receipt}` : `WITH reserved AS MATERIALIZED (
       SELECT id FROM pvp_drops WHERE id = $8::text AND count = $9::int FOR UPDATE
     ), chest_reserved AS MATERIALIZED (
       SELECT world_key, object_id FROM world_chests
       WHERE world_key = $17::text AND object_id = $18::text AND generation = $19::int
         AND ready_at <= now() FOR UPDATE
     ), dragon_reserved AS MATERIALIZED (
       SELECT character_id FROM dragon_rewards WHERE world_key = $21::text AND encounter = $22::int
         AND character_id = $2 AND claimed_by IS NULL FOR UPDATE
     ), relic_applied AS MATERIALIZED (
       SELECT apply_relic_change($1::uuid, $23::jsonb) AS ok WHERE $23::jsonb IS NOT NULL
     )${buildingSql}${blueprintSql}, applied AS (
       INSERT INTO pvp_loot_transfers (id, character_id, settled_at)
       SELECT $1::uuid, $2::int, CASE WHEN $23::jsonb IS NULL THEN clock_timestamp() ELSE now() END WHERE ($8 IS NULL OR EXISTS (SELECT 1 FROM reserved))
         AND ($17 IS NULL OR EXISTS (SELECT 1 FROM chest_reserved))
         AND ($23::jsonb IS NULL OR (SELECT ok FROM relic_applied))
         AND ($21 IS NULL OR EXISTS (SELECT 1 FROM dragon_reserved))
         ${buildingCondition}
         ${blueprintCondition}
         ${reserveAttributes}
       ON CONFLICT (id) DO NOTHING RETURNING settled_at
     ), saved AS (
       UPDATE characters SET ${snapshot},
         ${addAttributes}
         profession_parcel = CASE WHEN $35::jsonb IS NULL THEN profession_parcel ELSE profession_parcel || $35::jsonb END,
         warehouse_slots = COALESCE($24::jsonb, warehouse_slots), warehouse_gold = COALESCE($25::int, warehouse_gold),
         warehouse_size = COALESCE($31::int, warehouse_size),
         merit = COALESCE($26::int, merit), lifetime_merit = COALESCE($27::int, lifetime_merit)
       WHERE id = $2 AND EXISTS (SELECT 1 FROM applied)
       RETURNING id
     ), created AS (
       INSERT INTO pvp_drops (id, owner_id, item, count, x, z, affixes, bonus, enhance, blessing, sockets, gem, gems, awaken, settled_at, public_at, expires_at, party)
       SELECT d.id, d.owner_id, d.item, d.count, d.x, d.z, d.affixes, d.bonus, d.enhance, d.blessing, d.sockets, d.gem, d.gems, d.awaken, applied.settled_at,
         applied.settled_at + make_interval(secs => COALESCE(d.exclusive_ms, 30000) / 1000.0),
         applied.settled_at + make_interval(secs => COALESCE(d.lifetime_ms, 60000) / 1000.0),
         d.party
       FROM jsonb_to_recordset($11::jsonb) AS d(id text, owner_id int, item text, count int, x real, z real, affixes jsonb, bonus jsonb, enhance int, blessing int, sockets int, gem text, gems jsonb, awaken int, exclusive_ms float8, lifetime_ms float8, party jsonb)
       CROSS JOIN applied CROSS JOIN saved
     ), chest_saved AS (
       UPDATE world_chests SET generation = generation + 1,
         ready_at = applied.settled_at + make_interval(secs => $20::double precision / 1000.0), last_transfer_id = $1::uuid
       FROM applied WHERE world_key = $17 AND object_id = $18 AND EXISTS (SELECT 1 FROM saved)
     ), dragon_saved AS (
       UPDATE dragon_rewards SET claimed_by = $1, claimed_at = applied.settled_at FROM applied
       WHERE world_key = $21 AND encounter = $22 AND character_id = $2 AND EXISTS (SELECT 1 FROM saved)
     ), picked AS (
       UPDATE pvp_drops SET count = $10::int WHERE id IN (SELECT id FROM reserved) AND EXISTS (SELECT 1 FROM saved)
     ), military_saved AS (
       INSERT INTO military_events (transfer_id,character_id,faction,week,at_ms,source,points,opponent,supply_rank)
       SELECT $1, m.id, m.faction, m.week, m.at, m.source, m.points, m.opponent, m."supplyRank"
       FROM jsonb_to_recordset($34::jsonb) AS m(id int, faction text, week text, at bigint, source text,
         points int, opponent int, "supplyRank" smallint)
       CROSS JOIN saved
     )
     ${receipt}`;
  const result = await db.query(sql,
    [
      id, characterId, state.x, state.z, state.hp, JSON.stringify(state.items), state.weapon,
      pickup?.key ?? null, pickup?.before ?? null, pickup ? pickup.before - pickup.count : null,
      JSON.stringify(stacks), JSON.stringify(state.expedition ?? {}),
      JSON.stringify(state.slots ?? readBag(state.items).slots), JSON.stringify(gear),
      sanitizeXp(state.xp), JSON.stringify(state.quests ?? {}),
      chest?.worldKey ?? null, chest?.objectId ?? null, chest?.generation ?? null, chest?.cooldownMs ?? 0,
      dragon?.worldKey ?? null, dragon?.encounter ?? null,
      transfer.kind === 'relic' ? storedChange(transfer.change) : null,
      assets ? JSON.stringify(assets.bank.slots) : null, assets?.bank.gold ?? null, assets?.merit ?? null, assets?.earned ?? null,
      JSON.stringify(readAffixMap(state.equipmentAffixes, gear)), state.mana ?? 0,
      JSON.stringify(readRunePouch(state.runes)),
      assets?.bank.capacity ?? null,
      JSON.stringify(readEnhanceMap(state.equipmentEnhance, gear)), state.focus ?? 100,
      transfer.military?.length ? JSON.stringify(transfer.military.filter(paysMilitary)) : '[]',
      transfer.kind === 'inventory' && transfer.returnedGear?.length ? JSON.stringify(transfer.returnedGear) : null,
      state.weaponGem ?? null, state.pickaxe ?? null,
      JSON.stringify(state.skillRanks ?? {}), state.skillRevision ?? 0,
      JSON.stringify(readBonusMap(state.equipmentBonus, gear)),
      ...(talents ? [talents.revision, talents.classId, talents.spec, JSON.stringify(talents.investment)]
        : skills ? [null, null, null, null, skills.revision, skills.classId, JSON.stringify(skills.ranks)] : []),
      ...buildingParams,
      ...blueprintParams,
      JSON.stringify(readBlessingMap(state.equipmentBlessing, gear)),
      JSON.stringify(readSocketMap(state.equipmentSockets, gear)),
      JSON.stringify(readGemMap(state.equipmentGems, gear)),
      JSON.stringify(readAwakenMap(state.equipmentAwaken, gear)),
    ],
  );
  const settledAt = result.rows[0]?.settled_at;
  if (typeof settledAt !== 'number') {
    if (talents) {
      // 等行锁期间另一笔可能完成。用新语句快照区分同一凭据回执丢失和过时的预览。
      const { rows: [actual] } = await db.query(`SELECT c.talent_spec, c.talent_investment, c.talent_revision,
        extract(epoch FROM t.settled_at)::float8 * 1000 AS settled_at
        FROM characters c LEFT JOIN pvp_loot_transfers t ON t.id = $1 AND t.character_id = c.id WHERE c.id = $2`,
        [id, characterId]);
      if (actual && typeof actual.settled_at === 'number') return { id, settledAt: actual.settled_at };
      if (actual) return { id, settledAt: Date.now(), conflict: storedTalents(actual, talents.classId) };
    }
    if (skills) {
      const { rows: [actual] } = await db.query('SELECT skill_revision, class_id FROM characters WHERE id = $2', [characterId]);
      if (actual) return { id, settledAt: Date.now(), skillConflict: true };
    }
    if (transfer.kind === 'relic') {
      // 世界轮次回执比通用掉落凭据保留得久。另一连接刚提交时用新的语句快照读取。
      const prior = await db.query('SELECT extract(epoch FROM settled_at)::float8 * 1000 AS settled_at FROM relic_operations WHERE id = $1', [id]);
      const at = prior.rows[0]?.settled_at;
      if (typeof at === 'number') return { id, settledAt: at };
    }
    if (building) {
      const prior = await db.query('SELECT extract(epoch FROM settled_at)::float8 * 1000 AS settled_at FROM pvp_loot_transfers WHERE id = $1', [id]);
      const at = prior.rows[0]?.settled_at;
      if (typeof at === 'number') return { id, settledAt: at };
      throw new Error('营建记录已变化，未能保存');
    }
    if (blueprint) {
      const prior = await db.query('SELECT extract(epoch FROM settled_at)::float8 * 1000 AS settled_at FROM pvp_loot_transfers WHERE id = $1', [id]);
      const at = prior.rows[0]?.settled_at;
      if (typeof at === 'number') return { id, settledAt: at };
      throw new Error('图纸解锁未能保存');
    }
    if (chest) throw new ChestConflictError();
    if (dragon) {
      // 重叠重试可能在本语句等待行锁时完成，领取记录也比普通交易幂等标识保留得更久。
      const { rows: [prior] } = await db.query(`SELECT extract(epoch FROM claimed_at)::float8 * 1000 AS settled_at
        FROM dragon_rewards WHERE world_key = $1 AND encounter = $2 AND character_id = $3 AND claimed_by = $4`,
        [dragon.worldKey, dragon.encounter, characterId, id]);
      if (typeof prior?.settled_at === 'number') return { id, settledAt: prior.settled_at };
      throw new DragonConflictError();
    }
    throw new Error('战利品交易尚未确认');
  }
  return { id, settledAt };
}

export async function loadLootStacks(db: Queryable, now: number): Promise<SavedLootStack[]> {
  const result = await db.query(
    `SELECT id, owner_id, item, count, x, z, affixes, bonus, enhance, blessing, sockets, gem, gems, awaken, party,
       extract(epoch FROM settled_at)::float8 * 1000 AS settled_at,
       extract(epoch FROM public_at)::float8 * 1000 AS public_at,
       extract(epoch FROM expires_at)::float8 * 1000 AS expires_at
     FROM pvp_drops WHERE count > 0 AND expires_at > to_timestamp($1 / 1000.0)
     ORDER BY settled_at, id`,
    [now],
  );
  const stacks: SavedLootStack[] = [];
  for (const { id, owner_id, item, count, x, z, affixes, bonus, enhance, blessing, sockets, gem, gems, awaken, party: stored, settled_at, public_at, expires_at } of result.rows) {
    if (isItemId(item) && typeof id === 'string' && typeof owner_id === 'number' &&
      typeof count === 'number' && typeof x === 'number' && typeof z === 'number' && typeof settled_at === 'number' &&
      typeof public_at === 'number' && typeof expires_at === 'number') {
      const rolled = readAffixes(affixes, item);
      const bonusList = readBonusList(bonus, item);
      const gemList = readGemList(Array.isArray(gems) && gems.length ? gems : gem, item);
      const level = sanitizeEnhance(enhance);
      const bless = sanitizeBlessing(blessing);
      const openedSockets = sanitizeOpenedSockets(sockets);
      const awakenLevel = sanitizeAwakening(awaken);
      const party = readLootParty(stored);
      stacks.push({ key: id, ownerId: owner_id, item, count, x, z,
        ...(gemList.length === 1 ? { gem: gemList[0]! } : {}),
        ...(gemList.length > 1 ? { gems: gemList } : {}),
        ...(rolled.length ? { affixes: rolled } : {}),
        ...(bonusList.length ? { bonus: bonusList } : {}),
        ...(level ? { enhance: level } : {}),
        ...(bless ? { blessing: bless } : {}),
        ...(openedSockets ? { openedSockets } : {}),
        ...(awakenLevel ? { awaken: awakenLevel } : {}),
        settledAt: settled_at, publicAt: public_at, expiresAt: expires_at,
        ...(party ? { partyEligibleIds: [...party.eligibleIds], partyPublicAt: settled_at + party.publicMs,
          ...(party.reserved ? { reservedFor: {
            characterId: party.reserved.characterId, until: settled_at + party.reserved.reservedMs,
          } } : {}) } : {}) });
    }
  }
  return stacks;
}

/** 名单或窗口写坏时按没有队伍限制处理，不能因为一条脏数据让整批掉落读不出来。 */
function readLootParty(value: unknown): LootParty | null {
  if (!value || typeof value !== 'object') return null;
  const { eligibleIds, publicMs, reserved } = value as { eligibleIds?: unknown; publicMs?: unknown; reserved?: unknown };
  const ids = Array.isArray(eligibleIds) && eligibleIds.every(id => typeof id === 'number' && Number.isSafeInteger(id))
    ? [...eligibleIds] as number[] : null;
  if (!ids || typeof publicMs !== 'number' || !Number.isFinite(publicMs) || publicMs < 0) return null;
  if (reserved === undefined || reserved === null) return { eligibleIds: ids, publicMs };
  const { characterId, reservedMs } = reserved as { characterId?: unknown; reservedMs?: unknown };
  if (typeof characterId !== 'number' || !Number.isSafeInteger(characterId) ||
    typeof reservedMs !== 'number' || !Number.isFinite(reservedMs) || reservedMs < 0) return null;
  return { eligibleIds: ids, publicMs, reserved: { characterId, reservedMs } };
}

export class ChestConflictError extends Error {
  constructor() { super('宝箱轮次已经变化'); }
}
export async function loadChestStates(db: Queryable, worldKey: string, ids: readonly string[]): Promise<ChestState[]> {
  await db.query(`INSERT INTO world_chests (world_key, object_id)
    SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [worldKey, ids]);
  const result = await db.query(`SELECT object_id, generation,
    CASE WHEN ready_at = '-infinity'::timestamptz THEN 0 ELSE extract(epoch FROM ready_at)::float8 * 1000 END AS until
    FROM world_chests WHERE world_key = $1 AND object_id = ANY($2::text[])`, [worldKey, ids]);
  return result.rows.map(row => ({ id: row.object_id as string, generation: row.generation as number,
    until: row.until as number, phase: 'cooldown' }));
}
