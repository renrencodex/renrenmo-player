import { randomInt, randomUUID } from 'node:crypto';
import { attributeAccuracy, attributeStats, autoAttributesForLevel, monsterHitPercent, sumAttributes, learnedSkills, talentEffects, talentAvailable, talentSpent, talentPointsForLevel, nodeRank, dominantTalentSpec, learnTalentProblem, autoLearnTalentState, EMPTY_TALENT_STATE, readSkillRanks, skillPointsSpent, skillPointsAvailable, normalizeSkillRanks, skillPlanProblem, skillPlanLowered, skillResetCost, effectiveSkill, skillMastery, skillRankOf, ultimateForClass, isUltimateId, ARCANE_CHARGE_MAX, ULTIMATE_LEVEL, ULTIMATE_CHARGE_MAX, REVIVE_RANGE, REVIVE_CAST_MS, REVIVE_HEAL_FRACTION, REVIVE_INVULNERABLE_MS, REVIVE_WINDOW_MS, RAGE_MAX, HOLY_MAX, RAGE_GAIN_ATTACK, RAGE_GAIN_SKILL, RAGE_GAIN_HIT_TAKEN, HOLY_GAIN_ATTACK, HOLY_GAIN_SKILL, HOLY_GAIN_HIT_TAKEN, HOLY_GAIN_BLOCK, ULTIMATE_GAIN_HIT, ULTIMATE_GAIN_SKILL, ULTIMATE_GAIN_DAMAGE_TAKEN, ULTIMATE_GAIN_KILL } from '@mmo/shared';
import type { TalentState, TalentStateMessage, AttributeAllocation, SkillRanks, SkillLevelStateMessage, ActionSkillId } from '@mmo/shared';
import { MilitaryService } from './militaryService';
import type { Results } from './military';
import { militarySupplyItems, type BagStack, type MilitaryRequest } from '@mmo/shared';
import { TECHNIQUES, rangerMultiplier, checkGear, techniqueDamage, setFocus, playerSpeed, attackDistance, type Technique } from './professionCombat';
import { CLASS_INFO, readFocus, STARTING_ITEMS, isBow, AFFIX_CAPS, MAGE, maxMana, readMana, isMageSpell, skillForClass, canEquipClass, isNativeClassItem, frostSpeedFactor } from '@mmo/shared';
import { equipmentAttributes, weaponGem, prepareSmith, rollWildRune } from '@mmo/shared';
import type { CampRequest, GemId, Pickaxe, ChestState, SmithRequest, MemeMonsterSpawn, MonsterQuadrantId, RareMonsterSpawn, MonsterSkillDef, MonsterSummonSpec, MonsterZoneSpec, MonsterZoneInfo, MonsterAffixId, DamageTag } from '@mmo/shared';
import type { AwakenMap, BlessingMap, EnhanceProblem, EnhanceMap, GemMap, MageSpell, SocketMap, TeleportError } from '@mmo/shared';
import { prepareEnhance, prepareEnhanceInherit, readEnhanceMap, rollMageWeaponDrop, isStaff, staffSpec, isRangerShot,
  SPARK_MAX_STACKS, SPARK_LIFETIME_MS, MOVING_STAFF_DAMAGE_MULTIPLIER } from '@mmo/shared';
import { LOOT_RESERVE_MS, lootOwnerParty, pickBlendOwner, pickRandomOwner } from '@mmo/shared';
import type { LootMode, ScoredLootCandidate } from '@mmo/shared';
import { RELIC, newVillageAssets, copyBag, honorTitle, warehouseTransfer, exchangeMerit } from '@mmo/shared';
import type { VillageAssets, VillageMessage } from '@mmo/shared';
import { RelicTransport } from './relicTransport';
import type { RelicChange } from './relicStore';
import { Frontline } from './frontline';
import { Arena } from './arena';
import type { FrontlineSite } from '@mmo/shared';
import { PVP_HEAT, PVP_WEEKLY, allianceDayKey, decayedHeat, isWantedHeat, wantedBountyGold } from '@mmo/shared';
import type { PvpWantedMark } from '@mmo/shared';
import { ARMOR_BREAK_MS, ARMOR_BREAK_MULTIPLIER, ARMOR_BREAK_MONSTER_MULTIPLIER, DODGE_DISTANCE, DODGE_IMMUNITY_MS, JUMP_DISTANCE, RUNNING_JUMP_DISTANCE, JUMP_AIRBORNE_FROM_MS, JUMP_AIRBORNE_UNTIL_MS, REPEL_RANGE, REPEL_DISTANCE, REPEL_DAMAGE_MULTIPLIER, sampleCombatMotion, straightMotionDestination,
  BATTLE_SHOUT_ARMOR_MULTIPLIER, BATTLE_SHOUT_DAMAGE_MULTIPLIER,
  CHARGE_MIN_RANGE, CHARGE_MAX_RANGE, CHARGE_STOP_DISTANCE, CHARGE_HIT_RANGE, CHARGE_DAMAGE_MULTIPLIER, CHARGE_STUN_MS,
  BLOCK_DAMAGE_MULTIPLIER, BLOCK_COUNTER_WINDOW_MS, COUNTER_RANGE, COUNTER_DAMAGE_MULTIPLIER, COUNTER_EMPOWERED_MULTIPLIER,
  COUNTER_STUN_MS, WARRIOR_CHARGE_FOLLOW_MS, WARRIOR_CHARGE_SHOUT_BONUS_MS,
  REND_TICK_MS, REND_INITIAL_MULTIPLIER, REND_TICK_MULTIPLIER,
  KNIGHT_BLESSING_DAMAGE_MULTIPLIER, KNIGHT_BLESSING_DAMAGE_TAKEN_MULTIPLIER,
  RANGER_HASTE_INTERVAL_MULTIPLIER,
  VOLLEY_RANGE, VOLLEY_HALF_ANGLE, VOLLEY_TARGETS, PIERCING_RANGE, PIERCING_HALF_WIDTH, PIERCING_TARGETS } from '@mmo/shared';
import type { CombatMotion, SkillBusyReason, SkillErrorReason, UseErrorReason } from '@mmo/shared';
import {
  BUILDING_BLUEPRINT_ITEM_IDS, BUILDING_BODY_HEIGHT, BUILDING_MATERIAL_IDS, BUILDING_MATERIAL_ITEMS,
  BUILDING_PART_DEFS, BUILDING_SCHEMA_VERSION, BUILDING_MAX_DEPTH, BUILDING_MAX_INTERIOR_FURNITURE, BUILDING_MAX_WIDTH,
  BuildingWorld, blueprintOccupancy, blueprintProblem, buildingFurnitureSize, buildingZoneProblem, buildingPartSize,
  buildingWorldProblem, doorApproachCells, encodeBuildingBlueprint, pieceIndexAtCell, pieceMaterialCost, pieceRefund,
  placementRect, readBuildingUnlocks, unlockBuildingBlueprint,
} from '@mmo/shared';
import type {
  BuildingBlueprint, BuildingBlueprintId, BuildingClearRequest, BuildingInteriorRequest, BuildingPiece,
  BuildingPlaceRequest, BuildingRemoveRequest, BuildingSyncRequest, BuildingWire, BuildingErrorReason, PlacedBuilding,
} from '@mmo/shared';
import { GrowthStats } from './growthStats';
import { WorldInteractions } from './worldInteractions';
import { DragonChallenge, dragonWorldKey } from './dragonChallenge';
import { dragonDropKey, dragonMageDropKey } from './dragonChallenge';
import type { DragonBattle, DragonCycle, DragonReward } from './dragonChallenge';
import { discardPosition } from './discard';
import { MonsterHabitatPlanner } from './monsterSpawns';
import { monsterDamageTakenMultiplier } from './monsterAi';
import type { MonsterHabitat, MonsterSpawn } from './monsterSpawns';
import {
  ANCIENT_DRAGON, bridgeById, dragonLevelFor, dragonStats, dragonWindowStart, nextDragonSpawnAt,
  APPEARANCE_CHANGE_COOLDOWN_MS, appearanceAvailable, sameAppearance, EQUIP_SLOTS,
  BATTLE_FURY_DAMAGE_MULTIPLIER, BATTLE_FURY_INTERVAL_MULTIPLIER, BATTLE_SIGIL_DROP_CHANCE,
  CHARGED_STRIKE_DAMAGE_MULTIPLIER, GUARD_DAMAGE_MULTIPLIER,
  CHESTS,
  AOI_CELL_SIZE,
  ATTACK_RANGE,
  attackProfile, firearmProblem, isPistol, GAME_PROTOCOL_VERSION, PISTOL_MAGAZINE_SIZE, PISTOL_RELOAD_MS,
  MANUAL_ATTACK_TIMEOUT_MS,
  armoredDamage, bagRoom, bagTotals, cloneGemMap, cloneSlots, combatStats, contractBoardPosition, readGemMap, sameGemList, sameGemMap, stackGemList, packGemFields,
  lifestealHeal, thornsDamage, THORNS_ARMOR_BREAK_MS,
  equipFromBag, equipmentDrop, FIELD_LOOT, combineGems, decomposeGem,
  putInBag, readAffixMap, readBag, readBlessingMap, readBonusMap, readAwakenMap, readEquipment, readSocketMap, sameAffixes, sameBonusList, sortBag, swapBagSlots, takeFromBag, TREASURE_LOOT, unequipToBag,
  portalById, portals, teleportCost, TELEPORT_COOLDOWN_MS, TELEPORT_ITEM, TELEPORT_SIGIL_COST, CAPITAL_PORTAL_ID,
  buyProblem,
  DISCARD_COOLDOWN_MS, prepareDiscard, readDiscardRequestId,
  levelDamage, levelForXp,
  DROP_LIFETIME_MS,
  RETURN_SCROLL_CAST_MS, RETURN_SCROLL_COOLDOWN_MS,
  DROP_PICKUP_DELAY_MS,
  DROP_SCATTER_RADIUS,
  FIELD_LOOT_ITEM_CHANCE, FIRE_LOOT_RADIUS, FIRE_TREASURE_LOOT_ITEM_CHANCE, TREASURE_LOOT_ITEM_CHANCE,
  MATERIAL_DROP_CHANCE, HIGH_LEVEL_MATERIAL_DROP_CHANCE,
  GOLD_DROP_MAX,
  GOLD_DROP_MIN,
  QUEST_INTERACTION_RANGE,
  AFK_HUNTER,
  MONSTER_RARE_SPAWNS, MONSTER_RARE_GOLD_MULTIPLIER, MEME_MONSTER_ATTACKS, MEME_MONSTER_TUNING, memeMonsterPool, RIFT_SURGE, nextRiftSurgeAt, mulberry32,
  unlockedMonsterSkills, MONSTER_AFFIXES, monsterResistances,
  isValidMoveTarget,
  isWalkable,
  ITEMS,
  MAP_LAYOUT_VERSION, valleyPhase,
  MAX_TOTAL_XP,
  MAX_DIRECT_MOVES_PER_TICK,
  MAX_PATHFINDS_PER_TICK,
  MONSTERS,
  MONSTER_AGGRO_RADIUS, MONSTER_LOSE_RADIUS, TAUNT_RANGE,
  MONSTER_LEASH_RADIUS,
  MONSTER_ATTACK_INTERVAL_MS,
  MONSTER_CONTRIBUTION_WINDOW_MS,
  MONSTER_QUEST_CREDIT_RATIO,
  MONSTER_RESPAWN_PLAYER_MARGIN, MONSTER_RESPAWN_PRESSURE_RATIO, MONSTER_RESPAWN_PRESSURE_SCALE,
  MONSTER_SPAWN_SPACING, STARTER_HIGH_LEVEL_MARGIN, REGULAR_MONSTER_KINDS, MAP_MONSTER_ELITE, MAP_MONSTER_RARE,
  MONSTER_STOP_DISTANCE,
  monsterDamage,
  monsterMaxHp,
  monsterXpMilli, XP_SCALE, storyXp, canEquip, duplicateSeriesChance,
  MOVE_MIN_INTERVAL_MS,
  SHORT_DIRECT_MOVE_RANGE,
  keyboardDistance,
  MOVE_SPEED,
  runningJumpWaypoint,
  merchantPosition,
  warehousePosition,
  insideSameHouse,
  warehouseSlotPrice,
  warehouseUpgradeProblem,
  WAREHOUSE_BASE_SIZE,
  WAREHOUSE_MAX_SIZE,
  WAREHOUSE_RANGE,
  Pathfinder,
  PICKUP_RADIUS,
  pickupRadiusFor,
  SCAVENGER_PICKUP_BONUS,
  creditScavengerPickup,
  SCAVENGER_ITEMS,
  SCAVENGER_REWARD_GOLD,
  SCAVENGER_REWARD_SIGILS,
  playerMaxHp,
  PLAYER_RESPAWN_MS,
  PARTY_LOOT_PRIORITY_MS,
  PARTY_SHARE_RADIUS,
  PARTY_XP_BONUS,
  PARTY_XP_BONUS_MAX,
  ITEM_USE_LOCKOUT_MS,
  POTION_COOLDOWN_MS,
  POTION_DROP_CHANCE,
  PVP_DISCONNECT_MS,
  PVP_LOOT_EXCLUSIVE_MS,
  questSnapshot,
  readQuestState,
  contractObjective, refreshContractBoard,
  bountyOfficerPosition, refreshWeeklyBoard, refreshWeeklyState, weeklyOffers, weeklyReward, weeklySlotFree,
  WEEKLY_SLOTS, WEEKLY_INTERACTION_RANGE, MAX_WEEKLY_REVISION, WEEKLY_UNLOCK_LEVEL, WEEKLY_UNLOCK_STORY,
  WEEKLY_DRAGON_STORY, WEEKLY_FREE_REFRESHES, WEEKLY_REFRESH_COSTS, WEEKLY_CLEAR_MERIT, WEEKLY_CLEAR_EMBER,
  storyClue, storyReady, placeStorySites, chestWorldKey,
  REGEN_DELAY_MS,
  SET_BREAKER_SPREAD_CHANCE, SET_BREAKER_SPREAD_COOLDOWN_MS, SET_BREAKER_SPREAD_MS, SET_BREAKER_SPREAD_RADIUS,
  SET_DRAGON_BLOOD_COOLDOWN_MS, SET_DRAGON_BLOOD_INTERVAL_MULTIPLIER, SET_DRAGON_BLOOD_LIFESTEAL,
  SET_DRAGON_BLOOD_MS, SET_DRAGON_BLOOD_THORNS_MULTIPLIER, SET_DRAGON_BLOOD_THRESHOLD,
  SET_LAST_STAND_COOLDOWN_MS, SET_LAST_STAND_DAMAGE_MULTIPLIER, SET_LAST_STAND_DURATION_MS, SET_LAST_STAND_HEAL_FRACTION,
  SET_MOON_REVIVE_COOLDOWN_MS, SET_MOON_REVIVE_HEAL_FRACTION, SET_MOON_REVIVE_MANA,
  SET_MOON_SHIELD_BONUS, SET_MOON_SHIELD_DURATION_MS,
  SET_OATH_SHIELD_FRACTION, SET_OATH_SHIELD_INTERVAL_MS, SET_OATH_SHIELD_MS,
  SET_RIFT_ECHO_DAMAGE_MULTIPLIER, SET_RIFT_ECHO_MIN_TARGETS, SET_RIFT_ECHO_PVP_DAMAGE_MULTIPLIER,
  SET_RIFT_RADIUS_BONUS, SET_RIFT_TARGET_BONUS,
  SET_SPELL_POWER_CAP,
  SET_SUNDRAKE_COOLDOWN_MS, SET_SUNDRAKE_COST_MULTIPLIER, SET_SUNDRAKE_CRIT_RATE,
  SET_SUNDRAKE_LOW_HP_BONUS, SET_SUNDRAKE_LOW_HP_THRESHOLD, SET_SUNDRAKE_MS,
  SET_SUNDRAKE_PVP_COST_MULTIPLIER, SET_SUNDRAKE_PVP_CRIT_RATE, SET_SUNDRAKE_PVP_SPELL_POWER,
  SET_SUNDRAKE_SPELL_POWER, SET_SUNDRAKE_THRESHOLD,
  INTERACTION_RANGE,
  SAFE_ZONE_RADIUS,
  setEffects, hasSetEffect, craftMilitary, militarySteelDrop, rollWolfGuard,
  SHOP_RANGE,
  sanitizeName,
  sellProblem,
  SKILLS,
  setPath,
  SPAWN_RADIUS,
  stepMover,
  SWORD_DROP_CHANCE, SWORD_DROP_MAX_LEVEL,
  TICK_RATE, TICK_MS,
  STORY_CHAPTERS,
  MAX_ACTIVE_CONTRACTS,
  MAX_CONTRACT_REVISION,
  mentorPosition,
  patrolSites,
  villageAt,
  villagePvpProblem,
  villagePosition,
  villagePositions,
} from '@mmo/shared';
import { AWAKENING_COSTS, AWAKENING_MAX_LEVEL, BONUS_MECHANIC_RULES, EQUIPMENT_TOTAL_CAPS, bonusInjectCost, bonusMechanicCooldown, bonusReforgeCost, bonusSkillModifiers, bonusSummary, isAwakenable, rollInjectedBonus, rollReforgeBonus, sanitizeAwakening } from '@mmo/shared';
import { addRune, mergeRunes, payRuneCraft, readRunePouch, rollBonusList, RUNE_MERGE_GOLD, runeCraftProblem, runeOpenCost, runeOpenProblem, runeSockets, socketProblem, socketRune, unsocketProblem, unsocketRune } from '@mmo/shared';
import {
  ACHIEVEMENTS, DAILY_CHEST_REWARDS, DAILY_GOALS, DAILY_STREAK_MILESTONES, IMPRINT_MILESTONES,
  MONTHLY_GOAL_WEEKS, MOUNT_SPEED_FACTOR, NEWYEAR_FORTUNES, NEWYEAR_SHOP, NEWYEAR_SIGN_REWARDS, NEWYEAR_TASKS, NEWYEAR_WORLD_TIERS,
  WEEKLY_BONUS_THRESHOLDS, achievementKey, achievementTierReady, beijingDayKey, beijingMonthKey,
  createDailyState, creditEvent, dailyChestReady, frameUnlocked, imprintMilestoneReady, milestoneAvailable,
  backUnlocked, mountOwned, newYearFortuneIndex, newYearReadyTaskIndexes, newYearReadyTaskPoints, newYearShopOwned, newYearSignDay, newYearTaskReady, newyearClosedReason, readMonthlyState, refreshNewYearDay, refreshStreak, titleUnlocked,
  touchActiveDay, weekKey,
} from '@mmo/shared';
import type { FestivalErrorReason, FestivalOp, FestivalReward } from '@mmo/shared';
import type { RuneErrorReason, RunePouch, RuneTarget } from '@mmo/shared';
import {
  SPRING_ARENA, SPRING_BLESS_RANGE, SPRING_BLESS_REWARD, SPRING_BUFF, SPRING_CONTRIBUTION, SPRING_CRACKER,
  SPRING_EVENT_NAME, SPRING_LANTERNS, SPRING_NEW_YEAR_GIFT_WINDOW_MS, SPRING_NIAN, SPRING_NIAN_MODIFIERS, SPRING_NIAN_REWARDS,
  SPRING_PARADE, SPRING_PHASE_TITLES, SPRING_PILLARS, SPRING_RED_PACKET, SPRING_RED_PACKET_LANTERNS, SPRING_RIDDLE_RANGE,
  SPRING_RIDDLE_REWARDS, SPRING_RIDDLE_STANDS, SPRING_SHOP, SPRING_SU, SPRING_TRUCE_TEXT,
  activeSpringNianSession, nextSpringNianSession, springFestivalAt,
  springBeijingDayStart, springBlessSpotFor, springBuffActive, springDailyRiddles, springParadePosition, springRedPacketChances,
  springNianScaleFactor, refreshSpringState,
} from '@mmo/shared';
import type {
  MountId, SpringErrorReason, SpringEventView, SpringFxMessage, SpringFxKind, SpringLeaderboardEntry,
  SpringNianSession, SpringOp, SpringSelfView,
} from '@mmo/shared';
import {
  addThreat, chooseThreatTarget, decayThreat, HEAL_THREAT_RATIO_ATTACKED, HEAL_THREAT_RATIO_OTHER,
  CONTRIBUTION_ELIGIBLE_RATIO, THREAT_ENABLED, THREAT_INITIAL, THREAT_MULTIPLIER_BLAST,
  THREAT_PER_DAMAGE, threatRuneBonus, validThreatIds,
} from '@mmo/shared';
import { applyTaunt, clearThreat, forgetThreat, isAttackedBy, threatSummary } from './threat';
import { BattleContributions } from './contributions';
import type { Contribution } from './contributions';
import type {
  Appearance, CharacterProfile, ClientMsg, BagSlots, Equipment, EquipSlot, DiscardRequest, DiscardErrorReason, Affix, AffixMap, BonusAffix, BonusMap,
  EntityInfo,
  ContractOffer,
  ContractProgress,
  WeeklyErrorReason,
  WeeklyKind,
  PatrolSiteId,
  Faction,
  GameMap,
  Inventory,
  ItemId,
  MapMonsterMark,
  Point,
  QuestState,
  StorySite, StoryErrorReason,
  RegularMonsterKind,
  SkillId,
  ServerMsg,
  SetFxKind,
  SetId,
  SetEffects, ArmorSeriesId, MilitaryCraft,
  Village,
} from '@mmo/shared';
import { AoiGrid } from './aoi';
import { WorldChat } from './chat';
import { carriesTwoHandedMelee, info, round2 } from './entityProjection';
import { MessageDispatcher } from './messageDispatcher';
import { VisibilityManager } from './visibilityManager';
import { ReplicationService } from './replicationService';
import { SnapshotPublisher } from './snapshotPublisher';
import { DropGrid } from './drops';
import { activeEffects } from './entity';
import type { Character, Connection, Drop, Entity, Monster, MonsterAiState, Player } from './entity';
import { MonsterAi } from './monsterAi';
import type { AiHost } from './monsterAi';
import type { CharacterState } from './characters';
import { lootKey } from './pvpLoot';
import type { BuildingChange, LootStack, LootTransfer, SavedLootStack } from './pvpLoot';
import { planPvpLoss } from './pvpLoss';
import type { WorldCompute, PathJob, PathResult } from './compute';
import { Durations, WorldProfile } from './metrics';
import { Parties } from './parties';
import { Duels } from './duels';
import { Platforms } from './platforms';
import type { PlatformSnapshot } from './platforms';
import type { DuelRequest, PlatformClientMsg } from '@mmo/shared';

export type { Connection } from './entity';

export interface WorldStats {
  spellsStarted: number; spellsCompleted: number; spellsCancelled: number; spellHits: number; shieldAbsorbed: number; manaPotionsUsed: number;
  /** 累计完成的玩家寻路次数。 */
  pathfinds: number;
  /** 因为每 tick 上限或个人间隔而推迟到后面 tick 的次数。 */
  deferredPathfinds: number;
  /** 没通过校验的 moveTo 数量。 */
  rejectedMoves: number;
  /** 累计的命中次数（玩家打怪物和怪物打玩家）。 */
  hits: number;
  /** 累计掉到地上的物品堆数。 */
  dropped: number;
  /** 累计被捡起的物品堆数。 */
  pickedUp: number;
  /** 累计从商人那里买的、卖给商人的物品个数。 */
  bought: number;
  sold: number;
  pistolShots: number;
  reloadsStarted: number;
  reloadsCompleted: number;
  /** 累计写入的仇恨条目数。 */
  threatEntries: number;
  /** 累计因仇恨切换怪物目标的次数。 */
  threatSwitches: number;
  /** 同步累计轮次、实际计算的怪物数、接收人数，以及最近一轮和峰值耗时。 */
  threatSyncRounds: number;
  threatSyncMonsters: number;
  threatSyncRecipients: number;
  threatSyncMs: number;
  threatSyncMaxMs: number;
}

export interface PlayerState {
  weaponGem?: GemId;
  pickaxe?: Pickaxe;
  mana: number;
  focus?: number;
  assets: VillageAssets;
  name: string;
  x: number;
  z: number;
  moving: boolean;
  hp: number;
  dead: boolean;
  /** 背包内容的一份拷贝。 */
  items: Inventory;
  slots: BagSlots;
  equipment: Equipment;
  /** 装备位词条必须和 equipment 一起交给存档，否则下线时会被写成空对象。 */
  equipmentAffixes: AffixMap;
  /** 装备位随机特殊属性，与 equipment 一起存档。 */
  equipmentBonus: BonusMap;
  /** 装备位强化等级和词条同理，必须随装备一起存档。 */
  equipmentEnhance: EnhanceMap;
  /** 装备位强化祝福值。 */
  equipmentBlessing: BlessingMap;
  /** 装备位额外开启的符文孔数。 */
  equipmentSockets: SocketMap;
  /** 各装备位镶嵌的宝石。 */
  equipmentGems: GemMap;
  /** 装备位巨龙传奇觉醒阶数。 */
  equipmentAwaken: AwakenMap;
  /** 符文袋；和背包一样只能由服务器改。 */
  runes: RunePouch;
  /** 手里拿的武器，空手是 null。 */
  weapon: ItemId | null;
  xp: number;
  quests: QuestState;
  skillRanks?: SkillRanks;
  skillRevision?: number;
}

interface PlayerProfile extends CharacterProfile {
  accountId?: number;
  buildingUnlocks?: readonly BuildingBlueprintId[];
  weaponGem?: GemId;
  pickaxe?: Pickaxe;
  mines?: ChestState[];
  attributes?: AttributeAllocation;
  talents?: TalentState;
  skillRanks?: SkillRanks;
  skillRevision?: number;
  respawning?: boolean;
  mana?: number;
  focus?: number;
  assets?: VillageAssets;
  slots?: BagSlots;
  equipment?: Equipment;
  equipmentAffixes?: AffixMap;
  equipmentBonus?: BonusMap;
  equipmentEnhance?: EnhanceMap;
  equipmentBlessing?: BlessingMap;
  equipmentSockets?: SocketMap;
  equipmentGems?: GemMap;
  equipmentAwaken?: AwakenMap;
  runes?: RunePouch;
  characterId: number;
  xp?: number;
  quests?: QuestState;
}

export interface WorldPersistence {
  platform?(state: PlatformSnapshot): void;
  results?(result: Results, confirm: () => void): void;
  relic?(change: RelicChange, confirm: () => void): void;
  save(characterId: number, state: CharacterState): void;
  settleDragon?(battle: DragonBattle, confirm: (settledAt: number | null) => void): void;
  appearance?(characterId: number, appearance: Appearance): void;
  /** 春节当期驱年榜变化时持久化；可选，测试世界不实现时只保留内存榜。 */
  springLeaderboard?(year: number, entries: readonly SpringLeaderboardEntry[]): void;
  transfer(
    characterId: number,
    state: CharacterState,
    change: LootTransfer,
    confirm: (id: string, settledAt: number, conflict?: TalentState, skillConflict?: boolean) => void,
  ): void;
}

export interface MonsterState {
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  respawnAt: number;
  habitatId: string | null;
  moving: boolean;
  hp: number;
  maxHp: number;
  dead: boolean;
  ai: MonsterAiState;
  monsterKind: Monster['monsterKind'];
  level: number;
  /** 是否还在场上。尸体消失之后到重生之前为 false。 */
  inWorld: boolean;
}

const DT = 1 / TICK_RATE;
/** 这个格宽让一次拾取最多跨三个横格和三个纵格。 */
const DROP_CELL_SIZE = Math.max(2, PICKUP_RADIUS);
/** 掉落物离尸体至少这么远，免得和尸体叠在一起看不清。 */
const DROP_SCATTER_MIN = 0.5;
const BUILDING_ACTION_RANGE = 8;
/** 世界地图打开期间重新采集怪物标记的间隔；只推给正在看地图的玩家。 */
const MAP_MONSTER_REFRESH_MS = 2000;
const DISCONNECTED: Connection = { send() {} };

interface SpringContributionRecord {
  damage: number;
  shield: number;
  swallow: number;
  su: number;
  wick: number;
  relight: number;
  taken: number;
  /** 引撞铜柱次数。 */
  pillar: number;
  /** 抢回贪食福袋次数。 */
  bag: number;
  /** 四灯全亮、连续打断等额外贡献点数。 */
  roleBonus: number;
  lastAt: number;
}

interface SpringWickRuntime {
  id: number;
  x: number;
  z: number;
  appearAt: number;
}

interface SpringBagRuntime {
  id: number;
  x: number;
  z: number;
  expireAt: number;
}

interface SpringGroundCast {
  x: number;
  z: number;
  radius: number;
  resolveAt: number;
  damage: number;
}

interface SpringChargeCast {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  resolveAt: number;
  pillar: number;
  /** 被选为冲撞目标的玩家，撞柱后获得引怪贡献。 */
  luredBy: number;
}

interface SpringSessionRuntime {
  key: string;
  session: SpringNianSession;
  nowStart: number;
  nowEnd: number;
  nianId: number;
  phase: 1 | 2 | 3;
  shield: number;
  maxShield: number;
  staggerUntil: number;
  swallowNextAt: number;
  swallowEndsAt: number;
  groundNextAt: number;
  chargeNextAt: number;
  escaping: boolean;
  escapeEndsAt: number;
  escapeSlowUntil: number;
  lanterns: boolean[];
  wicks: SpringWickRuntime[];
  bags: SpringBagRuntime[];
  bagSeq: number;
  suIds: Set<number>;
  suStates: Map<number, { lantern: number; carrying: boolean; channelUntil: number; fleeStart: number; nextAttackAt: number; thief: boolean }>;
  nextSuWaveAt: number;
  groundCasts: SpringGroundCast[];
  chargeCast: SpringChargeCast | null;
  contributions: Map<number, SpringContributionRecord>;
  settled: boolean;
  lastEventKey: string;
  lastBroadcastAt: number;
  finaleUntil: number;
  lastAllLanternBonusAt: number;
  lastSwallowInterrupter: number;
  swallowInterruptStreak: number;
  nextScaleAt: number;
  participantCount: number;
  scaleFactor: number;
}

/**
 * 权威的游戏世界：所有位置、血量、物品和金币都由这里计算，
 * 客户端只能提交移动、战斗、使用、换装、整理和买卖意图，最终状态都由服务器计算。
 */
export class World {
  private nextMageCastId = 1;
  private readonly duels: Duels;
  private readonly frontline: Frontline;
  private readonly arena: Arena;
  /** 有玩家热度、通缉或前线状态变化时，在本步结束前补发一次个性化 pvpState。 */
  private pvpDirty = false;
  private readonly parties: Parties;
  readonly platforms: Platforms;
  private readonly dragon: DragonChallenge;
  private boss?: Monster;
  /** 下一次固定钟点刷新的世界时间；到点移除旧龙并刷新。 */
  private dragonNextSpawnAt = 0;
  /** 最近一次有玩家在仇恨范围内的时间；超过脱战时间就回满血。 */
  private dragonLastEngagedAt: number | null = null;
  /** 本轮刷新是否已经预告过。 */
  private dragonWarned = false;
  /** 稀有精英的驻点定义，复活时按实体编号查公告里的地名。 */
  private readonly rareById = new Map<number, RareMonsterSpawn>();
  /** 梗怪刷新位抽签用的随机源，跟地图种子走，刷新顺序可复现。 */
  private memeRandom: () => number = Math.random;
  /** 复读机分裂出的分身：不复活，尸体消失后要移除，避免长局不断堆积。 */
  private readonly memeClones = new Set<number>();
  /** 普通怪技能留下的地面区域；只存内存，按 tick 结算。 */
  private readonly monsterZones = new Map<number, {
    id: number; ownerId: number; fx: string; x: number; z: number; radius: number; until: number;
    nextTick: number; tickMs: number; damage: number; slowMs: number; dot?: import('@mmo/shared').MonsterDotSpec;
  }>();
  private nextZoneId = 1;
  /** 精英词缀抽签用的独立随机源，不消耗掉落随机数。 */
  private affixRandom: () => number = Math.random;
  /** 裂隙涌动：调度由启动入口开启，测试和单世界对局不调用就不会触发。 */
  private riftSurgeNextAt = 0;
  private riftSurgeWarned = false;
  private riftSurgeIds: number[] = [];
  private riftSurgeUntil = 0;
  private riftSurgeRounds = 0;
  /** 挂机猎手：调度只由启动入口开启，测试和单世界对局不调用就不会触发。 */
  private afkHunterEnabled = false;
  /** 空闲多久算挂机。只有本地预览会传更短的值，正式服沿用 AFK_HUNTER.idleMs。 */
  private afkHunterIdleMs: number = AFK_HUNTER.idleMs;
  private afkHunterScanAt = 0;
  /** 猎手实体编号 → 目标玩家与消散时间。 */
  private readonly afkHunters = new Map<number, { playerId: number; until: number }>();
  /** 玩家实体编号 → 下一次可以刷出猎手的世界时间。 */
  private readonly afkHunterCooldowns = new Map<number, number>();
  /** 全服积分累计：活动期间所有玩家获得积分都会推进，用于全服点亮档位。 */
  private festivalWorldSparks = 0;
  /** 春节「年兽闹春」活动状态，只在内存运行，奖励与进度落到角色 quests.spring。 */
  private spring: SpringSessionRuntime | null = null;
  private springTruceCenter: { x: number; z: number; until: number } | null = null;
  private springWarnedKey = '';
  private springWickSeq = 1;
  private springAnnounceAt = 0;
  private springFinishedKey = '';
  private springPhaseKey = '';
  private springLastCountdown = -1;
  /** 本进程已宣布守岁礼的年份；防重领以角色存档的 newYearGiftYear 为准。 */
  private springNewYearYear = 0;
  /** 当期驱年榜，按贡献最高值保留前 20 名。 */
  private springLeaderboard = new Map<number, SpringLeaderboardEntry>();
  private springLeaderboardYear = 0;
  readonly interactions: WorldInteractions;
  readonly relics: RelicTransport;
  readonly military: MilitaryService;
  private relicGuard?: Monster;
  readonly chat: WorldChat;
  readonly map: GameMap;
  readonly buildings: BuildingWorld;
  readonly growth = new GrowthStats();
  readonly stats: WorldStats = {
    pathfinds: 0,
    deferredPathfinds: 0,
    rejectedMoves: 0,
    hits: 0,
    dropped: 0,
    pickedUp: 0,
    bought: 0,
    sold: 0,
    spellsStarted: 0, spellsCompleted: 0, spellsCancelled: 0, spellHits: 0, shieldAbsorbed: 0, manaPotionsUsed: 0,
    pistolShots: 0, reloadsStarted: 0, reloadsCompleted: 0,
    threatEntries: 0, threatSwitches: 0, threatSyncRounds: 0, threatSyncMonsters: 0,
    threatSyncRecipients: 0, threatSyncMs: 0, threatSyncMaxMs: 0,
  };
  private readonly sentSetState = new WeakSet<Player>();
  /** 已确认装备对象不变时复用套装效果来源，避免每次命中都重新遍历五个防具位。 */
  private readonly setEffectCache = new WeakMap<Equipment, SetEffects>();
  private readonly skillHistory = new Map<number, {
    expiresAt: number;
    active: Partial<Record<SkillId, number>>;
    pursuitReady?: number;
    survivalReady?: number;
  }>();
  private skillCursor?: MapIterator<number>;
  private readonly pathfinder: Pathfinder;
  /** 怪物用的寻路器：安全区里的格子在它眼里也是障碍。 */
  private readonly monsterPathfinder: Pathfinder;
  private readonly villages: Village[];
  private readonly merchants: Point[];
  /** 每个村庄安全区的仓库管理员；和商人一样是固定位置，不是网络实体。 */
  private readonly warehouses: Point[];
  private readonly questSites: ReturnType<typeof patrolSites>;
  private readonly patrolPoints: [PatrolSiteId, Point][];
  private readonly aoi: AoiGrid;
  private readonly view: VisibilityManager;
  private readonly messages: MessageDispatcher;
  private readonly publisher: SnapshotPublisher;
  private readonly replication: ReplicationService;
  /** 驻点与怪物当前位置分开索引，追击离家后也不能让另一只怪占据它的家。 */
  private readonly monsterHomes: AoiGrid;
  private habitatPlanner?: MonsterHabitatPlanner;
  /** 登录欢迎包携带的怪物刷新点，供客户端任务日志点击怪物名时寻路；不参与服务端判定。 */
  private spawnHints: MonsterSpawn[] = [];
  /** 正打开世界地图的玩家编号；打开时推一次，之后按固定间隔刷新。 */
  private readonly mapMonsterViewers = new Set<number>();
  private nextMapMonstersAt = 0;
  private readonly mapMonsterRequestAt = new WeakMap<Player, number>();
  /** 所有实体，包括玩家、怪物和地上的物品。AOI 里的 id 都能在这里找到。 */
  private readonly entities = new Map<number, Entity>();
  private readonly players = new Map<number, Player>();
  private readonly characters = new Map<number, Player>();
  private readonly monsters: Monster[] = [];
  private readonly monstersById = new Map<number, Monster>();
  /** 普通战利品按出现时间排列。PvP 战利品可能较晚从数据库确认，单独检查它们的时限。 */
  private readonly drops = new Map<number, Drop>();
  private readonly persistentDrops = new Set<Drop>();
  private readonly discardRequests = new WeakMap<Connection, { session: string; sequence: number }>();
  private readonly workshopRequests = new WeakMap<Connection, number>();
  private readonly talentRequests = new WeakMap<Connection, number>();
  private readonly skillRequests = new WeakMap<Connection, number>();
  private readonly teleportRequests = new WeakMap<Connection, number>();
  private readonly craftRequests = new WeakMap<Connection, number>();
  private readonly equipRequests = new WeakMap<Connection, { last: number; confirmed?: number }>();
  private readonly dropGrid: DropGrid;
  /** 最大拾取范围覆盖到的玩家格子和重叠的掉落堆数。 */
  private readonly pickupCells = new Map<number, number>();
  readonly storySites: readonly StorySite[];
  private readonly ai: MonsterAi;
  private readonly lootRandom: () => number;
  private readonly nearbyDrops: Drop[] = [];
  /** 这个 tick 里每堆掉落最近的合法拾取者，以及对应的距离。 */
  private readonly nearestPickers = new Map<number, Player>();
  private readonly nearestPickerDist = new Map<number, number>();
  private readonly plannedPickers = new Set<Player>();
  /** 最近拾取者是按哪个时刻算的；只有同一个时刻的拾取才按距离让位。 */
  private pickPlanAt = -1;
  private pathQueue: Player[] = [];
  /** 已结束但还没结算完的键盘或摇杆路段。Map 保留先来顺序，超出检查额度的玩家下一步优先。 */
  private readonly keyboardSteps = new Map<Player, {
    segments: { from: number; until: number; goal: Point }[];
    until: number;
    stopSeq?: number;
  }>();
  private completedPaths: { paths: PathResult[]; receivedAt: number }[] = [];
  private clock = 0;
  readonly moveWait = new Durations();
  readonly pathDispatch = new Durations();
  readonly pathApply = new Durations();
  readonly profile = process.env.WORLD_PROFILE === '1' ? new WorldProfile() : undefined;
  readonly phases = {
    tickPaths: new Durations(), tickMonsters: new Durations(), tickPickupPlan: new Durations(),
    tickPlayers: new Durations(), tickEvents: new Durations(), syncCollect: new Durations(),
  };
  get syncStats() { return this.replication.syncStats; }
  stopReplication(): void { this.publisher.close(); }
  get syncWait() { return this.publisher.syncWait; }
  get syncDelivery() { return this.replication.syncDelivery; }
  private nextId = 1;
  private tickCount = 0;

  /** 正式服与本地预览共用掉落开关。单测、测算仍可通过构造函数独立控制随机序列。 */
  static withRandomDrops(map: GameMap, persistence?: WorldPersistence, compute?: WorldCompute, wallClock?: () => number): World {
    return new World(map, Math.random, persistence, compute, undefined, undefined, undefined,
      wallClock ?? (() => performance.timeOrigin + performance.now()), Math.random, undefined, undefined, undefined,
      Math.random, () => randomInt(10_000) / 10_000, Math.random, Math.random, Math.random);
  }

  /** lootRandom 决定掉什么、掉在哪，返回 [0, 1) 的随机数。测试里可以换成固定的序列。 */
  constructor(map: GameMap, lootRandom: () => number = Math.random, private readonly persistence?: WorldPersistence,
    private readonly compute?: WorldCompute, interactionRandom: () => number = Math.random,
    /** 抽符文候选与暴击各自独立，不能复用掉落随机序列，否则掉落测试的固定序列会变。 */
    affixRandom: () => number = Math.random,
    private readonly critRandom: () => number = Math.random,
    private readonly wallClock: () => number = () => performance.timeOrigin + performance.now(),
    /** 职业散件与军装碎甲使用独立于通用掉落的随机源，实服与预览由 withRandomDrops 启用。 */
    private readonly setRandom: () => number = () => 1,
    /** 铁匠强化独立随机源；失败重试沿用已算好的结果，不重新抽取。 */
    private readonly enhanceRandom: () => number = Math.random,
    /** 法师武器掉落独立随机源；没有在线法师参与时不消耗。 */
    private readonly mageRandom: () => number = Math.random,
    private readonly duplicateRandom: () => number = Math.random,
    /** 军用钢锭独立判定，实服与预览由 withRandomDrops 启用。 */
    private readonly steelRandom: () => number = () => 1,
    /** 命中独立抽取。实服与预览启用随机，单测可指定命中或落空，不干扰掉落与暴击。 */
    private readonly accuracyRandom: () => number = () => 0,
    private readonly runeRandom: () => number = () => 1,
    private readonly wolfRandom: () => number = () => 1,
    /** 随机特殊属性独立随机源；未注入时不生成，避免旧单测的固定掉落序列变化。 */
    private readonly bonusRandom?: () => number) {
    this.map = map;
    this.dragon = new DragonChallenge(dragonWorldKey(map.seed));
    this.lootRandom = lootRandom;
    this.villages = villagePositions(map.size);
    this.merchants = this.villages.map(({ faction }) => merchantPosition(map.size, faction));
    this.warehouses = this.villages.map(({ faction }) => warehousePosition(map.size, faction));
    this.questSites = patrolSites(map);
    this.patrolPoints = Object.entries(this.questSites) as [PatrolSiteId, Point][];
    this.storySites = map.sites?.story ?? placeStorySites(map);
    this.buildings = new BuildingWorld(map);
    this.pathfinder = new Pathfinder(map, this.buildings);
    this.monsterPathfinder = new Pathfinder(withSafeZonesBlocked(map, this.villages), this.buildings);
    this.aoi = new AoiGrid(map.size, AOI_CELL_SIZE);
    this.monsterHomes = new AoiGrid(map.size, AOI_CELL_SIZE);
    this.parties = new Parties({
      player: id => this.players.get(id),
      playerByCharacter: characterId => this.characters.get(characterId),
      players: () => this.players.values(),
    });
    this.platforms = new Platforms({
      now: () => this.wallClock(),
      playerByCharacter: characterId => this.characters.get(characterId),
      onlinePlayers: () => [...this.players.values()],
      commitInventory: p => this.commitInventory(p),
      sameParty: (a, b) => this.parties.sameParty(a, b),
      inSafeZone: (x, z) => this.inSafeZone(x, z),
      persist: snapshot => this.persistence?.platform?.(snapshot),
      spawnAllianceBoss: (allianceId, bossHp) => this.spawnAllianceBoss(allianceId, bossHp),
      despawnAllianceBoss: allianceId => this.despawnAllianceBoss(allianceId),
      ...(this.bonusRandom ? { bonusRandom: this.bonusRandom } : {}),
    });
    this.chat = new WorldChat(this.players, this.aoi, characterId => {
      const party = this.parties.partyOf(characterId);
      return party ? { id: party.id, members: this.parties.members(characterId) } : null;
    });
    this.duels = new Duels({
      player: id => this.players.get(id),
      sameParty: (a, b) => this.parties.sameParty(a.characterId, b.characterId) || this.platforms.sameAlliance(a.characterId, b.characterId),
      safe: p => this.inSafeZone(p.x, p.z),
      visible: (a, b) => this.pathfinder.lineOfSight(a.x, a.z, b.x, b.z),
      start: (p, other) => {
        this.stopPlayer(p); this.interactions.cancel(p); this.relics.cancel(p);
        this.view.pinPlayer(p, other);
      },
      finish: (p, other, now) => {
        if (p.targetId === other.id) this.stopPlayer(p);
        this.broadcastEffects(p, now);
        this.checkpoint(p);
      },
      arenaFinish: (players, reason, winnerId, now) => this.arena.onDuelFinished(players, reason, winnerId, now),
    });
    this.view = new VisibilityManager(this.aoi, this.players, this.entities, this.duels, this.profile);
    this.messages = new MessageDispatcher(this.players, this.view, this.profile);
    const clock = () => this.clock;
    this.replication = new ReplicationService(this.players, this.entities, this.view, clock, this.profile);
    this.publisher = new SnapshotPublisher(this.players, this.monsters, this.view, this.replication,
      clock, this.phases.syncCollect, this.compute);
    this.military = new MilitaryService({
      find: id => this.characters.get(id),
      players: () => this.players.values(),
      badge: (p, badge) => this.messages.broadcastNear(p.id, { t: 'militaryBadge', id: p.id, badge }),
      notice: (faction, text) => {
        const msg = this.chat.systemNotice(text);
        for (const p of this.players.values()) if (p.faction === faction && p.disconnectedUntil === null) p.conn.send(msg);
      },
      save: (result, done) => this.persistence?.results ? this.persistence.results(result, done) : done(),
      nearMentor: p => !!p.faction && this.nearQuestPoint(p, mentorPosition(this.map.size, p.faction)),
      supply: (p, bag, rank, military) => {
        p.bag = bag;
        this.transferLoot(p, { kind: 'inventory', military }, this.clock, () => {
          for (const [item, count] of militarySupplyItems(rank)) this.growth.produced(p, 'military', item, count);
        });
      },
    }, this.wallClock);
    this.relics = new RelicTransport(map, {
      character: id => this.characters.get(id),
      near: (p, at) => this.nearQuestPoint(p, at),
      broadcast: msg => this.messages.broadcastAll(msg),
      notice: text => this.messages.broadcastAll(this.chat.systemNotice(text)),
      carrier: (p, until) => this.messages.broadcastNear(p.id, { t: 'relicCarrier', id: p.id, until }),
      guard: point => this.spawnRelicGuard(point),
      escorts: (p, now) => this.parties.members(p.characterId).filter(m => m !== p && m.faction === p.faction &&
        !m.dead && m.disconnectedUntil === null && Math.hypot(m.x - p.x, m.z - p.z) <= 25 &&
        (now === undefined || this.parties.shareReady(p.characterId, m.characterId, now))),
      save: (change, p, reward, confirm, escorts) => {
        const at = this.wallClock();
        const military = p && reward ? [...this.military.ledger.reserve(p, 'delivery', at),
          ...escorts.flatMap(m => this.military.ledger.reserve(m, 'escort', at))] : [];
        if (p) this.transferLoot(p, { kind: 'relic', change, ...(reward && { assets: p.assets, military }) }, this.clock, () => {
          if (reward) {
            this.growth.gold(p, 'relic', RELIC.gold);
            this.publishMerit(p);
            // 远征进度在交付确认之后才记，和功勋一起发布。
            if (this.creditWeekly(p, 'expedition')) p.questUpdatePending = true;
          }
          confirm();
        });
        else if (this.persistence?.relic) this.persistence.relic(change, confirm);
        else confirm();
      },
    });
    this.frontline = new Frontline(map, {
      players: () => this.players.values(),
      player: id => this.players.get(id),
      announce: text => this.announceSystem(text),
      notice: (p, text) => { if (p.disconnectedUntil === null) p.conn.send({ t: 'pvpNotice', text }); },
      mail: (characterId, name, text, gold, items) => this.platforms.systemMail(characterId, name, text, gold, items),
      pvpPoints: (characterId, name, amount) => this.platforms.addPvpPoints(characterId, name, amount, this.wallClock()),
      healed: (p, amount) => this.messages.broadcastNear(p.id, { t: 'heal', id: p.id, amount }),
      walkable: (x, z) => isWalkable(this.map, x, z),
      safe: (x, z) => this.inSafeZone(x, z),
      dayKey: wallNow => allianceDayKey(wallNow),
      wake: () => { this.pvpDirty = true; },
      wallNow: () => this.wallClock(),
    });
    this.arena = new Arena(map, {
      player: id => this.players.get(id),
      teleport: (p, point, now) => this.teleportToArena(p, point, now),
      startDuel: (a, b, now) => this.duels.startArena(a, b, now),
      busy: (p, now) => this.arenaBusy(p, now),
      notice: (p, text) => { if (p.disconnectedUntil === null) p.conn.send({ t: 'pvpNotice', text }); },
      points: (p, amount) => this.platforms.addPvpPoints(p.characterId, p.name, amount, this.wallClock()),
      record: (p, result) => this.platforms.recordArenaResult(p.characterId, result),
      recordOf: p => this.platforms.arenaRecord(p.characterId),
      dayKey: () => allianceDayKey(this.wallClock()),
      walkable: (x, z) => isWalkable(this.map, x, z),
      safe: (x, z) => this.inSafeZone(x, z),
      dirty: () => { this.pvpDirty = true; },
    });
    this.dropGrid = new DropGrid(map.size, DROP_CELL_SIZE);
    const host: AiHost = {
      pathfinder: this.monsterPathfinder,
      playersNear: (m) => this.playersNear(m),
      findPlayer: (id) => this.players.get(id),
      inSafeZone: (x, z) => this.inSafeZone(x, z),
      canRespawn: (m, point) => this.canRespawnMonster(m, point),
      respawnDelayScale: m => this.respawnDelayScale(m),
      dealDamage: (attacker, target, amount, now, fx) => this.dealDamage(attacker, target, amount, now, undefined, fx ?? {}),
      healed: (m, amount) => this.messages.broadcastNear(m.id, { t: 'heal', id: m.id, amount }),
      // 黏糊和孢子复用寒霜减速，同时广播状态让受击者和其他玩家看到减速图标。
      slowed: (p, until, now) => {
        if (until <= (p.frostUntil ?? 0)) return;
        p.frostUntil = until;
        this.broadcastEffects(p, now);
      },
      moved: (m) => this.view.afterMove(m),
      hide: (m) => {
        this.removeFromView(m, false);
        m.inWorld = false;
      },
      show: (m) => {
        this.monsterHomes.move(m.id, m.homeX, m.homeZ);
        m.inWorld = true;
        this.view.addToView(m);
      },
      targetChanged: (m, previousId) => this.monsterTargetChanged(m, previousId),
      rareSpawned: (m) => {
        const rare = this.rareById.get(m.id);
        if (!rare) return;
        this.announceSystem(`${rare.meme ? '梗怪' : '稀有精英'}「${rare.name}」在${rare.zone}刷新了。`);
      },
      memeAggroed: (m) => {
        if (m.memeTaunt) this.tellNear(m, m.memeTaunt);
        // 奥利给：开打时给自己打气，只提高这只怪的普攻。
        if (m.meme === 'cheer' && !m.cheered) {
          m.cheered = true;
          m.attackDamage = Math.max(1, Math.round((m.baseDamage ?? m.attackDamage) * MEME_MONSTER_TUNING.cheer.damageMultiplier));
          this.tellNear(m, '「奥利给」给自己打了口气：普攻 +25%。');
        }
      },
      memeFled: (m) => this.tellNear(m, `「${m.name}」血量见底，掉头就跑！`),
      memeStrike: (m, text) => this.memeStrike(m, text),
      memeReroll: (m) => this.dressMemeSlot(m),
      onSkillHit: (m, p, skill, now) => this.applyMonsterSkillEffects(m, p, skill, now),
      cast: (m, cast) => this.messages.broadcastNear(m.id, { t: 'monsterCast', id: m.id, cast }),
      monsterState: (m) => this.messages.broadcastNear(m.id, { t: 'monsterState', id: m.id,
        shield: m.shield, shieldUntil: m.shieldUntil, phase: m.phase, staggerUntil: m.staggerUntil }),
      createZone: (m, spec, x, z, now) => this.createMonsterZone(m, spec, x, z, now),
      spawnMinion: (m, spec, now) => this.spawnMonsterMinions(m, spec, now),
      buffNearby: (m, buff, now) => this.buffNearbyMonsters(m, buff, now),
      effectsChanged: (target, now) => { if (target.kind === 'player') this.broadcastEffects(target, now); },
    };
    this.ai = new MonsterAi(host, map.seed);
    this.memeRandom = mulberry32(map.seed ^ 0x51ed270b);
    this.affixRandom = mulberry32(map.seed ^ 0x0a771ce5);
    this.interactions = new WorldInteractions({
      seed: map.seed,
      blocked: p => !!this.duels.opponentId(p.id) || this.keyboardSteps.has(p) || this.relics.channeling(p) || !!p.returnCast,
      work: (p, object, startedAt = this.clock) => {
        p.work = object ? { objectId: object.id, startedAt, x: object.x, z: object.z, tool: object.mine ? p.publishedPickaxe : 'axe' } : undefined;
        this.messages.broadcastNear(p.id, { t: 'workPose', id: p.id, pose: p.work ?? null });
      },
      worldKey: chestWorldKey(map.seed), objects: map.sites?.objects ?? [],
      reachable: (p, o) => insideSameHouse(this.map, p, o.at) || this.pathfinder.lineOfSight(p.x, p.z, o.at.x, o.at.z),
      broadcast: msg => this.messages.broadcastAll(msg),
      notice: text => this.messages.broadcastAll(this.chat.systemNotice(text)),
      rest: (p, facing) => {
        p.restAt = facing ? { x: facing.x, z: facing.z } : undefined;
        this.messages.broadcastNear(p.id, { t: 'restPose', id: p.id, at: p.restAt ?? null });
      },
      transfer: (p, change, now, done) => {
        if (change.kind === 'chest') for (const stack of change.stacks)
          this.growth.produced(p, 'chest', stack.item, stack.count);
        this.transferLoot(p, change, now, done);
      },
      gather: (p, at) => this.platforms.onGather(p, 1, at),
      drops: (stacks, id, at) => { stacks.forEach((stack, index) => this.restoreLoot({ ...stack, key: lootKey(id, stack.item, index),
        settledAt: at, publicAt: at + stack.exclusiveMs!, expiresAt: at + stack.lifetimeMs! })); },
      chestOpened: (p) => this.chestOpened(p),
    }, interactionRandom, affixRandom, undefined, this.bonusRandom);

  }

  get playerCount(): number {
    return this.players.size;
  }

  /** 活着的怪物数。 */
  get monsterCount(): number {
    let alive = 0;
    for (const m of this.monsters) if (!m.dead) alive++;
    return alive;
  }

  /** 累计的怪物寻路次数。 */
  get monsterPathfinds(): number {
    return this.ai.pathfinds;
  }

  /** 现在地上的物品堆数。 */
  get dropCount(): number {
    return this.drops.size + this.persistentDrops.size;
  }

  getPlayer(id: number): PlayerState | undefined {
    const p = this.players.get(id);
    return p
      ? {
          name: p.name, mana: p.mana, ...(p.classId === 'archer' && { focus: p.focus }),
          assets: { ...p.assets, bank: copyBag(p.assets.bank) },
          x: p.x,
          z: p.z,
          moving: p.moving,
          hp: p.hp,
          dead: p.dead,
          items: bagTotals(p.bag),
          slots: cloneSlots(p.bag.slots),
          equipment: { ...p.equipment },
          equipmentAffixes: { ...p.equipmentAffixes },
          equipmentBonus: { ...p.equipmentBonus },
          equipmentEnhance: { ...p.equipmentEnhance }, equipmentBlessing: { ...p.equipmentBlessing }, equipmentSockets: { ...p.equipmentSockets },
          equipmentGems: cloneGemMap(p.equipmentGems), equipmentAwaken: { ...p.equipmentAwaken },
          weaponGem: p.equipmentGems.mainHand?.[0], pickaxe: p.pickaxe,
          runes: { ...p.runes },
          weapon: p.equipment.mainHand ?? null,
          xp: p.xp,
          quests: readQuestState(p.quests, p.level),
          skillRanks: { ...p.skillRanks }, skillRevision: p.skillRevision,
        }
      : undefined;
  }

  getMonster(id: number): MonsterState | undefined {
    const m = this.monstersById.get(id);
    return m ? {
      x: m.x, z: m.z, moving: m.moving, hp: m.hp, maxHp: m.maxHp, dead: m.dead, ai: m.ai,
      homeX: m.homeX, homeZ: m.homeZ, respawnAt: m.respawnAt, habitatId: m.habitat?.id ?? null,
      monsterKind: m.monsterKind, level: m.level, inWorld: m.inWorld,
    } : undefined;
  }

  /**
   * (x, z) 是否在出生点周围的安全区里。
   * 按格子算，供怪物寻路、PvE 和单挑使用；阵营 PvP 另按双方身份判断庇护。
   */
  inSafeZone(x: number, z: number): boolean {
    return Boolean(villageAt(this.villages, x, z));
  }

  /** 造型只在己方新手村、活着且站定时修改；位置和移动仍完全由普通 moveTo 驱动。 */
  changeAppearance(id: number, appearance: Appearance, now: number): boolean {
    const p = this.players.get(id);
    const home = p && villageAt(this.villages, p.x, p.z);
    if (!p || p.dead || p.moving || p.path || p.pendingTarget || home?.faction !== p.faction ||
      !appearanceAvailable(appearance)) {
      p?.conn.send({ t: 'appearanceError', reason: 'unavailable' });
      return false;
    }
    // 旧标签页没有肤色控件，修改发型时不能把新客户端保存的肤色抹掉。
    if (appearance.skinTone === undefined && p.appearance?.skinTone !== undefined) {
      appearance = { ...appearance, skinTone: p.appearance.skinTone };
    }
    if (sameAppearance(p.appearance, appearance)) {
      p.conn.send({ t: 'appearance', id: p.id, appearance: { ...appearance } });
      return true;
    }
    if (now < p.nextAppearanceAt) {
      p.conn.send({ t: 'appearanceError', reason: 'cooldown', retryMs: Math.ceil(p.nextAppearanceAt - now) });
      return false;
    }
    p.appearance = { ...appearance };
    p.nextAppearanceAt = now + APPEARANCE_CHANGE_COOLDOWN_MS;
    this.messages.broadcastNear(p.id, { t: 'appearance', id: p.id, appearance: { ...appearance } });
    this.persistence?.appearance?.(p.characterId, appearance);
    return true;
  }

  /**
   * 玩家进入世界。spawn、hp、items、weapon 是存档里的位置、血量、背包和手里的武器；
   * 不传时在出生点附近随机一个位置、满血、空背包、空手。
   */
  join(
    name: string,
    conn: Connection,
    now: number,
    spawn?: Point,
    hp?: number,
    items?: Inventory,
    weapon?: ItemId | null,
    profile?: PlayerProfile,
  ): number {
    const id = this.nextId++;
    const pos = spawn ? this.restoreWalkableSpawn(spawn) ?? this.randomSpawn(profile?.faction)
      : this.randomSpawn(profile?.faction);
    const xp = profile?.xp ?? 0;
    const level = levelForXp(xp);
    const classId = profile?.classId ?? 'adventurer';
    const talentStrict = profile?.talents !== undefined;
    const talents: TalentState = talentStrict
      ? { spec: profile.talents!.spec, investment: { ...profile.talents!.investment }, revision: profile.talents!.revision }
      : { ...EMPTY_TALENT_STATE, investment: {} };
    const skillRanks = readSkillRanks(profile?.skillRanks, classId, level);
    const skillRevision = Number.isSafeInteger(profile?.skillRevision) && profile!.skillRevision! >= 0 && profile!.skillRevision! <= 2047
      ? profile!.skillRevision! : 0;
    const armorBonus = talentEffects(classId, talents).armorPct;
    const attributes = profile?.attributes
      ? { ...profile.attributes }
      : { ...sumAttributes(autoAttributesForLevel(classId, level), talentEffects(classId, talents).attributes), revision: talents.revision };
    const equipment = readEquipment(profile?.equipment, weapon);
    const equipmentAffixes = readAffixMap(profile?.equipmentAffixes, equipment);
    const equipmentBonus = readBonusMap(profile?.equipmentBonus, equipment);
    const equipmentEnhance = readEnhanceMap(profile?.equipmentEnhance, equipment);
    const equipmentBlessing = readBlessingMap(profile?.equipmentBlessing, equipment);
    const equipmentSockets = readSocketMap(profile?.equipmentSockets, equipment);
    const equipmentGems = readGemMap(profile?.equipmentGems, equipment);
    const equipmentAwaken = readAwakenMap(profile?.equipmentAwaken, equipment);
    if (equipment.mainHand && !equipmentGems.mainHand?.length) {
      const legacy = weaponGem(equipment.mainHand, profile?.weaponGem);
      if (legacy) equipmentGems.mainHand = [legacy];
    }
    const legacyMainGem = equipmentGems.mainHand?.[0];
    const legacySocket: { gem?: GemId; gems?: readonly GemId[] } = legacyMainGem
      ? { gem: legacyMainGem, ...(equipmentGems.mainHand!.length > 1 ? { gems: [...equipmentGems.mainHand!] } : {}) }
      : {};
    const pickaxe = profile?.pickaxe ?? 'bronze';
    const equipmentPoints = equipmentAttributes(classId, attributes, equipment, equipmentGems, equipmentBonus);
    const activePoints = sumAttributes(attributes, equipmentPoints);
    const bonusLife = bonusSummary(equipmentBonus, equipment, classId, equipmentAwaken).lifePct;
    const quests = readQuestState(profile?.quests, level);
    const springBuff = springBuffActive(quests.spring, this.wallClock()) ? SPRING_BUFF.maxHp : 0;
    const maxHp = Math.round(playerMaxHp(level, classId, activePoints) * (1 + bonusLife)) + springBuff;
    const characterId = profile?.characterId ?? id;
    const previous = this.skillHistory.get(characterId);
    const cooldowns = previous && previous.expiresAt > now ? previous : undefined;
    if (previous) this.skillHistory.delete(characterId);
    const repairedBoard = refreshContractBoard(quests, characterId);
    refreshWeeklyBoard(quests.weekly, characterId, level);
    const player: Player = {
      kind: 'player',
      id,
      name: sanitizeName(name, `玩家${id}`),
      conn,
      characterId,
      accountId: profile?.accountId ?? 0,
      buildingUnlocks: readBuildingUnlocks(profile?.buildingUnlocks),
      faction: profile?.faction,
      appearance: profile?.appearance,
      nextAppearanceAt: now,
      disconnectedUntil: null,
      // 先固定高频可选字段的布局，避免首次移动、战斗、拾取的顺序让玩家对象产生不同形状。
      sampledViewSize: 0, viewReset: undefined, pendingEntries: undefined, pendingSnapshot: undefined,
      keyboardAt: undefined, keyboardSettledThrough: now, keyboardRemainingMs: undefined, jumpLandedAt: undefined,
      jumpMoveTarget: undefined, targetSeq: undefined, motion: undefined, combatStanceUntil: undefined,
      brokenArmorUntil: undefined, frostUntil: undefined, armorBreakUntil: undefined, repelUntil: undefined,
      lootPendingSince: undefined, warehouseChange: undefined, discarded: undefined, military: undefined,
      rationsUntil: undefined, nextRationAt: undefined, fireResistUntil: undefined, restAt: undefined,
      partyId: undefined, mageCast: undefined, spellLifestealBudget: undefined, work: undefined,
      villageRest: undefined, relicId: undefined, relicUntil: undefined, stunnedUntil: undefined,
      mount: quests.meta.mount && mountOwned(quests.meta, quests.meta.mount) ? quests.meta.mount : undefined,
      dodgeUntil: undefined, trialId: undefined, runeOffer: undefined, scavengerPicks: undefined, awaitingWarehouse: undefined,
      lastPvpAt: -Infinity,
      pvpHeat: 0, pvpHeatAt: 0, pvpRespawn: undefined,
      lastAttacker: 0, attackedAt: -Infinity, lastInputAt: now, enteredWorldAt: now,
      visiblePlayers: new Set(), observers: new Set(), viewRevision: 0, sentViewRevision: -1, monstersChanged: false,
      lastFrame: 0, nextKeyframe: 0,
      moveSeq: 0, requestedAt: now, publishedEquipment: { ...equipment }, publishedAffixes: { ...equipmentAffixes },
      publishedBonus: { ...equipmentBonus }, publishedEnhance: { ...equipmentEnhance }, socket: legacySocket,
      equipmentGems, publishedGems: cloneGemMap(equipmentGems),
      equipmentAwaken, publishedAwaken: { ...equipmentAwaken },
      pickaxe, publishedPickaxe: pickaxe,
      mines: new Map(profile?.mines?.map(node => [node.id, { ...node }])),

      xp,
      level,
      publishedLevel: level,
      quests,
      classId, attributes, equipmentPoints, activePoints,
      talents, talentStrict, skillRanks, skillRevision,
      learnedSkills: new Set(learnedSkills(classId, level)),
      rage: RAGE_MAX, holy: HOLY_MAX, arcaneCharge: 0, magicElement: undefined, ultimateCharge: 0,
      reviveCast: undefined, reviveInvulnerableUntil: undefined, bloodlustUntil: 0, arcaneEmpowerUntil: 0, windwalkUntil: 0, pendingPvpDeath: undefined,
      profession: {
        pursuitReady: cooldowns?.pursuitReady,
        survivalReady: cooldowns?.survivalReady,
      }, focus: readFocus(profile?.focus),
      mana: profile?.mana === undefined ? maxMana(classId, level, activePoints) : readMana(profile.mana, classId, level, activePoints),
      nextManaRegenAt: now + 1000, spellReadyAt: 0, shieldUntil: 0, shieldAmount: 0,
      skillCooldowns: { ...cooldowns?.active },
      chargedStrikeUntil: 0,
      guardUntil: 0,
      battleFuryUntil: 0,
      battleShoutUntil: 0,
      blockUntil: 0,
      counterReadyUntil: 0,
      counterEmpoweredUntil: 0,
      questUpdatePending: false,
      questCheckpointPending: false,
      lootWrites: 0,
      dragonClaims: new Set(),
      nextDiscardAt: now,
      diedInPvp: false,
      x: pos.x,
      z: pos.z,
      path: null,
      pathIndex: 0,
      maxHp,
      hp: hp === undefined ? maxHp : Math.min(maxHp, Math.max(1, Math.round(hp))),
      moving: false,
      dead: false,
      targetId: 0,
      nextAttackAt: 0,
      manualAttack: false,
      manualAttackUntil: 0,
      attackDirection: { x: 0, z: 1 },
      firearm: { rounds: 0, reloadUntil: null, charge: 0, chargeUntil: null },
      firearmBlockedUntil: 0,
      staffStillSince: now,
      respawnAt: 0,
      pendingTarget: null,
      pathJobSeq: null,
      queued: false,
      lastPathAt: -Infinity,
      // 重新登录不能跳过绷带、休息等操作的脱战等待。
      lastCombatAt: now,
      assets: profile?.assets ? { ...profile.assets, bank: copyBag(profile.assets.bank) } : newVillageAssets(),
      publishedHonor: honorTitle(profile?.assets?.earned ?? 0),
      publishedMerit: { balance: profile?.assets?.merit ?? 0, earned: profile?.assets?.earned ?? 0 },
      bag: readBag(items, profile?.slots),
      runes: readRunePouch(profile?.runes),
      equipment,
      equipmentAffixes,
      equipmentBonus,
      equipmentEnhance,
      equipmentBlessing,
      equipmentSockets,
      setRuntime: {
        breakerSpreadReadyAt: 0, oathShield: 0, oathShieldUntil: 0, nextOathShieldAt: now,
        lastStandUntil: 0, lastStandReadyAt: 0, dragonBloodUntil: 0, dragonBloodReadyAt: 0,
        moonReviveReadyAt: 0, sundrakeUntil: 0, sundrakeReadyAt: 0,
      },
      stats: combatStats(equipment, equipmentAffixes, equipmentEnhance, classId, level, armorBonus, equipmentBonus, equipmentGems, equipmentAwaken),
      pvpStats: combatStats(equipment, equipmentAffixes, equipmentEnhance, classId, level, armorBonus, equipmentBonus, equipmentGems, equipmentAwaken, true),
      // 药水也一样，刚上线先走一轮冷却，不能靠重新登录连着喝。
      nextPotionAt: now + POTION_COOLDOWN_MS,
      springBuffActive: springBuff > 0,
      springCharges: 0,
      springNextChargeAt: 0,
      springWick: false,
      springParadeAt: 0,
      springSelfKey: '',
    };
    this.players.set(id, player);
    this.characters.set(characterId, player);
    this.chat.add(player);
    this.entities.set(id, player);
    if (profile?.respawning) this.military.respawn(player, now);
    this.refreshSpringClock(player, this.wallClock());
    this.sendWelcome(player, now);
    this.sendSpringBoard(player);
    this.sendSkillLevels(player);
    this.sendResources(player);
    if (springBuff > 0 || this.spring) this.pushSpringSelf(player, this.wallClock(), true);
    this.platforms.playerJoined(player);
    this.view.addToView(player);
    this.parties.online(player, now);
    this.grantPendingDragonRewards(player, now);
    this.sendSetState(player, now);
    if (repairedBoard) this.checkpoint(player);
    if (spawn && (spawn.x !== pos.x || spawn.z !== pos.z))
      this.persistence?.save(characterId, this.getSaveState(id)!);
    return id;
  }

  disconnect(id: number, now = this.clock): void {
    const p = this.players.get(id);
    if (!p) return;
    p.disconnectedUntil = p.dead ? p.respawnAt : p.lastPvpAt + PVP_DISCONNECT_MS;
    if (this.relics.hasOrAcquiring(p)) p.disconnectedUntil = Math.max(p.disconnectedUntil, now + PVP_DISCONNECT_MS);
    this.duels.interrupt(id, 'disconnected', now);
    this.cancelReload(p);
    p.firearm.charge = 0;
    p.firearm.chargeUntil = null;
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.frontline.dropCarrier(p, now);
    this.arena.onDisconnect(p);
    this.parties.offline(p, now);
    p.pendingSnapshot = undefined;
    p.conn = DISCONNECTED;
    this.cancelTechnique(p, now);
    this.stopPlayer(p);
    this.forgetThreat(p.id);
  }

  canLeave(id: number, now: number): boolean {
    const p = this.players.get(id);
    if (p && p.disconnectedUntil !== null && now >= p.disconnectedUntil && this.relics.hasOrAcquiring(p)) {
      this.relics.lose(p);
      return false;
    }
    return !p || (p.disconnectedUntil !== null && now >= p.disconnectedUntil && p.lootWrites === 0 && !p.motion);
  }

  reconnect(id: number, conn: Connection, now: number): void {
    const p = this.players.get(id);
    if (!p) return;
    this.duels.interrupt(id, 'disconnected', now);
    // 顶号会直接替换连接，可能没有经过 disconnect。
    this.interactions.endVillageRest(p);
    this.cancelTechnique(p, now);
    this.cancelReload(p);
    p.firearm.charge = 0;
    p.firearm.chargeUntil = null;
    // 连接能在两次 tick 之间恢复，超时后的重连也必须兑现已经到期的落地规则。
    if (p.disconnectedUntil !== null && now >= p.disconnectedUntil) this.relics.lose(p);
    else this.relics.cancel(p);
    p.conn = conn;
    p.nextManaRegenAt = now + 1000;
    p.disconnectedUntil = null;
    this.parties.online(p, now);
    p.viewReset ??= 'reconnect';
    p.viewRevision++;
    p.pendingSnapshot = undefined;
    p.lastFrame = 0;
    this.stopPlayer(p);
    p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, now);
    // 新客户端的目标序号从 0 开始，旧连接的受击提示不能延续到新会话。
    p.targetSeq = undefined;
    this.sendWelcome(p, now);
    this.sendSpringBoard(p);
    this.platforms.playerJoined(p);
    this.sendSetState(p, now);
    p.springSelfKey = '';
    if (p.springBuffActive || this.spring) this.pushSpringSelf(p, this.wallClock(), true);
    const cell = this.aoi.cellOf(id);
    if (cell !== undefined) {
      const entities: EntityInfo[] = [];
      for (const near of this.aoi.neighbors(cell)) {
        for (const otherId of this.aoi.idsIn(near)) {
          const entity = this.entities.get(otherId);
          if (entity && this.view.canSee(p, entity) && (entity.kind !== 'player' || entity === p || p.visiblePlayers.has(otherId))) entities.push(info(entity, p));
        }
      }
      conn.send({ t: 'enter', entities });
    }
    this.grantPendingDragonRewards(p, now);
  }

  private stopPlayer(p: Player, reason: 'reset' | 'motion' | 'input' = 'reset'): void {
    this.cancelCast(p.id, this.clock);
    p.moveSeq++;
    p.jumpMoveTarget = undefined;
    p.jumpLandedAt = undefined;
    p.keyboardAt = undefined;
    p.keyboardRemainingMs = undefined;
    if (reason !== 'input') {
      this.keyboardSteps.delete(p);
      p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, this.clock);
    }
    p.pendingTarget = null;
    p.pathJobSeq = null;
    p.path = null;
    p.moving = false;
    p.staffStillSince = this.clock;
    if (reason === 'reset') this.setPlayerTarget(p, 0);
  }

  private setPlayerTarget(p: Player, targetId: number): void {
    if (targetId === 0) { p.manualAttack = false; p.manualAttackUntil = 0; }
    if (p.targetId === targetId) return;
    this.cancelCast(p.id, this.clock);
    p.manualAttackUntil = 0;
    p.targetId = targetId;
    this.messages.broadcastNear(p.id, { t: 'combatTarget', id: p.id, targetId });
  }

  requestKeyframe(id: number): void {
    const p = this.players.get(id);
    if (p) { p.lastFrame = 0; p.viewRevision++; p.viewReset ??= 'keyframe'; }
  }

  getVitals(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    let hp = this.duels.savedHp(p), mana = p.mana;
    // 周期存档可能排在换装事务之后。两者都按即将落库的装备截断，不能反过来影响当前战斗。
    if (p.lootWrites && (!sameGemMap(p.equipmentGems, p.publishedGems) || EQUIP_SLOTS.some(slot =>
      p.equipment[slot] !== p.publishedEquipment[slot] ||
      !sameBonusList(p.equipmentBonus[slot], p.publishedBonus[slot]) ||
      (p.equipmentAwaken[slot] ?? 0) !== (p.publishedAwaken[slot] ?? 0)))) {
      const points = sumAttributes(p.attributes, equipmentAttributes(p.classId, p.attributes, p.equipment, p.equipmentGems, p.equipmentBonus));
      const life = 1 + bonusSummary(p.equipmentBonus, p.equipment, p.classId, p.equipmentAwaken).lifePct;
      hp = Math.min(hp, Math.round(playerMaxHp(p.level, p.classId, points) * life));
      mana = Math.min(mana, maxMana(p.classId, p.level, points));
    }
    const arenaOrigin = this.arena.originOf(p.id);
    return { x: arenaOrigin?.x ?? p.x, z: arenaOrigin?.z ?? p.z, hp, mana,
      ...(p.classId === 'archer' && { focus: p.focus }) };
  }

  /** 存档与实时战斗状态分开，临时切磋伤势不能随物品事务或离线保存落库。 */
  getSaveState(id: number): PlayerState | undefined {
    const state = this.getPlayer(id);
    return state && Object.assign(state, this.getVitals(id));
  }

  duel(id: number, request: DuelRequest, now = this.clock): void {
    const p = this.players.get(id);
    if (!p) return;
    if (this.inSpringTruce(p.x, p.z)) {
      p.conn.send({ t: 'pvpNotice', text: SPRING_TRUCE_TEXT });
      return;
    }
    this.duels.request(p, request, now);
  }

  arenaAction(id: number, op: 'queue' | 'leave', now = this.clock): void {
    const p = this.players.get(id);
    if (p) this.arena.request(p, op, now);
  }

  pvpShop(id: number, offerId: string): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead) {
      p.conn.send({ t: 'pvpNotice', text: '当前无法兑换。' });
      return false;
    }
    const result = this.platforms.buyPvpOffer(p.characterId, p.name, offerId, this.wallClock());
    p.conn.send({ t: 'pvpNotice', text: result.text });
    this.pvpDirty = true;
    return result.ok;
  }

  private arenaBusy(p: Player, now: number): string | null {
    if (p.dead || p.disconnectedUntil !== null) return '当前无法进入决斗场。';
    if (this.duels.isBusy(p.id)) return '你已在单挑或等待邀请。';
    if (p.lastCombatAt !== p.enteredWorldAt && now - p.lastCombatAt < REGEN_DELAY_MS) return '战斗中不能进入决斗场。';
    if (this.relics.hasOrAcquiring(p)) return '携带物资时不能进入决斗场。';
    if (this.frontline.carrying(p.id)) return '携带裂隙核心时不能进入决斗场。';
    if (p.returnCast) return '回城卷引导中不能进入决斗场。';
    return null;
  }

  private teleportToArena(p: Player, point: Point, now: number): void {
    if (this.players.get(p.id) !== p) return;
    this.stopPlayer(p);
    this.cancelCast(p.id, now);
    this.cancelReturnCast(p);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.forgetThreat(p.id);
    this.removeFromView(p, true);
    p.x = point.x;
    p.z = point.z;
    p.path = null;
    p.moving = false;
    this.view.addToView(p);
  }

  /** 队伍邀请、招募板与掉落分配模式入口。 */
  party(id: number, request: Extract<ClientMsg, { t: 'partySync' | 'partyCreate' | 'partyInvite' | 'partyReply' | 'partyLeave' | 'partyKick' | 'partyTransfer' | 'partyRecruitCreate' | 'partyRecruitCancel' | 'partyRecruitApply' | 'partyRecruitJoin' | 'partyRecruitDecide' | 'lootMode' }>, now = this.clock): void {
    const p = this.players.get(id);
    if (p) this.parties.request(p, request, now);
  }

  /** 旧档和原实体重连共用校验。只处理套装，保留散件原有位置和旧档等级豁免。 */
  private checkWornSets(p: Player, now: number): boolean {
    const rank = p.faction ? this.military.ledger.status(p.characterId, this.wallClock()).rank : undefined;
    const returnedGear: BagStack[] = [];
    let removed = 0;
    for (const slot of EQUIP_SLOTS) {
      const item = p.equipment[slot];
      if (!item || !ITEMS[item].set || canEquip(p.classId, p.publishedLevel, item, rank)) continue;
      removed++;
      if (!unequipToBag(p.bag, p.equipment, p.equipmentAffixes, slot, item, p.equipmentEnhance, p.socket, p.equipmentBonus, p.equipmentBlessing, p.equipmentSockets, p.equipmentGems, p.equipmentAwaken)) {
        returnedGear.push({ item, count: 1, affixes: p.equipmentAffixes[slot], bonus: p.equipmentBonus[slot],
          enhance: p.equipmentEnhance[slot], blessing: p.equipmentBlessing[slot], openedSockets: p.equipmentSockets[slot],
          ...packGemFields(p.equipmentGems[slot] ?? []), awaken: p.equipmentAwaken[slot] });
        delete p.equipment[slot];
        delete p.equipmentAffixes[slot];
        delete p.equipmentBonus[slot];
        delete p.equipmentEnhance[slot];
        delete p.equipmentBlessing[slot];
        delete p.equipmentSockets[slot];
        delete p.equipmentGems[slot];
        delete p.equipmentAwaken[slot];
      }
      // 进入视野前排除无效部位，不发布其他尚未确认的变动。
      const published = { ...p.publishedEquipment };
      delete published[slot];
      p.publishedEquipment = published;
      delete p.publishedEnhance[slot];
      delete p.publishedAffixes[slot];
      delete p.publishedBonus[slot];
      delete p.publishedGems[slot];
      delete p.publishedAwaken[slot];
      p.publishedGems = cloneGemMap(p.publishedGems);
    }
    if (!removed) return false;
    this.syncSocketMirror(p);
    p.stats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.publishedLevel, talentEffects(p.classId, p.talents).armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken);
    p.pvpStats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.publishedLevel, talentEffects(p.classId, p.talents).armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken, true);
    this.refreshAttributes(p);
    this.syncSetRuntime(p, now);
    if (this.aoi.cellOf(p.id) !== undefined)
      this.messages.broadcastNear(p.id, { t: 'equipment', id: p.id, equipment: p.publishedEquipment, equipmentEnhance: p.publishedEnhance });
    // 退回和卸下写入同一幂等事务。待领区在下次有空间登录时自动补发。
    this.transferLoot(p, { kind: 'inventory', returnedGear }, now, () => {
      p.conn.send({ t: 'villageHint', text: '已卸下 ' + removed + ' 件不满足穿戴条件的套装。' +
        (returnedGear.length ? returnedGear.length + ' 件暂存待领区，腾出行囊后重新登录领取。' : '已退回行囊。') });
    });
    return true;
  }

  private sendWelcome(p: Player, now: number): void {
    p.conn.send({ t: 'welcome', selfId: p.id, seed: this.map.seed, mapVersion: MAP_LAYOUT_VERSION,
      protocolVersion: GAME_PROTOCOL_VERSION, serverTime: now, dayPhaseMs: valleyPhase(this.wallClock()),
      monsterSpawns: this.spawnHints, characterId: p.characterId,
      ...(p.buildingUnlocks.length > 1 ? { buildingUnlocks: p.buildingUnlocks } : {}),
      ...(p.conn.chatVersion ? { chatVersion: p.conn.chatVersion } : {}) });
    if (!this.checkWornSets(p, now)) this.sendInventory(p);
    this.sendFirearmState(p);
    this.sendMana(p);
    this.sendProgression(p);
    this.sendAttributes(p);
    this.sendTalents(p);
    this.sendQuests(p);
    this.sendSkillState(p, now);
    this.interactions.welcome(p);
    this.relics.welcome(p);
    this.sendPvpState(p, now);
    p.conn.send({ t: 'merit', ...p.publishedMerit });
    this.military.publish(p);
    if (this.boss) p.conn.send({ t: 'bossStatus', status: this.dragon.status });
  }

  leave(id: number): void {
    const player = this.players.get(id);
    if (!player) return;
    this.keyboardSteps.delete(player);
    this.duels.interrupt(id, 'disconnected', this.clock);
    this.parties.offline(player, this.clock);
    this.platforms.leave(player.characterId);
    this.dragon.leave(player.characterId, onDragonChapter(player), player);
    this.characters.delete(player.characterId);
    this.cancelReturnCast(player);
    this.interactions.cancel(player);
    this.relics.lose(player);
    this.frontline.dropCarrier(player, this.clock);
    this.arena.onLeave(player);
    this.removeFromView(player, false);
    this.forgetThreat(player.id);
    const { pursuitReady, survivalReady } = player.profession;
    const expiresAt = Math.max(pursuitReady ?? 0, survivalReady ?? 0, ...Object.values(player.skillCooldowns));
    if (expiresAt > this.clock) this.skillHistory.set(player.characterId, {
      expiresAt, active: { ...player.skillCooldowns }, survivalReady, pursuitReady,
    });
    this.mapMonsterViewers.delete(id);
    if (!this.mapMonsterViewers.size) this.nextMapMonstersAt = 0;
    this.players.delete(id);
    this.chat.remove(player);
    this.entities.delete(id);
  }

  /** 启动时恢复主世界建筑与清除记录，并把动态覆盖同步给寻路线程。 */
  restoreBuildings(data: { buildings: readonly PlacedBuilding[]; cleared: readonly { x: number; z: number }[] }): void {
    this.buildings.restoreCleared(data.cleared);
    for (const building of data.buildings) {
      if (!this.buildings.building(building.id)) this.buildings.addBuilding(building);
    }
    this.compute?.updateBuildingOverlay?.(this.buildings.overlaySnapshot());
    this.buildings.takeOverlayChanges();
  }

  private syncBuildingOverlay(): void {
    this.compute?.updateBuildingOverlay?.(this.buildings.takeOverlayChanges());
  }

  private buildingWire(building: PlacedBuilding): BuildingWire {
    return {
      id: building.id,
      ownerCharacterId: building.ownerCharacterId,
      originX: building.originX,
      originZ: building.originZ,
      revision: building.revision,
      blueprint: Buffer.from(encodeBuildingBlueprint(building.blueprint)).toString('base64'),
      ...(building.blueprint.interior ? { interior: building.blueprint.interior } : {}),
    };
  }

  private buildingReject(p: Player, requestId: number, reason: BuildingErrorReason, text?: string): false {
    p.conn.send({ t: 'buildingResult', requestId, ok: false, reason, ...(text ? { text } : {}) });
    return false;
  }

  private nearBuilding(p: Player, x: number, z: number, w: number, d: number, range = BUILDING_ACTION_RANGE): boolean {
    const nx = Math.min(x + w, Math.max(x, p.x));
    const nz = Math.min(z + d, Math.max(z, p.z));
    return Math.hypot(nx - p.x, nz - p.z) <= range;
  }

  private buildingBusy(p: Player, now: number): BuildingErrorReason | null {
    if (p.dead) return 'dead';
    if (p.disconnectedUntil !== null || p.lootWrites) return 'busy';
    if (p.moving || p.path || p.pendingTarget || p.pathJobSeq !== null || p.motion || p.queued) return 'busy';
    if (p.mageCast || p.profession.sequence || p.firearm.reloadUntil !== null || p.returnCast || p.work) return 'busy';
    if (this.duels.opponentId(p.id) || this.relics.hasOrAcquiring(p)) return 'busy';
    if ((p.lastCombatAt !== p.enteredWorldAt && now - p.lastCombatAt < REGEN_DELAY_MS) ||
      now - p.lastPvpAt < PVP_DISCONNECT_MS) return 'combat';
    return null;
  }

  buildingSync(id: number, request: BuildingSyncRequest): void {
    const p = this.players.get(id);
    if (!p) return;
    const seen = new Set<string>();
    const buildings: BuildingWire[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (const building of this.buildings.buildingsInChunk(request.cx + dx, request.cz + dz)) {
        if (seen.has(building.id)) continue;
        seen.add(building.id);
        buildings.push(this.buildingWire(building));
      }
    }
    const cleared = [...this.buildings.clearedCells()].sort((a, b) => a - b);
    p.conn.send({ t: 'buildingChunk', cx: request.cx, cz: request.cz, version: this.buildings.version,
      buildings, cleared });
  }

  /** 新体块不能压住存活玩家或怪物，也不能堵住任何一扇门正前方的通道。 */
  private buildingPlaceBlocked(piece: BuildingPiece, blueprint: BuildingBlueprint, originX: number, originZ: number): boolean {
    const definition = BUILDING_PART_DEFS[piece.part];
    const [width, , depth] = buildingPartSize(piece.part, piece.rotation);
    if (definition.movement && piece.y < BUILDING_BODY_HEIGHT) {
      const occupied = new Set<number>();
      for (let z = originZ + piece.z; z < originZ + piece.z + depth; z++)
        for (let x = originX + piece.x; x < originX + piece.x + width; x++)
          if (x >= 0 && z >= 0 && x < this.map.size && z < this.map.size) occupied.add(z * this.map.size + x);
      if (occupied.size) {
        for (const p of this.players.values()) {
          if (p.dead) continue;
          const x = Math.floor(p.x), z = Math.floor(p.z);
          if (x >= 0 && z >= 0 && x < this.map.size && z < this.map.size && occupied.has(z * this.map.size + x)) return true;
        }
        for (const m of this.monsters) {
          if (m.dead) continue;
          const x = Math.floor(m.x), z = Math.floor(m.z);
          if (x >= 0 && z >= 0 && x < this.map.size && z < this.map.size && occupied.has(z * this.map.size + x)) return true;
        }
      }
    }
    const movement = new Set<number>();
    for (const cell of blueprintOccupancy(blueprint).movement) {
      const x = originX + cell.x, z = originZ + cell.z;
      if (x < 0 || z < 0 || x >= this.map.size || z >= this.map.size) continue;
      movement.add(z * this.map.size + x);
    }
    for (const nextPiece of blueprint.pieces) {
      if (nextPiece.part !== 'door') continue;
      for (const cell of doorApproachCells(nextPiece)) {
        const x = originX + cell.x, z = originZ + cell.z;
        if (x < 0 || z < 0 || x >= this.map.size || z >= this.map.size) return true;
        if (movement.has(z * this.map.size + x)) return true;
      }
    }
    return false;
  }

  buildingPlace(id: number, request: BuildingPlaceRequest, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const busy = this.buildingBusy(p, now);
    if (busy) return this.buildingReject(p, request.requestId, busy);
    const existing = request.buildingId ? this.buildings.building(request.buildingId) : undefined;
    if (request.buildingId && !existing) return this.buildingReject(p, request.requestId, 'missing');
    if (existing && existing.ownerCharacterId !== p.characterId) return this.buildingReject(p, request.requestId, 'notOwner');
    const partBlueprint = BUILDING_PART_DEFS[request.part].blueprint;
    if (!p.buildingUnlocks.includes(partBlueprint)) {
      return this.buildingReject(p, request.requestId, 'invalid', '图样尚未解锁');
    }
    let originX: number, originZ: number, localX: number, localZ: number;
    if (existing) {
      originX = existing.originX; originZ = existing.originZ;
      localX = request.x - originX; localZ = request.z - originZ;
      const size = 12;
      if (localX < 0 || localZ < 0 || localX >= size || localZ >= size) {
        return this.buildingReject(p, request.requestId, 'bounds', '这里超出营建范围');
      }
    } else {
      originX = request.x; originZ = request.z; localX = 0; localZ = 0;
    }
    const piece = {
      part: request.part, material: request.material, tone: request.tone,
      x: localX, y: request.y, z: localZ, rotation: request.rotation,
    };
    const [pieceWidth, , pieceDepth] = buildingPartSize(piece.part, piece.rotation);
    if (!this.nearBuilding(p, originX + localX, originZ + localZ, pieceWidth, pieceDepth)) {
      return this.buildingReject(p, request.requestId, 'range', '离营建位置太远');
    }
    const next: BuildingBlueprint = existing
      ? { ...existing.blueprint, pieces: [...existing.blueprint.pieces, piece] }
      : { version: BUILDING_SCHEMA_VERSION, pieces: [piece] };
    const structure = blueprintProblem(next, {
      unlocked: p.buildingUnlocks, requireDoor: false, allowEmpty: false,
    });
    if (structure) return this.buildingReject(p, request.requestId,
      structure.code === 'bounds' ? 'bounds' : 'invalid', structure.message);
    const candidate = { originX, originZ, blueprint: next };
    const others = this.buildings.list().filter(item => item.id !== existing?.id);
    const placement = buildingWorldProblem(this.map, others, candidate, {
      unlocked: p.buildingUnlocks, requireDoor: false, cleared: this.buildings.clearedCells(),
    });
    if (placement) {
      const reason: BuildingErrorReason = placement.code === 'mapBounds' || placement.code === 'bounds' ||
        placement.code === 'zoneBounds' ? 'bounds' : placement.code === 'bufferOverlap' ? 'conflict' : 'invalid';
      return this.buildingReject(p, request.requestId, reason, placement.message);
    }
    if (this.buildingPlaceBlocked(piece, next, originX, originZ)) {
      return this.buildingReject(p, request.requestId, 'conflict', '这里有人挡住或门正前方被阻挡');
    }
    const cost = pieceMaterialCost(piece);
    const bag = { ...p.bag, slots: cloneSlots(p.bag.slots) };
    for (const material of BUILDING_MATERIAL_IDS) {
      const quantity = cost[material];
      if (!quantity) continue;
      const item = BUILDING_MATERIAL_ITEMS[material];
      if ((bagTotals(bag)[item] ?? 0) < quantity) {
        return this.buildingReject(p, request.requestId, 'material', '营建材料不足');
      }
      if (!takeFromBag(bag, item, quantity)) {
        return this.buildingReject(p, request.requestId, 'material', '营建材料不足');
      }
    }
    const buildingId = existing?.id ?? randomUUID();
    const revision = existing ? existing.revision + 1 : 1;
    const record: PlacedBuilding = {
      id: buildingId, ownerCharacterId: p.characterId, originX, originZ, revision, blueprint: next,
    };
    p.bag = bag;
    if (existing) this.buildings.replaceBuilding(record);
    else this.buildings.addBuilding(record);
    this.syncBuildingOverlay();
    const change: BuildingChange = existing
      ? { op: 'update', id: buildingId, mapSeed: this.map.seed, expectedRevision: existing.revision, revision, originX, originZ, blueprint: next }
      : { op: 'create', id: buildingId, mapSeed: this.map.seed, originX, originZ, revision, blueprint: next };
    this.transferLoot(p, { kind: 'building', change }, now, () => {
      this.messages.broadcastAll({ t: 'buildingUpdated', building: this.buildingWire(record) });
      p.conn.send({ t: 'buildingResult', requestId: request.requestId, ok: true, buildingId });
    });
    return true;
  }

  buildingRemove(id: number, request: BuildingRemoveRequest, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const busy = this.buildingBusy(p, now);
    if (busy) return this.buildingReject(p, request.requestId, busy);
    const existing = this.buildings.building(request.buildingId);
    if (!existing) return this.buildingReject(p, request.requestId, 'missing');
    if (existing.ownerCharacterId !== p.characterId) return this.buildingReject(p, request.requestId, 'notOwner');
    const localX = request.x - existing.originX, localZ = request.z - existing.originZ;
    const index = pieceIndexAtCell(existing.blueprint, localX, request.y, localZ);
    if (index < 0) return this.buildingReject(p, request.requestId, 'invalid', '这里没有可移除的体块');
    const piece = existing.blueprint.pieces[index]!;
    const [pieceWidth, , pieceDepth] = buildingPartSize(piece.part, piece.rotation);
    if (!this.nearBuilding(p, existing.originX + piece.x, existing.originZ + piece.z, pieceWidth, pieceDepth)) {
      return this.buildingReject(p, request.requestId, 'range', '离营建位置太远');
    }
    const refund = pieceRefund(piece);
    const bag = { ...p.bag, slots: cloneSlots(p.bag.slots) };
    for (const material of BUILDING_MATERIAL_IDS) {
      const quantity = refund[material];
      if (!quantity) continue;
      const item = BUILDING_MATERIAL_ITEMS[material];
      if (putInBag(bag, item, quantity) !== quantity) {
        return this.buildingReject(p, request.requestId, 'bagFull', '行囊空间不足');
      }
    }
    p.bag = bag;
    const revision = existing.revision + 1;
    const pieces = existing.blueprint.pieces.filter((_, index_) => index_ !== index);
    if (!pieces.length) {
      this.buildings.removeBuilding(existing.id);
      this.syncBuildingOverlay();
      const change: BuildingChange = {
        op: 'remove', id: existing.id, mapSeed: this.map.seed, expectedRevision: existing.revision,
      };
      this.transferLoot(p, { kind: 'building', change }, now, () => {
        this.messages.broadcastAll({ t: 'buildingRemoved', id: existing.id });
        p.conn.send({ t: 'buildingResult', requestId: request.requestId, ok: true, buildingId: existing.id });
      });
      return true;
    }
    const next: BuildingBlueprint = { ...existing.blueprint, pieces };
    const problem = blueprintProblem(next, { unlocked: p.buildingUnlocks, requireDoor: false, allowEmpty: false });
    if (problem) return this.buildingReject(p, request.requestId, 'invalid', problem.message);
    const record: PlacedBuilding = { ...existing, revision, blueprint: next };
    this.buildings.replaceBuilding(record);
    this.syncBuildingOverlay();
    const change: BuildingChange = {
      op: 'update', id: existing.id, mapSeed: this.map.seed, expectedRevision: existing.revision,
      revision, originX: existing.originX, originZ: existing.originZ, blueprint: next,
    };
    this.transferLoot(p, { kind: 'building', change }, now, () => {
      this.messages.broadcastAll({ t: 'buildingUpdated', building: this.buildingWire(record) });
      p.conn.send({ t: 'buildingResult', requestId: request.requestId, ok: true, buildingId: existing.id });
    });
    return true;
  }

  buildingInterior(id: number, request: BuildingInteriorRequest, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const busy = this.buildingBusy(p, now);
    if (busy) return this.buildingReject(p, request.requestId, busy);
    const existing = this.buildings.building(request.buildingId);
    if (!existing) return this.buildingReject(p, request.requestId, 'missing');
    if (existing.ownerCharacterId !== p.characterId) return this.buildingReject(p, request.requestId, 'notOwner');
    if (!existing.blueprint.pieces.some(piece => piece.part === 'door')) {
      return this.buildingReject(p, request.requestId, 'invalid', '先安装一扇门');
    }
    const rect = placementRect(existing);
    if (!rect || !this.nearBuilding(p, rect.x, rect.z, rect.w, rect.d)) {
      return this.buildingReject(p, request.requestId, 'range', '离营建位置太远');
    }
    const interior = existing.blueprint.interior
      ? { floors: existing.blueprint.interior.floors.map(floor => ({
        floor: floor.floor, furniture: floor.furniture.map(item => ({ ...item })),
      })) }
      : { floors: [] };
    if (request.action === 'place') {
      const item = request.item!;
      const rotation = request.rotation!;
      const tone = request.tone!;
      const total = interior.floors.reduce((sum, floor) => sum + floor.furniture.length, 0);
      if (total >= BUILDING_MAX_INTERIOR_FURNITURE) {
        return this.buildingReject(p, request.requestId, 'invalid', `家具总数不能超过 ${BUILDING_MAX_INTERIOR_FURNITURE}`);
      }
      let floor = interior.floors.find(entry => entry.floor === request.floor);
      if (!floor) {
        floor = { floor: request.floor, furniture: [] };
        interior.floors.push(floor);
        interior.floors.sort((a, b) => a.floor - b.floor);
      }
      const [width, depth] = buildingFurnitureSize(item, rotation);
      if (request.x + width > BUILDING_MAX_WIDTH || request.z + depth > BUILDING_MAX_DEPTH) {
        return this.buildingReject(p, request.requestId, 'bounds', '家具超出屋内网格');
      }
      for (const other of floor.furniture) {
        const [ow, od] = buildingFurnitureSize(other.item, other.rotation);
        if (request.x < other.x + ow && request.x + width > other.x &&
          request.z < other.z + od && request.z + depth > other.z) {
          return this.buildingReject(p, request.requestId, 'conflict', '这里已有家具');
        }
      }
      floor.furniture.push({ item, x: request.x, z: request.z, rotation, tone });
    } else {
      const floor = interior.floors.find(entry => entry.floor === request.floor);
      if (!floor) return this.buildingReject(p, request.requestId, 'missing', '这里没有可移除的家具');
      const index = floor.furniture.findIndex(other => {
        const [width, depth] = buildingFurnitureSize(other.item, other.rotation);
        return request.x >= other.x && request.x < other.x + width &&
          request.z >= other.z && request.z < other.z + depth;
      });
      if (index < 0) return this.buildingReject(p, request.requestId, 'missing', '这里没有可移除的家具');
      floor.furniture.splice(index, 1);
      if (!floor.furniture.length) interior.floors = interior.floors.filter(entry => entry !== floor);
    }
    const next: BuildingBlueprint = {
      ...existing.blueprint,
      ...(interior.floors.length ? { interior } : { interior: undefined }),
    };
    const problem = blueprintProblem(next, { unlocked: p.buildingUnlocks, requireDoor: false });
    if (problem) return this.buildingReject(p, request.requestId, 'invalid', problem.message);
    if (!interior.floors.length) delete next.interior;
    const revision = existing.revision + 1;
    const record: PlacedBuilding = { ...existing, revision, blueprint: next };
    this.buildings.replaceBuilding(record);
    this.syncBuildingOverlay();
    const change: BuildingChange = {
      op: 'update', id: existing.id, mapSeed: this.map.seed, expectedRevision: existing.revision,
      revision, originX: existing.originX, originZ: existing.originZ, blueprint: next,
    };
    this.transferLoot(p, { kind: 'building', change }, now, () => {
      this.messages.broadcastAll({ t: 'buildingUpdated', building: this.buildingWire(record) });
      p.conn.send({ t: 'buildingResult', requestId: request.requestId, ok: true, buildingId: existing.id });
    });
    return true;
  }

  buildingClear(id: number, request: BuildingClearRequest, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const busy = this.buildingBusy(p, now);
    if (busy) return this.buildingReject(p, request.requestId, busy);
    if (Math.hypot(p.x - (request.x + .5), p.z - (request.z + .5)) > 5) {
      return this.buildingReject(p, request.requestId, 'range', '离可清除目标太远');
    }
    const obstacle = this.map.obstacles.find(obstacle =>
      (obstacle.kind === 'tree' || obstacle.kind === 'rock') &&
      request.x >= obstacle.x && request.x < obstacle.x + obstacle.w &&
      request.z >= obstacle.z && request.z < obstacle.z + obstacle.d);
    if (!obstacle) return this.buildingReject(p, request.requestId, 'missing', '这里没有可清除的树木或石块');
    const zone = buildingZoneProblem(this.map, { x: request.x, z: request.z, w: 1, d: 1 });
    if (zone?.code === 'zoneProtected') {
      return this.buildingReject(p, request.requestId, 'rejected', '附近有关键设施，不能清理');
    }
    const cellIndex = request.z * this.map.size + request.x;
    if (this.buildings.clearedCells().has(cellIndex)) {
      return this.buildingReject(p, request.requestId, 'missing');
    }
    const yieldItem = obstacle.kind === 'tree' ? BUILDING_MATERIAL_ITEMS.wood : BUILDING_MATERIAL_ITEMS.stone;
    const bag = { ...p.bag, slots: cloneSlots(p.bag.slots) };
    if (putInBag(bag, yieldItem, 1) !== 1) {
      return this.buildingReject(p, request.requestId, 'bagFull', '行囊空间不足');
    }
    const changed = this.buildings.clearNature(obstacle);
    if (!changed?.length) return this.buildingReject(p, request.requestId, 'missing');
    p.bag = bag;
    this.syncBuildingOverlay();
    const change: BuildingChange = { op: 'clear', mapSeed: this.map.seed, cells: changed };
    this.transferLoot(p, { kind: 'building', change }, now, () => {
      this.messages.broadcastAll({ t: 'buildingCleared', cells: changed });
      p.conn.send({ t: 'buildingResult', requestId: request.requestId, ok: true });
    });
    return true;
  }

  /**
   * 玩家请求移动到 (x, z)。校验通过后排队等待寻路，返回是否接受。
   * 寻路放到 tick 里做，并且每个 tick 有次数上限，避免很多人同时点击时卡住整个世界。
   */
  moveTo(id: number, x: number, z: number, now = this.clock, directional = false): boolean {
    const p = this.players.get(id);
    if (!p || p.dead || p.disconnectedUntil !== null || (p.motion && p.motion.skill !== 'jump')) return false;
    const from = p.motion?.to ?? p;
    if (!isValidMoveTarget(this.map, from.x, from.z, x, z)) {
      this.stats.rejectedMoves++;
      return false;
    }
    if (directional) this.closeKeyboardSegment(p, now);
    else {
      this.keyboardSteps.delete(p);
      p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, now);
    }
    if (p.returnCast) this.cancelReturnCast(p, '移动打断了回城卷引导。');
    // 网关收包和世界步进可交错。保留未结算的轻点，不能把开始时刻一律推到当前模拟步。
    const keyboardAt = directional ? Math.max(now, p.keyboardSettledThrough) : undefined;
    if (p.motion) {
      p.jumpMoveTarget = { x, z, keyboardAt };
      return true;
    }
    p.keyboardAt = keyboardAt;
    this.cancelCast(p.id, now);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    p.staffStillSince = now;
    p.jumpLandedAt = undefined;
    p.pendingTarget = { x, z };
    p.moveSeq++;
    p.pathJobSeq = null;
    p.requestedAt = now;
    if (!p.queued) {
      p.queued = true;
      this.pathQueue.push(p);
    }
    return true;
  }

  /**
   * 玩家选择攻击目标，targetId 为 0 表示取消。目标必须是活着的怪物或可交战的敌方玩家。
   * 这里只记下目标；能不能打到（距离、视线和冷却）在 tick 里判定。
   */
  setTarget(id: number, targetId: number, seq?: number, stopMove = false, manual = false, now = this.clock): boolean {
    const p = this.players.get(id);
    if (!p || p.dead) return false;
    if (p.returnCast) this.cancelReturnCast(p, '操作打断了回城卷引导。');
    // 指令按发送顺序到达。点选时要求停步，即使已落地或寻路仍在后台也应撤销。
    if (stopMove) {
      this.closeKeyboardSegment(p, now, seq);
      if (p.motion) p.jumpMoveTarget = undefined;
      else this.stopPlayer(p, 'input');
    }
    p.targetSeq = seq;
    if (targetId === 0) {
      this.setPlayerTarget(p, 0);
      return true;
    }
    if (!this.attackTarget(p, targetId)) {
      this.rejectTarget(p, targetId);
      return false;
    }
    // WASD 停步会重发原目标。锁定本身只中断主动交互，不重置本村休息计时。
    this.interactions.cancelAction(p);
    this.relics.cancel(p);
    this.setPlayerTarget(p, targetId);
    if (p.manualAttack !== manual) p.manualAttackUntil = 0;
    p.manualAttack = manual;
    const target = this.players.get(targetId);
    if (target) this.view.pinPlayer(p, target);
    return true;
  }

  /** 鼠标按下只提交出手意图；是否空挥、伤害、冷却和弹药都由服务器判定。 */
  attackInput(id: number, pressed: boolean, now: number, direction?: Point): void {
    const p = this.players.get(id);
    if (!p) return;
    if (!pressed) { p.manualAttackUntil = 0; return; }
    if (p.dead || p.disconnectedUntil !== null) return;
    if (p.returnCast) this.cancelReturnCast(p, '出手打断了回城卷引导。');
    if (p.manualAttackUntil <= now) this.cancelCast(p.id, now);
    if (direction) p.attackDirection = direction;
    if (p.targetId && !p.manualAttack) {
      // 右键选中的目标仍自动攻击；左键只尝试提前出手一次，不改变持续攻击状态。
      this.interactions.cancelAction(p);
      this.relics.cancel(p);
      this.playerAttack(p, now);
      return;
    }
    const wasHeld = p.manualAttackUntil > now;
    p.manualAttackUntil = now + MANUAL_ATTACK_TIMEOUT_MS;
    if (wasHeld) return;
    this.interactions.cancelAction(p);
    this.relics.cancel(p);
    if (p.targetId) this.playerAttack(p, now);
    else this.playerMissAttack(p, now);
  }

  private rejectTarget(p: Player, id: number, reason?: 'evading'): void {
    this.setPlayerTarget(p, 0);
    if (p.targetSeq !== undefined) p.conn.send({ t: 'targetCleared', id, seq: p.targetSeq, ...(reason ? { reason } : {}) });
  }

  interact(id: number, objectId: string, now: number): boolean {
    const p = this.players.get(id);
    if (p?.motion) return false;
    if (p?.returnCast) this.cancelReturnCast(p, '交互打断了回城卷引导。');
    const started = !!p && this.interactions.start(p, objectId, now);
    if (p && started) { this.cancelCast(p.id, now); this.relics.cancel(p); this.cancelReload(p); }
    return started;
  }
  private acceptTeleport(p: Player, requestId: number): boolean {
    if (!Number.isSafeInteger(requestId) || requestId <= (this.teleportRequests.get(p.conn) ?? 0)) return false;
    this.teleportRequests.set(p.conn, requestId);
    return true;
  }

  /**
   * 传送阵是服务端权威操作：确认目的地与费用后扣金币和符石，再移动角色。
   * 先扣费再移动，断线或迟到请求都不会免费送达；失败只回原因，客户端须重新确认。
   */
  teleport(id: number, to: string, requestId: number, now: number): boolean {
    const p = this.players.get(id);
    if (!p || !this.acceptTeleport(p, requestId)) return false;
    const conn = p.conn;
    const reject = (reason: TeleportError) => { conn.send({ t: 'teleportError', reason, requestId }); return false; };
    if (p.dead || p.disconnectedUntil !== null) return reject('dead');
    if (p.lootWrites) return reject('busy');
    if (p.motion || p.mageCast || p.profession.sequence || p.returnCast || this.interactions.busy(id) ||
        this.relics.channeling(p) || this.keyboardSteps.has(p) || p.path || p.pathJobSeq !== null ||
        p.pendingTarget || p.firearm.reloadUntil !== null || this.duels.opponentId(id)) return reject('busy');
    if (p.teleportReadyAt !== undefined && now < p.teleportReadyAt) return reject('cooldown');
    if (now - p.lastCombatAt < REGEN_DELAY_MS) return reject('combat');
    const source = portals(this.map).find(o => Math.hypot(o.at.x - p.x, o.at.z - p.z) <= INTERACTION_RANGE);
    if (!source) return reject('distance');
    const dest = portalById(this.map, to);
    if (!dest) return reject('invalid');
    if (dest.id === source.id) return reject('same');
    const cost = teleportCost(this.map, source.at, dest.at, p.quests);
    if (p.bag.gold < cost.gold) return reject('gold');
    if ((bagTotals(p.bag)[TELEPORT_ITEM] ?? 0) < TELEPORT_SIGIL_COST) return reject('item');
    if (!takeFromBag(p.bag, 'gold', cost.gold) || !takeFromBag(p.bag, TELEPORT_ITEM, TELEPORT_SIGIL_COST))
      return reject('item');
    this.stopPlayer(p);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    this.forgetThreat(p.id);
    this.removeFromView(p, true);
    p.x = dest.at.x;
    p.z = dest.at.z;
    p.teleportReadyAt = now + TELEPORT_COOLDOWN_MS;
    this.view.addToView(p);
    this.commitInventory(p, () => {
      if (p.conn === conn) conn.send({ t: 'teleported', x: p.x, z: p.z, portal: dest.id, requestId });
    });
    return true;
  }
  cancelInteraction(id: number): void { const p = this.players.get(id); if (p) this.interactions.cancel(p); }
  private acceptWorkshop(p: Player, requestId: number): boolean {
    if (!Number.isSafeInteger(requestId) || requestId <= (this.workshopRequests.get(p.conn) ?? 0)) return false;
    this.workshopRequests.set(p.conn, requestId);
    return true;
  }

  campAction(id:number, msg:CampRequest, now:number):boolean {
    const p=this.players.get(id);
    if (!p || !this.acceptWorkshop(p,msg.requestId)) return false;
    return this.interactions.camp(p,msg.id,msg.action,now);
  }

  smith(id: number, msg: SmithRequest, now: number): void {
    const p = this.players.get(id);
    if (!p || !this.acceptWorkshop(p, msg.requestId)) return;
    const conn = p.conn;
    const reply = (ok: boolean, text: string) => {
      if (p.conn === conn) conn.send({ t: 'smithResult', requestId: msg.requestId, ok, text });
    };
    if (this.interactions.forgeProblem(p, msg.id, now) || this.keyboardSteps.has(p) ||
      this.duels.opponentId(id) || this.relics.channeling(p) || p.profession.sequence || p.returnCast)
      return reply(false, '请在本村铁匠旁脱战站定，等待上一笔操作完成。');
    if ('item' in msg && !isNativeClassItem(p.classId, msg.item)) return reply(false, '不能操作其他职业的武器。');
    const result = prepareSmith(p.bag, p.pickaxe, msg);
    if (typeof result === 'string') return reply(false, result);
    p.bag = result.bag;
    p.pickaxe = result.pickaxe;
    this.commitInventory(p, () => {
      if (p.publishedPickaxe !== result.pickaxe) {
        p.publishedPickaxe = result.pickaxe;
        p.conn.send({ t: 'mines', states: [], pickaxe: p.publishedPickaxe });
      }
      reply(true, result.text);
    });
  }

  private enhanceError(p: Player, reason: EnhanceProblem, requestId: number): false {
    p.conn.send({ t: 'enhanceError', reason, requestId });
    return false;
  }

  /** 铁匠强化：整笔在背包副本上结算，落库确认后才发结果；失败最多降 1 级，不破碎。 */
  enhance(id: number, objectId: string, index: number, item: ItemId, target: number, now: number,
    mode: 'gold' | 'ingot', requestId: number, gem?: GemId, protect = false): boolean {
    const p = this.players.get(id);
    if (!p || !this.acceptWorkshop(p, requestId)) return false;
    const conn = p.conn;
    const reject = (reason: EnhanceProblem) => this.enhanceError(p, reason, requestId);
    if (mode !== 'gold' && mode !== 'ingot') return reject('invalid');
    if (p.bag.slots[index]?.gem !== gem) return reject('item');
    if (this.keyboardSteps.has(p) || this.duels.opponentId(id) || this.relics.channeling(p) || p.returnCast) return reject('busy');
    if (p.dead || p.disconnectedUntil !== null) return reject('combat');
    if (p.lootWrites) return reject('busy');
    const problem = this.interactions.forgeProblem(p, objectId, now);
    if (problem) return reject(problem);
    if (!isNativeClassItem(p.classId, item)) return reject('item');
    const result = prepareEnhance(p.bag, index, item, target, this.enhanceRandom, mode, protect);
    if (typeof result === 'string') return reject(result);
    p.bag = result.bag;
    if (result.success && this.touchFestivalEvent(p, 'enhance')) p.questUpdatePending = true;
    this.growth.gold(p, 'enhance', -result.gold);
    this.cancelCast(p.id, now);
    this.relics.cancel(p);
    this.cancelReload(p);
    this.commitInventory(p, () => p.conn === conn && conn.send({
      t: 'enhanceResult', requestId, ...(result.ingots && { ingots: result.ingots }), index, item, from: result.from, to: result.to,
      success: result.success, downgraded: result.downgraded, gold: result.gold,
      ...(result.protected && { protected: true as const }),
      ...(result.blessingTo > 0 && { blessing: result.blessingTo }),
    }));
    return true;
  }

  /** 强化继承：同部位新装备 +0，转移旧等级一半（向下取整），旧装备强化清零。 */
  enhanceInherit(id: number, fromIndex: number, toIndex: number, fromItem: ItemId, toItem: ItemId): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    if (this.keyboardSteps.has(p) || this.duels.opponentId(id) || this.relics.channeling(p) || p.returnCast) return false;
    if (this.interactions.forgeNearbyProblem(p, this.clock)) return false;
    if (!isNativeClassItem(p.classId, fromItem) || !isNativeClassItem(p.classId, toItem)) return false;
    const result = prepareEnhanceInherit(p.bag, fromIndex, toIndex, fromItem, toItem);
    if (typeof result === 'string') return false;
    p.bag = result.bag;
    this.growth.gold(p, 'enhance', -result.cost);
    this.cancelCast(p.id, this.clock);
    this.relics.cancel(p);
    this.cancelReload(p);
    this.commitInventory(p);
    return true;
  }

  /** 使用淬灵砂后，剩余未绑定的整叠材料重新绑定。 */
  private bindQuenchSand(bag: { slots: (BagStack | null)[] }): void {
    for (const stack of bag.slots) if (stack?.item === 'quench_sand') delete stack.bound;
  }

  /** 商人处解绑整叠淬灵砂：消耗 1 张解绑凭证与 200 金币。 */
  unbindStack(id: number, index: number): boolean {
    const p = this.players.get(id);
    if (!p || !this.canTrade(p)) return false;
    const stack = p.bag.slots[index];
    if (!stack || stack.item !== 'quench_sand' || stack.bound === false) return false;
    const totals = bagTotals(p.bag);
    if ((totals.unbind_voucher ?? 0) < 1 || p.bag.gold < 200) return false;
    const next = copyBag(p.bag);
    if (!takeFromBag(next, 'unbind_voucher', 1)) return false;
    next.gold -= 200;
    next.slots[index]!.bound = false;
    p.bag = next;
    this.growth.gold(p, 'shop', -200);
    this.commitInventory(p);
    return true;
  }

  /** 随机特殊属性洗练：锁定指定条数，其余连同数量重随；结果立即下发，费用先扣。 */
  bonusReforge(id: number, index: number, item: ItemId, locked: readonly number[]): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    const stack = p.bag.slots[index];
    if (!stack || stack.item !== item || stack.count !== 1 || !ITEMS[item].slot) return false;
    const cost = bonusReforgeCost(item, locked.length);
    if (!cost || (bagTotals(p.bag).quench_sand ?? 0) < cost.sand || p.bag.gold < cost.gold) return false;
    const next = copyBag(p.bag);
    if (!takeFromBag(next, 'quench_sand', cost.sand)) return false;
    this.bindQuenchSand(next);
    next.gold -= cost.gold;
    const target = next.slots[index]!;
    const bonus = rollReforgeBonus(item, target.bonus ?? [], locked, this.bonusRandom ?? Math.random);
    if (!bonus) return false;
    if (bonus.length) target.bonus = bonus;
    else delete target.bonus;
    p.bag = next;
    this.commitInventory(p);
    return true;
  }

  /** 付费洗练预览：先扣费用并冻结候选，玩家选择替换或保留后才改写装备。 */
  bonusReforgePreview(id: number, index: number, item: ItemId, locked: readonly number[]): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const reply = (candidates: readonly import('@mmo/shared').BonusAffix[] | null, text?: string) => {
      p.conn.send({ t: 'bonusPreview', index, item, candidates, ...(text ? { text } : {}) });
    };
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) { reply(null, '当前无法洗练，请稍后再试。'); return false; }
    // 关闭面板或改选其他装备后，旧的冻结候选不能再让下一次预览永久失败。
    p.bonusPreview = undefined;
    const stack = p.bag.slots[index];
    if (!stack || stack.item !== item || stack.count !== 1 || !ITEMS[item].slot) { reply(null, '装备已变化，请重新选择。'); return false; }
    const cost = bonusReforgeCost(item, locked.length);
    if (!cost) { reply(null, '锁定条数无效。'); return false; }
    const totals = bagTotals(p.bag);
    if ((totals.quench_sand ?? 0) < cost.sand || p.bag.gold < cost.gold) { reply(null, '淬灵砂或金币不足。'); return false; }
    const original = (stack.bonus ?? []).map(entry => ({ ...entry }));
    const next = copyBag(p.bag);
    if (!takeFromBag(next, 'quench_sand', cost.sand)) { reply(null, '淬灵砂不足。'); return false; }
    this.bindQuenchSand(next);
    next.gold -= cost.gold;
    const candidates = rollReforgeBonus(item, original, locked, this.bonusRandom ?? Math.random);
    if (!candidates) { reply(null, '洗练条件不满足。'); return false; }
    p.bag = next;
    p.bonusPreview = { index, item, original, candidates: candidates.map(entry => ({ ...entry })) };
    this.commitInventory(p, () => reply(candidates));
    return true;
  }

  /** 预览确认：apply 为 true 替换候选，否则保留原词条；预览时已扣的费用不返还。 */
  bonusResolve(id: number, apply: boolean): boolean {
    const p = this.players.get(id);
    if (!p || p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    const preview = p.bonusPreview;
    if (!preview) { p.conn.send({ t: 'bonusPreview', index: 0, item: 'sword', candidates: null, text: '没有待处理的洗练预览。' }); return false; }
    const stack = p.bag.slots[preview.index];
    if (!stack || stack.item !== preview.item || stack.count !== 1 || !sameBonusList(stack.bonus, preview.original)) {
      p.bonusPreview = undefined;
      p.conn.send({ t: 'bonusPreview', index: preview.index, item: preview.item, candidates: null, text: '装备已变化，洗练预览已作废。' });
      return false;
    }
    if (apply) {
      const next = copyBag(p.bag);
      const target = next.slots[preview.index]!;
      if (preview.candidates.length) target.bonus = preview.candidates.map(entry => ({ ...entry }));
      else delete target.bonus;
      p.bag = next;
    }
    p.bonusPreview = undefined;
    const text = apply ? '已替换为新词条。' : '已保留原词条。';
    this.commitInventory(p, () => p.conn.send({ t: 'bonusPreview', index: preview.index, item: preview.item, candidates: null, text }));
    return true;
  }

  /** 旧装备/白板装备付费注入随机特殊属性，至少 1 条。 */
  bonusInject(id: number, index: number, item: ItemId): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    const stack = p.bag.slots[index];
    if (!stack || stack.item !== item || stack.count !== 1 || !ITEMS[item].slot || stack.bonus?.length) return false;
    const cost = bonusInjectCost(item);
    if (!cost || (bagTotals(p.bag).quench_sand ?? 0) < cost.sand || p.bag.gold < cost.gold) return false;
    const next = copyBag(p.bag);
    if (!takeFromBag(next, 'quench_sand', cost.sand)) return false;
    this.bindQuenchSand(next);
    next.gold -= cost.gold;
    const target = next.slots[index]!;
    target.bonus = rollInjectedBonus(item, this.bonusRandom ?? Math.random);
    p.bag = next;
    this.commitInventory(p);
    return true;
  }

  /** 分解非军装：符文与宝石退回，产出淬灵砂与基础材料；强化投入不返还。 */
  dismantleItem(id: number, index: number, item: ItemId): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    const stack = p.bag.slots[index];
    const def = ITEMS[item];
    if (!stack || stack.item !== item || stack.count !== 1 || !def.slot) return false;
    if (def.set && def.set !== 'scavenger') return false;
    let pouch = { ...p.runes };
    for (const affix of stack.affixes ?? []) {
      const next = addRune(pouch, affix);
      if (!next) return false;
      pouch = next;
    }
    const nextBag = copyBag(p.bag);
    nextBag.slots[index] = null;
    for (const gem of stackGemList(stack)) if (putInBag(nextBag, gem, 1) !== 1) return false;
    const tier = Math.max(1, def.tier);
    const sand = def.quality === 'common' ? ((this.bonusRandom ?? Math.random)() < .3 ? 1 : 0)
      : def.quality === 'fine' ? 1 : def.quality === 'rare' ? 2 : 4;
    const base: ItemId = tier <= 3 ? 'iron_ore' : tier <= 6 ? 'refined_iron' : 'rift_crystal';
    const baseCount = tier <= 3 ? 2 : tier <= 6 ? 1 : 2;
    if (sand && putInBag(nextBag, 'quench_sand', sand) !== sand) return false;
    if (putInBag(nextBag, base, baseCount) !== baseCount) return false;
    if (def.quality === 'legendary' && putInBag(nextBag, 'dragon_soul_crystal', 1) !== 1) return false;
    p.bag = nextBag;
    p.runes = pouch;
    this.commitInventory(p);
    return true;
  }

  /** 指定制作符文：粗刻Ⅰ、精雕Ⅱ、龙纹Ⅲ；扣除配方材料与金币后直接进入符文袋。 */
  runeCraft(id: number, objectId: string, recipe: string, kind: import('@mmo/shared').AffixKind, tier: 1 | 2 | 3, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const problem = this.interactions.forgeProblem(p, objectId, now);
    if (problem) return this.runeError(p, problem === 'range' ? 'distance' : problem === 'combat' ? 'dead' : 'busy');
    const craftProblem = runeCraftProblem(p.bag, p.level, recipe, kind, tier);
    if (craftProblem) return this.runeError(p, craftProblem);
    const next = payRuneCraft(p.bag, recipe, kind, tier);
    if (!next) return this.runeError(p, 'invalid');
    const pouch = addRune(p.runes, next.rune);
    if (!pouch) return this.runeError(p, 'full');
    p.bag = next.bag;
    p.runes = pouch;
    this.commitInventory(p);
    return true;
  }
  /** 宝石合成/分解：同色三合一升档，或分解返还部分原石。 */
  gemAction(id: number, objectId: string, action: 'combine' | 'decompose', gem: import('@mmo/shared').GemId): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null || p.lootWrites) return false;
    const problem = this.interactions.forgeProblem(p, objectId, this.clock);
    if (problem) return false;
    const next = action === 'combine' ? combineGems(p.bag, gem) : decomposeGem(p.bag, gem);
    if (typeof next === 'string') return false;
    p.bag = next;
    this.commitInventory(p);
    return true;
  }
  /** 三枚同种同档符文合成一枚高一档，按档位收取金币。 */
  runeMerge(id: number, objectId: string, kind: import('@mmo/shared').AffixKind, tier: 1 | 2): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const problem = this.interactions.forgeProblem(p, objectId, this.clock);
    if (problem) return this.runeError(p, problem === 'range' ? 'distance' : problem === 'combat' ? 'dead' : 'busy');
    const gold = RUNE_MERGE_GOLD[tier - 1]!;
    if (p.bag.gold < gold) return this.runeError(p, 'gold');
    const pouch = mergeRunes(p.runes, kind, tier);
    if (!pouch) return this.runeError(p, 'materials');
    p.bag.gold -= gold;
    this.growth.gold(p, 'rune', -gold);
    p.runes = pouch;
    this.commitInventory(p);
    return true;
  }
  /** 刻符文：付一次材料换三个候选符文；距离、阵营与忙碌校验和打造共用。 */
  runeRoll(id: number, objectId: string, recipe: string, now: number): boolean {
    const p = this.players.get(id);
    const before = p?.bag.gold ?? 0;
    const started = !!p && this.interactions.rollRunes(p, objectId, recipe, now);
    if (p && started) {
      this.growth.gold(p, 'rune', p.bag.gold - before);
      this.cancelCast(p.id, now);
      this.relics.cancel(p);
      this.cancelReload(p);
    }
    return started;
  }

  private runeError(p: Player, reason: RuneErrorReason): false {
    p.conn.send({ t: 'runeError', reason });
    return false;
  }

  /** 三选一：选中的候选存进符文袋，其余作废；落库确认后才通知客户端清空候选。 */
  runeChoose(id: number, offerId: number, pick: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const offer = p.runeOffer;
    const rune = offer?.id === offerId ? offer.candidates[pick] : undefined;
    if (!offer || !rune) return this.runeError(p, 'offer');
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const pouch = addRune(p.runes, rune);
    if (!pouch) return this.runeError(p, 'full');
    p.runeOffer = undefined;
    p.runes = pouch;
    this.commitInventory(p, () => p.conn.send({ t: 'runeOffer', offerId: 0, recipe: offer.recipe, candidates: [] }));
    return true;
  }

  /** 符文要镶到哪件装备上：背包里的某一格，或者已经穿在身上的部位；目标对不上就返回 null。 */
  private runeTarget(p: Player, target: RuneTarget):
    { affixes: readonly Affix[]; capacity: number; apply: (affixes: readonly Affix[]) => void } | null {
    if ('index' in target) {
      const stack = p.bag.slots[target.index];
      if (!stack || stack.item !== target.item || stack.count !== 1) return null;
      return {
        affixes: stack.affixes ?? [],
        capacity: runeSockets(target.item, stack.openedSockets ?? 0, p.military?.rank),
        apply: (affixes) => {
          if (affixes.length) stack.affixes = affixes;
          else delete stack.affixes;
        },
      };
    }
    if (p.equipment[target.slot] !== target.item) return null;
    return {
      affixes: p.equipmentAffixes[target.slot] ?? [],
      capacity: runeSockets(target.item, p.equipmentSockets[target.slot] ?? 0, p.military?.rank),
      apply: (affixes) => {
        if (affixes.length) p.equipmentAffixes[target.slot] = affixes;
        else delete p.equipmentAffixes[target.slot];
      },
    };
  }

  /** 镶嵌免费、随时可换；结果随已确认的背包与装备一起发布。 */
  runeSocket(id: number, target: RuneTarget, rune: Affix): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const slot = this.runeTarget(p, target);
    if (!slot) return this.runeError(p, 'invalid');
    const problem = socketProblem(target.item, slot.affixes, rune, p.runes, slot.capacity);
    if (problem) return this.runeError(p, problem);
    const next = socketRune(target.item, slot.affixes, rune, p.runes, slot.capacity)!;
    slot.apply(next.affixes);
    p.runes = next.pouch;
    this.commitInventory(p);
    return true;
  }

  /** 拆卸同样免费：符文回到符文袋，装备上的词条少一条。 */
  runeUnsocket(id: number, target: RuneTarget, rune: Affix): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const slot = this.runeTarget(p, target);
    if (!slot) return this.runeError(p, 'invalid');
    const problem = unsocketProblem(target.item, slot.affixes, rune, p.runes);
    if (problem) return this.runeError(p, problem);
    const next = unsocketRune(target.item, slot.affixes, rune, p.runes)!;
    slot.apply(next.affixes);
    p.runes = next.pouch;
    this.commitInventory(p);
    return true;
  }

  /** 铁匠付费开启下一枚符文孔：军装受军衔上限限制，非军装到品质上限。 */
  runeOpen(id: number, objectId: string, target: RuneTarget): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead || p.disconnectedUntil !== null) return this.runeError(p, 'dead');
    if (p.lootWrites) return this.runeError(p, 'busy');
    const forge = this.interactions.forgeProblem(p, objectId, this.clock);
    if (forge) return this.runeError(p, forge === 'range' ? 'distance' : forge === 'combat' ? 'dead' : 'busy');
    if (!!ITEMS[target.item].set && ITEMS[target.item].set !== 'scavenger' && p.military?.rank === undefined)
      return this.runeError(p, 'rank');
    if ('index' in target) {
      const stack = p.bag.slots[target.index];
      if (!stack || stack.item !== target.item || stack.count !== 1) return this.runeError(p, 'invalid');
      const opened = stack.openedSockets ?? 0;
      const problem = runeOpenProblem(p.bag, target.item, opened, p.military?.rank);
      if (problem) return this.runeError(p, problem);
      const current = runeSockets(target.item, opened, p.military?.rank);
      const cost = runeOpenCost(target.item, current)!;
      const next = copyBag(p.bag);
      if (!takeFromBag(next, cost.material.item, cost.material.count)) return this.runeError(p, 'materials');
      next.gold -= cost.gold;
      const updated = next.slots[target.index]!;
      updated.openedSockets = opened + 1;
      p.bag = next;
      this.commitInventory(p);
      return true;
    }
    if (p.equipment[target.slot] !== target.item) return this.runeError(p, 'invalid');
    const opened = p.equipmentSockets[target.slot] ?? 0;
    const problem = runeOpenProblem(p.bag, target.item, opened, p.military?.rank);
    if (problem) return this.runeError(p, problem);
    const current = runeSockets(target.item, opened, p.military?.rank);
    const cost = runeOpenCost(target.item, current)!;
    const next = copyBag(p.bag);
    if (!takeFromBag(next, cost.material.item, cost.material.count)) return this.runeError(p, 'materials');
    next.gold -= cost.gold;
    p.bag = next;
    p.equipmentSockets[target.slot] = opened + 1;
    this.commitInventory(p);
    return true;
  }

  /** 巨龙传奇觉醒：在铁匠处消耗龙心余烬、龙魂结晶与金币提升一阶。 */
  awakenItem(id: number, objectId: string, target: RuneTarget): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const reply = (ok: boolean, text: string, item?: ItemId, level?: number) => {
      p.conn.send({ t: 'awakenResult', ok, text, ...(item ? { item } : {}), ...(level !== undefined ? { level } : {}) });
    };
    if (p.dead || p.disconnectedUntil !== null) { reply(false, '倒下或离线时不能觉醒。'); return false; }
    if (p.lootWrites) { reply(false, '上一笔操作还在确认，请稍候。'); return false; }
    if (!isAwakenable(target.item)) { reply(false, '只有南三桥巨龙传奇装备可以觉醒。'); return false; }
    const problem = this.interactions.forgeProblem(p, objectId, this.clock);
    if (problem) {
      reply(false, problem === 'range' ? '请到本村铁匠身边觉醒。' : problem === 'combat' ? '战斗中不能觉醒，请先脱战并站定。' : '请稍候再试。');
      return false;
    }
    let current = 0;
    if ('index' in target) {
      const stack = p.bag.slots[target.index];
      if (!stack || stack.item !== target.item || stack.count !== 1) { reply(false, '装备已变化，请重新选择。'); return false; }
      current = sanitizeAwakening(stack.awaken);
    } else {
      if (p.equipment[target.slot] !== target.item) { reply(false, '装备已变化，请重新选择。'); return false; }
      current = sanitizeAwakening(p.equipmentAwaken[target.slot]);
    }
    if (current >= AWAKENING_MAX_LEVEL) { reply(false, '已经达到觉醒上限。', target.item, current); return false; }
    const cost = AWAKENING_COSTS[current]!;
    const totals = bagTotals(p.bag);
    if (p.bag.gold < cost.gold || (totals.dragon_ember ?? 0) < cost.ember ||
        (totals.dragon_soul_crystal ?? 0) < cost.crystal) {
      reply(false, `觉醒需要龙心余烬 ×${cost.ember}、龙魂结晶 ×${cost.crystal} 与 ${cost.gold} 金币。`);
      return false;
    }
    const nextBag = copyBag(p.bag);
    if (!takeFromBag(nextBag, 'dragon_ember', cost.ember) ||
        !takeFromBag(nextBag, 'dragon_soul_crystal', cost.crystal)) { reply(false, '觉醒材料不足。'); return false; }
    nextBag.gold -= cost.gold;
    if ('index' in target) {
      nextBag.slots[target.index]!.awaken = current + 1;
      p.bag = nextBag;
    } else {
      p.bag = nextBag;
      p.equipmentAwaken[target.slot] = current + 1;
    }
    this.growth.gold(p, 'enhance', -cost.gold);
    const nextLevel = current + 1;
    this.cancelCast(p.id, this.clock);
    this.relics.cancel(p);
    this.cancelReload(p);
    this.commitInventory(p, () => reply(true, `${ITEMS[target.item].name} 觉醒至 ${nextLevel} 阶。`, target.item, nextLevel));
    return true;
  }

  /** 旧字段 socket 保持主手宝石镜像，新逻辑均读取 equipmentGems。 */
  private syncSocketMirror(p: Player): void {
    delete p.socket.gem; delete p.socket.gems;
    const list = p.equipmentGems.mainHand ?? [];
    if (list.length) p.socket.gem = list[0];
    if (list.length > 1) p.socket.gems = [...list];
  }

  private sendFirearmState(p: Player): void {
    p.conn.send({ t: 'firearmState', ...p.firearm });
  }

  private expireSpark(p: Player, now: number): boolean {
    if (!p.firearm.charge || (p.firearm.chargeUntil ?? 0) > now) return false;
    p.firearm.charge = 0;
    p.firearm.chargeUntil = null;
    return true;
  }

  private spendRound(p: Player, now: number): void {
    // 手动攻击可能在两个模拟步之间立刻命中，不得续上刚过期的星火。
    this.expireSpark(p, now);
    p.firearm.rounds--;
    this.stats.pistolShots++;
    this.sendFirearmState(p);
  }

  private cancelReload(p: Player): void {
    if (p.firearm.reloadUntil === null) return;
    p.firearm.reloadUntil = null;
    this.sendFirearmState(p);
    this.messages.broadcastNear(p.id, { t: 'reloadPose', id: p.id, until: null });
  }

  private canHandleFirearm(p: Player, now: number): boolean {
    return !p.dead && p.disconnectedUntil === null && isPistol(p.publishedEquipment)
      && !p.motion && !p.mageCast
      && !this.interactions.busy(p.id) && now >= p.firearmBlockedUntil;
  }

  /** 装填只改变本次会话的战斗状态，切枪不能赠送一匣子弹。 */
  reload(id: number, now = this.clock): boolean {
    const p = this.players.get(id);
    const gun = p?.publishedEquipment.mainHand && ITEMS[p.publishedEquipment.mainHand].weapon;
    if (!p || p.lootWrites || !this.canHandleFirearm(p, now) || now < p.nextAttackAt
      || p.firearm.reloadUntil !== null || p.firearm.rounds >= (gun?.magazineSize ?? PISTOL_MAGAZINE_SIZE)) return false;
    this.interactions.endVillageRest(p);
    p.firearm.reloadUntil = now + (gun?.reloadMs ?? PISTOL_RELOAD_MS);
    this.stats.reloadsStarted++;
    this.sendFirearmState(p);
    this.messages.broadcastNear(p.id, { t: 'reloadPose', id: p.id, until: p.firearm.reloadUntil });
    return true;
  }

  private updateFirearm(p: Player, now: number): void {
    if (this.expireSpark(p, now)) this.sendFirearmState(p);
    if (!this.canHandleFirearm(p, now)) { this.cancelReload(p); return; }
    if (p.lootWrites) return;
    if (p.firearm.reloadUntil !== null) {
      if (now < p.firearm.reloadUntil) return;
      const gun = p.publishedEquipment.mainHand && ITEMS[p.publishedEquipment.mainHand].weapon;
      p.firearm.rounds = gun?.magazineSize ?? PISTOL_MAGAZINE_SIZE;
      p.firearm.reloadUntil = null;
      this.stats.reloadsCompleted++;
      this.sendFirearmState(p);
      this.messages.broadcastNear(p.id, { t: 'reloadPose', id: p.id, until: null, completed: true });
    } else if (p.firearm.rounds === 0) this.reload(p.id, now);
  }

  private storyPlayer(id: number, chapter: number): Player | undefined {
    const p = this.players.get(id);
    if (!p || p.dead || p.lootWrites || !p.faction || !STORY_CHAPTERS[chapter] || p.quests.storyChapter !== chapter) {
      this.storyError(p, chapter, 'unavailable'); return;
    }
    if (p.moving || p.path || p.pendingTarget) { this.storyError(p, chapter, 'moving'); return; }
    return p;
  }

  private storyError(p: Player | undefined, chapter: number, reason: StoryErrorReason): false {
    p?.conn.send({ t: 'storyError', chapter, reason });
    return false;
  }

  acceptStory(id: number, chapter: number): boolean {
    const p = this.storyPlayer(id, chapter);
    if (!p) return false;
    if (!storyClue(chapter) || p.quests.storyAccepted) return this.storyError(p, chapter, 'unavailable');
    if (!this.nearQuestPoint(p, mentorPosition(this.map.size, p.faction!))) return this.storyError(p, chapter, 'outOfRange');
    this.interactions.cancel(p); this.cancelReload(p);
    if (chapter === 0 && !p.quests.mageInitiationClaimed) {
      const equipment = STARTING_ITEMS[p.classId];
      if (bagRoom(p.bag, equipment[0]!) < equipment.length) return this.storyError(p, chapter, 'bagFull');
      for (const item of equipment) putInBag(p.bag, item, 1, undefined, 0, undefined,
        this.bonusRandom && ITEMS[item].slot ? rollBonusList(item, this.bonusRandom) : undefined);
      p.quests.mageInitiationClaimed = true; p.quests.storyAccepted = true;
      p.questUpdatePending = true; this.commitInventory(p);
      return true;
    }
    p.quests.storyAccepted = true;
    this.checkpoint(p); this.sendQuests(p);
    return true;
  }

  inspectStory(id: number, chapter: number, siteId: string): boolean {
    const p = this.storyPlayer(id, chapter);
    if (!p) return false;
    const site = this.storySites.find(s => s.id === siteId), clue = storyClue(chapter);
    if (!site || !clue || site.faction !== p.faction || site.clue !== clue.id || !p.quests.storyAccepted || p.quests.storyClues.includes(clue.id))
      return this.storyError(p, chapter, 'notReady');
    if (!this.nearQuestPoint(p, site)) return this.storyError(p, chapter, 'outOfRange');
    this.interactions.cancel(p); this.cancelReload(p);
    p.quests.storyClues.push(clue.id);
    this.checkpoint(p); this.sendQuests(p);
    return true;
  }

  claimStory(id: number, expectedChapter: number): boolean {
    const p = this.storyPlayer(id, expectedChapter);
    if (!p) return false;
    if (!storyReady(p.quests)) return this.storyError(p, expectedChapter, 'notReady');
    if (!this.nearQuestPoint(p, mentorPosition(this.map.size, p.faction!))) return this.storyError(p, expectedChapter, 'outOfRange');
    const xp = storyXp(p.quests);
    this.interactions.cancel(p); this.cancelReload(p);
    delete p.quests.legacyStory;
    p.quests.storyChapter++;
    p.quests.storyCount = 0;
    p.quests.storyAccepted = false;
    p.quests.storyClues = [];
    this.awardXp(p, xp, 'story');
    this.sendQuests(p);
    this.checkpoint(p);
    return true;
  }

  contract(id: number, action: 'accept' | 'abandon' | 'turnIn', offerId: number): boolean {
    const p = this.players.get(id);
    if (!p || p.dead || p.lootWrites || !p.faction || !this.nearQuestPoint(p, contractBoardPosition(this.map.size, p.faction))) return false;
    const offers = questSnapshot(p.quests, p.characterId, p.level).offers;
    const offer = offers.find((entry) => entry.id === offerId);
    const active = p.quests.active.find((entry) => entry.offerId === offerId);
    if (action === 'accept') {
      if (!offer || active || p.quests.active.length >= MAX_ACTIVE_CONTRACTS) return false;
      if (p.quests.active.some(entry => contractObjective(offers[entry.slot]) === contractObjective(offer))) return false;
      p.quests.active.push({ offerId, slot: offer.slot, count: 0, ...(offer.kind === 'patrol' ? { visited: [] } : {}) });
      this.refreshSupplyProgress(p);
      this.sendQuests(p);
      this.checkpoint(p);
      return true;
    }
    if (!offer || !active) return false;
    if (action === 'abandon') {
      p.quests.active = p.quests.active.filter((entry) => entry !== active);
      if (active.legacyReward) {
        p.quests.contractRevisions[offer.slot] = Math.min(MAX_CONTRACT_REVISION, p.quests.contractRevisions[offer.slot] + 1);
        p.quests.contractLevels[offer.slot] = p.level;
        p.quests.contractVariants[offer.slot] = 0;
      }
      refreshContractBoard(p.quests, p.characterId);
      this.sendQuests(p);
      this.checkpoint(p);
      return true;
    }
    this.refreshSupplyProgress(p);
    if (!this.contractComplete(active, offer)) return false;
    // 先在副本里完成整笔交付：补给物资可能正好腾出奖励徽记所需的背包格。
    const rewardBag = { gold: p.bag.gold, slots: cloneSlots(p.bag.slots) };
    if (offer.kind === 'supply' && offer.item && !takeFromBag(rewardBag, offer.item, offer.required)) return false;
    const ember = offer.kind === 'hunt' && offer.minLevel && p.level >= 25 ? 1 : 0;
    if (bagRoom(rewardBag, 'battle_sigil') < offer.sigils) return false;
    rewardBag.gold += offer.gold;
    putInBag(rewardBag, 'battle_sigil', offer.sigils);
    if (ember && putInBag(rewardBag, 'dragon_ember', ember) !== ember) return false;
    p.bag = rewardBag;
    p.quests.active = p.quests.active.filter((entry) => entry !== active);
    const levelBeforeReward = p.level;
    this.growth.gold(p, 'contract', offer.gold);
    this.growth.produced(p, 'contract', 'battle_sigil', offer.sigils);
    this.growth.produced(p, 'contract', 'dragon_ember', ember);
    this.awardXp(p, offer.xp, 'contract');
    // 升级时 awardXp 已把所有空栏刷新到新等级；没有升级时只刷新本次完成的栏位。
    // 两边不能都递增，否则“完成委托同时升级”会无故跳过一个确定性委托版本。
    if (p.level === levelBeforeReward) {
      p.quests.contractRevisions[offer.slot] = Math.min(
        MAX_CONTRACT_REVISION,
        p.quests.contractRevisions[offer.slot] + 1,
      );
      p.quests.contractLevels[offer.slot] = p.level;
      refreshContractBoard(p.quests, p.characterId, [offer.slot]);
    }
    this.creditWeekly(p, 'contract');
    this.sendQuests(p);
    this.commitInventory(p);
    return true;
  }

  private chestOpened(p: Player): void {
    if (this.creditWeekly(p, 'chest') || p.questUpdatePending) {
      this.sendQuests(p);
      this.checkpoint(p);
    }
  }

  private weeklyError(p: Player | undefined, offerId: number | undefined, reason: WeeklyErrorReason): false {
    p?.conn.send({ t: 'weeklyError', reason, ...(offerId === undefined ? {} : { offerId }) });
    return false;
  }

  private nearBountyOfficer(p: Player): boolean {
    const at = bountyOfficerPosition(this.map.size, p.faction!);
    return Math.hypot(at.x - p.x, at.z - p.z) <= WEEKLY_INTERACTION_RANGE &&
      (insideSameHouse(this.map, p, at) || this.pathfinder.lineOfSight(p.x, p.z, at.x, at.z));
  }

  /** 接取、放弃、刷新和交付都在本村悬赏官旁站定进行。 */
  private weeklyPlayer(p: Player | undefined, offerId?: number): p is Player {
    if (!p || p.dead || p.lootWrites || !p.faction) return this.weeklyError(p, offerId, 'unavailable');
    if (!this.nearBountyOfficer(p)) return this.weeklyError(p, offerId, 'outOfRange');
    if (p.moving || p.path || p.pendingTarget || p.motion || p.mageCast) return this.weeklyError(p, offerId, 'moving');
    return true;
  }

  weekly(id: number, action: 'accept' | 'abandon' | 'turnIn', offerId: number): boolean {
    const p = this.players.get(id);
    if (!this.weeklyPlayer(p, offerId)) return false;
    const weekly = p.quests.weekly;
    // 交付资格和全清军功必须使用同一时刻，避免周一零点跨到下一份悬赏。
    const at = this.wallClock();
    refreshWeeklyState(weekly, p.level, at);
    refreshWeeklyBoard(weekly, p.characterId, p.level);
    this.interactions.cancel(p); this.cancelReload(p);
    if (action === 'accept') return this.acceptWeekly(p, offerId);
    if (action === 'abandon') return this.abandonWeekly(p, offerId);
    return this.turnInWeekly(p, offerId, at);
  }

  private acceptWeekly(p: Player, offerId: number): boolean {
    const weekly = p.quests.weekly;
    const offer = weeklyOffers(weekly, p.characterId).find((entry) => entry?.id === offerId);
    if (!offer) return this.weeklyError(p, offerId, 'unavailable');
    if (!weeklySlotFree(weekly, offer.slot)) return this.weeklyError(p, offerId, 'limit');
    if (p.level < WEEKLY_UNLOCK_LEVEL) return this.weeklyError(p, offerId, 'level');
    if (p.quests.storyChapter < WEEKLY_UNLOCK_STORY) return this.weeklyError(p, offerId, 'story');
    if (offer.minLevel !== undefined && p.level < offer.minLevel) return this.weeklyError(p, offerId, 'level');
    if (offer.kind === 'dragon' && p.quests.storyChapter < WEEKLY_DRAGON_STORY) return this.weeklyError(p, offerId, 'story');
    weekly.accepted.push({
      offerId, slot: offer.slot, offer: { ...offer, ...(offer.sites ? { sites: [...offer.sites] } : {}) },
      count: 0, ...(offer.kind === 'patrol' ? { visited: [] } : {}),
    });
    this.refreshWeeklyProgress(p);
    this.sendQuests(p);
    this.checkpoint(p);
    return true;
  }

  private abandonWeekly(p: Player, offerId: number): boolean {
    const weekly = p.quests.weekly;
    const index = weekly.accepted.findIndex((entry) => entry.offerId === offerId);
    if (index < 0) return this.weeklyError(p, offerId, 'unavailable');
    const [entry] = weekly.accepted.splice(index, 1);
    // 放弃不返还名额：本周该槽位作废，全清奖励也随之失效。
    weekly.abandoned.push(entry!.slot);
    this.sendQuests(p);
    this.checkpoint(p);
    return true;
  }

  private turnInWeekly(p: Player, offerId: number, at: number): boolean {
    const weekly = p.quests.weekly;
    const acceptedIndex = weekly.accepted.findIndex((entry) => entry.offerId === offerId);
    const carriedIndex = weekly.carried.findIndex((entry) => entry.offerId === offerId);
    const entry = acceptedIndex >= 0 ? weekly.accepted[acceptedIndex]! : carriedIndex >= 0 ? weekly.carried[carriedIndex]! : null;
    if (!entry) return this.weeklyError(p, offerId, 'unavailable');
    this.refreshWeeklyProgress(p);
    const offer = entry.offer;
    if (entry.count < offer.required) return this.weeklyError(p, offerId, 'notReady');
    const carried = acceptedIndex < 0;
    // 上周遗留的条目按 Ⅰ 档发奖，不给余烬，也不计入本周全清。
    const reward = carried
      ? weeklyReward(offer.kind, 1, p.level)
      : { xp: offer.xp, gold: offer.gold, sigils: offer.sigils, merit: offer.merit, ember: offer.ember };
    const clear = !carried && !weekly.clearClaimed && weekly.delivered.length + 1 >= WEEKLY_SLOTS;
    // 先在副本里完成整笔交付：征集物资可能正好腾出奖励所需的背包格。
    const rewardBag = { gold: p.bag.gold, slots: cloneSlots(p.bag.slots) };
    if (offer.kind === 'supply' && offer.item && !takeFromBag(rewardBag, offer.item, offer.required)) {
      return this.weeklyError(p, offerId, 'notReady');
    }
    const ember = reward.ember + (clear ? WEEKLY_CLEAR_EMBER : 0);
    const soul = reward.xp > 0 && this.bonusRandom ? 1 : 0;
    if (bagRoom(rewardBag, 'battle_sigil') < reward.sigils) return this.weeklyError(p, offerId, 'bagFull');
    if (soul && putInBag(rewardBag, 'dragon_soul_crystal', soul) !== soul) return this.weeklyError(p, offerId, 'bagFull');
    rewardBag.gold += reward.gold;
    putInBag(rewardBag, 'battle_sigil', reward.sigils);
    if (ember > 0 && putInBag(rewardBag, 'dragon_ember', ember) !== ember) return this.weeklyError(p, offerId, 'bagFull');
    p.bag = rewardBag;
    if (carried) weekly.carried.splice(carriedIndex, 1);
    else {
      weekly.accepted.splice(acceptedIndex, 1);
      weekly.delivered.push(offerId);
      if (this.touchFestivalEvent(p, 'weekly', at)) p.questUpdatePending = true;
      if (clear) weekly.clearClaimed = true;
    }
    const merit = reward.merit + (clear ? WEEKLY_CLEAR_MERIT : 0);
    if (merit > 0) p.assets = { ...p.assets, merit: p.assets.merit + merit, earned: p.assets.earned + merit };
    this.growth.gold(p, 'weekly', reward.gold);
    this.growth.produced(p, 'weekly', 'battle_sigil', reward.sigils);
    this.growth.produced(p, 'weekly', 'dragon_ember', ember);
    this.addXp(p, reward.xp, 'weekly');
    this.platforms.onBountyDelivered(p, at);
    p.questUpdatePending = true;
    // 功勋、经验、任务和背包随同一笔事务确认；确认前不能显示可花费的奖励。
    const military = clear ? this.military.ledger.reserve(p, 'weekly', at) : [];
    this.transferLoot(p, { kind: 'village', assets: p.assets, ...(military.length && { military }) }, this.clock, () => {
      if (merit > 0) this.publishMerit(p);
      this.publishLevel(p);
      this.sendProgression(p);
    });
    return true;
  }

  /** 手动刷新：只换未接且未放弃的槽位；免费次数用完后按次收金币。 */
  weeklyRefresh(id: number): boolean {
    const p = this.players.get(id);
    if (!this.weeklyPlayer(p)) return false;
    const weekly = p.quests.weekly;
    refreshWeeklyState(weekly, p.level);
    const paid = weekly.refreshes - WEEKLY_FREE_REFRESHES;
    if (paid >= WEEKLY_REFRESH_COSTS.length) return this.weeklyError(p, undefined, 'refreshLimit');
    const cost = paid < 0 ? 0 : WEEKLY_REFRESH_COSTS[paid]!;
    const free: number[] = [];
    for (let slot = 0; slot < WEEKLY_SLOTS; slot++) if (weeklySlotFree(weekly, slot)) free.push(slot);
    if (!free.length) return this.weeklyError(p, undefined, 'unavailable');
    if (p.bag.gold < cost) return this.weeklyError(p, undefined, 'gold');
    this.interactions.cancel(p); this.cancelReload(p);
    for (const slot of free) weekly.revisions[slot] = Math.min(MAX_WEEKLY_REVISION, weekly.revisions[slot]! + 1);
    weekly.refreshes++;
    p.bag.gold -= cost;
    this.growth.gold(p, 'refresh', -cost);
    refreshWeeklyBoard(weekly, p.characterId, p.level);
    p.questUpdatePending = true;
    this.commitInventory(p);
    return true;
  }

  /** 推进本周已接任务；巡查按地点去重，其余按次累计。 */
  private creditWeekly(p: Player, kind: WeeklyKind, options: { target?: RegularMonsterKind; site?: PatrolSiteId } = {}): boolean {
    let changed = false;
    for (const entry of [...p.quests.weekly.accepted, ...p.quests.weekly.carried]) {
      const offer = entry.offer;
      if (offer.kind !== kind) continue;
      if (kind === 'hunt' && offer.target !== options.target) continue;
      if (kind === 'patrol') {
        const site = options.site;
        if (!site || !offer.sites?.includes(site)) continue;
        entry.visited ??= [];
        if (entry.visited.includes(site)) continue;
        entry.visited.push(site);
        entry.count = Math.min(offer.required, entry.visited.length);
        changed = true;
        continue;
      }
      const before = entry.count;
      entry.count = Math.min(offer.required, before + 1);
      if (entry.count !== before) changed = true;
    }
    // 周常进度和长期盼头在同一事件点推进；返回值保持周常语义，盼头进度通过 questUpdatePending 通知调用方补发。
    const festivalKind = kind === 'hunt' ? 'hunt' : kind === 'elite' ? 'elite' : kind === 'collect' ? 'collect'
      : kind === 'skill' ? 'skill' : kind === 'chest' ? 'chest' : kind === 'contract' ? 'contract'
        : kind === 'dragon' ? 'dragon' : undefined;
    if (festivalKind) this.touchFestivalEvent(p, festivalKind);
    return changed;
  }

  /** 征集进度由服务器背包推导，和补给委托一致。 */
  private refreshWeeklyProgress(p: Player): boolean {
    let changed = false;
    const totals = bagTotals(p.bag);
    for (const entry of [...p.quests.weekly.accepted, ...p.quests.weekly.carried]) {
      const offer = entry.offer;
      if (offer.kind !== 'supply' || !offer.item) continue;
      const count = Math.min(offer.required, totals[offer.item] ?? 0);
      if (entry.count !== count) { entry.count = count; changed = true; }
    }
    return changed;
  }

  // ---------- 长期盼头与元旦活动「岁启新元」 ----------

  /** 玩家每次打开相关界面、操作或发生事件前，对齐自然日与自然月。 */
  private refreshFestivalClock(p: Player, now: number): void {
    const meta = p.quests.meta;
    if (meta.daily.day !== beijingDayKey(now)) meta.daily = createDailyState(now);
    if (meta.monthly.month !== beijingMonthKey(now)) meta.monthly = readMonthlyState(undefined, now);
    refreshNewYearDay(p.quests.newyear, now);
    refreshStreak(meta, now);
    this.refreshSpringClock(p, now);
  }

  /** 把奖励放进背包副本；背包放不下时整个不发。积分同时累计到全服（字段沿用 sparks）。 */
  private applyFestivalReward(p: Player, reward: FestivalReward, _now: number): boolean {
    const bag = { gold: p.bag.gold, slots: cloneSlots(p.bag.slots) };
    bag.gold += reward.gold ?? 0;
    const sigils = reward.sigils ?? 0;
    if (sigils > 0 && putInBag(bag, 'battle_sigil', sigils) !== sigils) return false;
    const embers = reward.embers ?? 0;
    if (embers > 0 && putInBag(bag, 'dragon_ember', embers) !== embers) return false;
    for (const entry of reward.items ?? []) {
      if (putInBag(bag, entry.id, entry.count) !== entry.count) return false;
    }
    p.bag = bag;
    const sparks = reward.sparks ?? 0;
    if (sparks > 0) {
      p.quests.newyear.sparks += sparks;
      p.quests.newyear.earned += sparks;
      this.addWorldSparks(sparks);
    }
    return true;
  }

  private festivalChanged(p: Player, after?: () => void): void {
    p.questUpdatePending = true;
    this.commitInventory(p, after ?? (() => {}));
  }

  private addWorldSparks(amount: number): void {
    if (amount <= 0) return;
    this.festivalWorldSparks = Math.min(10_000_000, this.festivalWorldSparks + amount);
    this.messages.broadcastAll({ t: 'festivalWorld', sparks: this.festivalWorldSparks });
  }

  private broadcastStyle(p: Player): void {
    this.messages.broadcastNear(p.id, { t: 'styleState', id: p.id, frame: p.quests.meta.frame, title: p.quests.meta.title, back: p.quests.meta.back });
  }

  private broadcastMount(p: Player): void {
    this.messages.broadcastNear(p.id, { t: 'mountState', id: p.id, mount: p.mount ?? null });
  }

  /** 记录一次活动事件：推进河谷印记、今日晨钟与元旦每日活动任务。时间取墙钟毫秒。 */
  private touchFestivalEvent(p: Player, kind: 'hunt' | 'elite' | 'collect' | 'skill' | 'chest' | 'weekly' | 'contract' | 'enhance' | 'dragon', wall = this.wallClock()): boolean {
    this.refreshFestivalClock(p, wall);
    const changed = creditEvent(p.quests.meta, p.quests.newyear, kind, wall);
    if (changed) p.questUpdatePending = true;
    return changed;
  }

  /** 当前全服积分累计（字段沿用 festivalWorldSparks），供测试与外部展示读取。 */
  getFestivalWorldSparks(): number {
    return this.festivalWorldSparks;
  }

  /** 领奖、兑换与外观选择统一入口；所有奖励先过背包校验再落库。时间取墙钟毫秒。 */
  festivalAction(id: number, op: FestivalOp, a?: number, b?: number, now = this.wallClock()): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const fail = (reason: FestivalErrorReason): false => {
      p.conn.send({ t: 'festivalError', reason });
      return false;
    };
    if (p.dead) return fail('dead');
    if (p.lootWrites) return fail('busy');
    this.refreshFestivalClock(p, now);
    const meta = p.quests.meta;
    const ny = p.quests.newyear;
    const newyearClosed = newyearClosedReason(now);
    switch (op) {
      case 'dailyGoal': {
        const def = a === undefined ? undefined : DAILY_GOALS[a];
        if (a === undefined || !def) return fail('unavailable');
        if ((meta.daily.progress[a] ?? 0) < def.target) return fail('notReady');
        if (meta.daily.claimedGoals.includes(a)) return fail('claimed');
        if (!this.applyFestivalReward(p, def.reward, now)) return fail('bagFull');
        meta.daily.claimedGoals.push(a);
        touchActiveDay(meta, now);
        this.festivalChanged(p);
        return true;
      }
      case 'dailyChest': {
        const chest = a === undefined ? undefined : DAILY_CHEST_REWARDS[a];
        if (a === undefined || !chest) return fail('unavailable');
        if (meta.daily.claimedChests.includes(a)) return fail('claimed');
        if (!dailyChestReady(meta.daily, a)) return fail('notReady');
        if (!this.applyFestivalReward(p, chest.reward, now)) return fail('bagFull');
        meta.daily.claimedChests.push(a);
        this.festivalChanged(p);
        return true;
      }
      case 'dailyStreak': {
        const def = a === undefined ? undefined : DAILY_STREAK_MILESTONES[a];
        if (a === undefined || !def) return fail('unavailable');
        if (!milestoneAvailable(meta.streak, meta.streakClaimed, def.day)) return fail('notReady');
        if (!this.applyFestivalReward(p, def.reward, now)) return fail('bagFull');
        meta.streakClaimed.push(def.day);
        this.festivalChanged(p);
        return true;
      }
      case 'achieve': {
        const def = a === undefined ? undefined : ACHIEVEMENTS[a];
        const tier = def && b !== undefined ? def.tiers[b] : undefined;
        if (a === undefined || b === undefined || !def || !tier) return fail('unavailable');
        if (!achievementTierReady(meta, def.id, b)) return fail('notReady');
        if (!this.applyFestivalReward(p, tier.reward, now)) return fail('bagFull');
        meta.achievements.push(achievementKey(def.id, b));
        this.festivalChanged(p);
        return true;
      }
      case 'imprint': {
        const milestone = a === undefined ? undefined : IMPRINT_MILESTONES[a];
        if (a === undefined || !milestone) return fail('unavailable');
        if (!imprintMilestoneReady(meta, a)) return fail('notReady');
        if (!this.applyFestivalReward(p, milestone.reward, now)) return fail('bagFull');
        meta.imprintClaimed.push(milestone.points);
        if (milestone.unlockTitle && !meta.titles.includes(milestone.unlockTitle)) meta.titles.push(milestone.unlockTitle);
        this.festivalChanged(p, () => this.broadcastStyle(p));
        return true;
      }
      case 'monthly': {
        const monthly = meta.monthly;
        if (monthly.claimed || monthly.month !== beijingMonthKey(now) || monthly.weeks.length < MONTHLY_GOAL_WEEKS) return fail('monthly');
        const reward: FestivalReward = {
          gold: 888, sigils: 8, embers: 2,
          items: [{ id: 'gold_key', count: 1 }, { id: 'forge_ingot', count: 3 }],
        };
        if (!this.applyFestivalReward(p, reward, now)) return fail('bagFull');
        monthly.claimed = true;
        this.festivalChanged(p);
        return true;
      }
      case 'weeklyBonus': {
        if (a === undefined || !(WEEKLY_BONUS_THRESHOLDS as readonly number[]).includes(a)) return fail('unavailable');
        const threshold = a as 3 | 6;
        const weekly = p.quests.weekly;
        if (weekly.delivered.length < threshold) return fail('notReady');
        if (weekly.bonusClaimed.includes(threshold)) return fail('claimed');
        const reward: FestivalReward = threshold === 3
          ? { gold: 140 + p.level * 6, sigils: 3 }
          : { gold: 260 + p.level * 10, sigils: 5, embers: 1 };
        if (!this.applyFestivalReward(p, reward, now)) return fail('bagFull');
        weekly.bonusClaimed.push(threshold);
        if (threshold === 6) {
          const month = beijingMonthKey(now);
          if (meta.monthly.month !== month) meta.monthly = { month, weeks: [], claimed: false };
          const key = weekKey(now);
          if (!meta.monthly.weeks.includes(key)) meta.monthly.weeks.push(key);
        }
        this.festivalChanged(p);
        return true;
      }
      case 'newyearSign': {
        if (newyearClosed) return fail(newyearClosed);
        const day = newYearSignDay(now);
        const reward = day >= 0 ? NEWYEAR_SIGN_REWARDS[day] : undefined;
        if (!reward) return fail('signEnded');
        if (ny.signDays.includes(day)) return fail('claimed');
        if (!this.applyFestivalReward(p, reward, now)) return fail('bagFull');
        ny.signDays.push(day);
        ny.signDays.sort((x, y) => x - y);
        touchActiveDay(meta, now);
        this.festivalChanged(p);
        return true;
      }
      case 'newyearFortune': {
        if (newyearClosed) return fail(newyearClosed);
        const day = newYearFortuneIndex(now);
        const fortune = day >= 0 ? NEWYEAR_FORTUNES[day] : undefined;
        if (!fortune) return fail('signEnded');
        if (ny.fortuneDays.includes(day)) return fail('claimed');
        if (!this.applyFestivalReward(p, fortune.reward, now)) return fail('bagFull');
        ny.fortuneDays.push(day);
        ny.fortuneDays.sort((x, y) => x - y);
        touchActiveDay(meta, now);
        this.festivalChanged(p);
        return true;
      }
      case 'newyearTask': {
        if (newyearClosed) return fail(newyearClosed);
        const task = a === undefined ? undefined : NEWYEAR_TASKS[a];
        if (a === undefined || !task) return fail('unavailable');
        if (ny.taskClaimed.includes(a)) return fail('claimed');
        if (!newYearTaskReady(ny, a)) return fail('notReady');
        if (!this.applyFestivalReward(p, { sparks: task.sparks }, now)) return fail('bagFull');
        ny.taskClaimed.push(a);
        ny.taskClaimed.sort((x, y) => x - y);
        this.festivalChanged(p);
        return true;
      }
      case 'newyearClaimAll': {
        if (newyearClosed) return fail(newyearClosed);
        const ready = newYearReadyTaskIndexes(ny);
        if (!ready.length) return fail(ny.taskClaimed.length >= NEWYEAR_TASKS.length ? 'claimed' : 'notReady');
        const sparks = newYearReadyTaskPoints(ny);
        if (!this.applyFestivalReward(p, { sparks }, now)) return fail('bagFull');
        ny.taskClaimed.push(...ready);
        ny.taskClaimed.sort((x, y) => x - y);
        this.festivalChanged(p);
        return true;
      }
      case 'newyearShop': {
        if (newyearClosed) return fail(newyearClosed);
        const item = a === undefined ? undefined : NEWYEAR_SHOP[a];
        if (a === undefined || !item) return fail('unavailable');
        if (item.unique && newYearShopOwned(ny, item.id)) return fail('claimed');
        if (ny.sparks < item.cost) return fail('notEnough');
        if (item.unlock) {
          ny.sparks -= item.cost;
          ny.shopBought.push(item.id);
          if (item.unlock === 'frame') {
            if (!meta.frames.includes('newyear')) meta.frames.push('newyear');
            meta.frame = 'newyear';
          } else if (item.unlock === 'title') {
            if (!meta.titles.includes('newyear')) meta.titles.push('newyear');
            meta.title = 'newyear';
          } else if (item.unlock === 'mount' && !meta.mounts.includes('newyear')) {
            meta.mounts.push('newyear');
          }
          this.festivalChanged(p, item.unlock === 'mount' ? undefined : () => this.broadcastStyle(p));
          return true;
        }
        const reward = item.reward ?? {};
        if (!this.applyFestivalReward(p, reward, now)) return fail('bagFull');
        ny.sparks -= item.cost;
        ny.shopBought.push(item.id);
        this.festivalChanged(p);
        return true;
      }
      case 'newyearWorld': {
        if (newyearClosed) return fail(newyearClosed);
        const tier = a === undefined ? undefined : NEWYEAR_WORLD_TIERS[a];
        if (a === undefined || !tier) return fail('unavailable');
        if (ny.worldClaimed.includes(a)) return fail('claimed');
        if (this.festivalWorldSparks < tier.need) return fail('notReady');
        if (!this.applyFestivalReward(p, tier.reward, now)) return fail('bagFull');
        ny.worldClaimed.push(a);
        this.festivalChanged(p);
        return true;
      }
      case 'selectFrame': {
        if (a === 0) meta.frame = null;
        else if (a === 1) {
          if (!frameUnlocked(meta, 'newyear')) return fail('notOwned');
          meta.frame = 'newyear';
        } else if (a === 2) {
          if (!frameUnlocked(meta, 'spring')) return fail('notOwned');
          meta.frame = 'spring';
        } else return fail('unavailable');
        this.checkpoint(p);
        this.sendQuests(p);
        this.broadcastStyle(p);
        return true;
      }
      case 'selectTitle': {
        if (a === 0) meta.title = null;
        else if (a === 1) {
          if (!meta.titles.includes('newyear')) return fail('notOwned');
          meta.title = 'newyear';
        } else if (a === 2) {
          if (!titleUnlocked(meta, 'river')) return fail('notOwned');
          meta.title = 'river';
        } else if (a === 3) {
          if (!titleUnlocked(meta, 'spring')) return fail('notOwned');
          meta.title = 'spring';
        } else if (a === 4) {
          if (!titleUnlocked(meta, 'springMaster')) return fail('notOwned');
          meta.title = 'springMaster';
        } else return fail('unavailable');
        this.checkpoint(p);
        this.sendQuests(p);
        this.broadcastStyle(p);
        return true;
      }
      case 'selectBack': {
        if (a === 0) meta.back = null;
        else if (a === 1) {
          if (!backUnlocked(meta, 'springLantern')) return fail('notOwned');
          meta.back = 'springLantern';
        } else return fail('unavailable');
        this.checkpoint(p);
        this.sendQuests(p);
        this.broadcastStyle(p);
        return true;
      }
      default:
        return fail('unavailable');
    }
  }

  // ---------- 春节「年兽闹春」 ----------

  private springNianMonster(): Monster | undefined {
    if (!this.spring) return undefined;
    return this.monstersById.get(this.spring.nianId);
  }

  private springError(p: Player, reason: SpringErrorReason): false {
    p.conn.send({ t: 'springError', reason });
    return false;
  }

  private springNotice(p: Player, text: string): void {
    if (p.disconnectedUntil === null) p.conn.send({ t: 'springNotice', text });
  }

  private inSpringTruce(x: number, z: number): boolean {
    if (this.spring) {
      const nian = this.springNianMonster();
      if (nian && !nian.dead && nian.inWorld && Math.hypot(x - nian.x, z - nian.z) <= SPRING_NIAN.truceRadius) return true;
    }
    if (this.springTruceCenter && this.clock < this.springTruceCenter.until) {
      return Math.hypot(x - this.springTruceCenter.x, z - this.springTruceCenter.z) <= SPRING_NIAN.truceRadius;
    }
    return false;
  }

  private springInField(p: Player): boolean {
    return Math.hypot(p.x - SPRING_ARENA.center.x, p.z - SPRING_ARENA.center.z) <= SPRING_NIAN.fieldRadius;
  }

  /** 年兽场地附近存活的在线玩家数，用于动态缩放生命与护盾。 */
  private springParticipantCount(): number {
    let count = 0;
    for (const p of this.players.values()) {
      if (p.dead || p.disconnectedUntil !== null) continue;
      if (this.springInField(p)) count++;
    }
    return count;
  }

  private springStaggerMs(run: SpringSessionRuntime): number {
    return SPRING_NIAN.staggerMs * (run.session.modifier === 'thickHide' ? SPRING_NIAN.thickHideStaggerFactor : 1);
  }

  /** 按参与人数缩放年兽生命与当前阶段护盾，保持当前血量/护盾比例。 */
  private springApplyScale(run: SpringSessionRuntime, nian: Monster, now: number, force = false): boolean {
    const count = this.springParticipantCount();
    const factor = springNianScaleFactor(Math.max(1, count));
    if (!force && factor === run.scaleFactor && count === run.participantCount) return false;
    const oldMaxHp = nian.maxHp;
    const oldMaxShield = run.maxShield;
    const hpRatio = oldMaxHp > 0 ? nian.hp / oldMaxHp : 1;
    const shieldRatio = oldMaxShield > 0 ? run.shield / oldMaxShield : 0;
    const oldGate = Math.ceil(oldMaxHp * SPRING_NIAN.phaseGates[run.phase - 1]);
    const oldHp = nian.hp;
    const shieldMult = run.session.modifier === 'thickHide' ? 1.25 : 1;
    const newMaxHp = Math.max(1, Math.round(SPRING_NIAN.maxHp * factor));
    const newMaxShield = Math.max(1, Math.round(SPRING_NIAN.shields[run.phase - 1] * shieldMult * factor));
    let newHp = Math.max(1, Math.min(newMaxHp, Math.round(hpRatio * newMaxHp)));
    const newGate = Math.ceil(newMaxHp * SPRING_NIAN.phaseGates[run.phase - 1]);
    if (run.shield > 0 && oldHp >= oldGate) newHp = Math.max(newHp, Math.min(newMaxHp, newGate));
    const newShield = run.shield > 0 ? Math.max(1, Math.min(newMaxShield, Math.round(shieldRatio * newMaxShield))) : 0;
    const changedFactor = factor !== run.scaleFactor;
    run.participantCount = count;
    run.scaleFactor = factor;
    run.maxShield = newMaxShield;
    run.shield = newShield;
    nian.maxHp = newMaxHp;
    nian.hp = Math.min(newMaxHp, Math.max(1, newHp));
    if (changedFactor || force) {
      this.broadcastSpringEvent(now, true);
    }
    return changedFactor;
  }

  /** 年兽单次受击上限与阶段护盾门槛：护盾未破时生命不会低于当前阶段门槛。 */
  private springNianIncomingDamage(nian: Monster, amount: number, now: number): number {
    const run = this.spring;
    if (!run || run.nianId !== nian.id || amount <= 0) return amount;
    if (run.finaleUntil > now) return 0;
    const cap = Math.max(1, Math.round(nian.maxHp * SPRING_NIAN.maxHitRatio));
    amount = Math.min(amount, cap);
    if (run.shield > 0) {
      const gate = Math.ceil(nian.maxHp * SPRING_NIAN.phaseGates[run.phase - 1]);
      amount = Math.min(amount, Math.max(0, nian.hp - gate));
    }
    return amount;
  }

  /** 年兽扣血后立刻检查阶段门槛、元宵灯阵与残血逃跑，避免同一 tick 多段伤害跳过机制。 */
  private afterSpringNianDamage(nian: Monster, now: number): void {
    const run = this.spring;
    if (!run || run.nianId !== nian.id || nian.dead || nian.hp <= 0) return;
    if (run.phase === 1 && run.shield === 0 && nian.hp <= nian.maxHp * SPRING_NIAN.phaseGates[0]) {
      this.enterSpringPhase(run, 2, now);
      return;
    }
    if (run.phase === 2 && run.shield === 0 && nian.hp <= nian.maxHp * SPRING_NIAN.phaseGates[1]) {
      this.enterSpringPhase(run, 3, now);
      return;
    }
    if (run.phase === 3 && run.shield === 0 && nian.hp <= nian.maxHp * SPRING_NIAN.phaseGates[2]) {
      this.maybeStartSpringEscape(run, nian, now);
    }
  }

  private maybeStartSpringEscape(run: SpringSessionRuntime, nian: Monster, now: number): void {
    if (run.escaping || run.finaleUntil > 0) return;
    run.swallowEndsAt = 0;
    run.chargeCast = null;
    run.groundCasts.length = 0;
    if (run.session.kind === 'lantern') {
      run.finaleUntil = now + SPRING_NIAN.lanternFinaleMs;
      this.announceSystem('「年兽闹春」元宵灯阵开启！点亮四盏长明灯，以烟花终结年兽！');
      this.sendSpringFx('finale', nian.x, nian.z, { durationMs: SPRING_NIAN.lanternFinaleMs, radius: SPRING_ARENA.radius, text: '元宵灯阵！点亮四盏长明灯' });
      this.broadcastSpringEvent(now, true);
      return;
    }
    run.escaping = true;
    run.escapeEndsAt = now + SPRING_NIAN.escapeMs;
    this.announceSystem('年兽残血欲逃！快用爆竹拖住它，在逃出年关前击退！');
    this.sendSpringFx('swallow', nian.x, nian.z, { text: '年兽要逃了！' });
    this.broadcastSpringEvent(now, true);
  }

  /** 驱年榜只保留当期前 20 名，按角色历史最高贡献排序。 */
  private springLeaderboardEntries(): SpringLeaderboardEntry[] {
    return [...this.springLeaderboard.values()]
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, 20);
  }

  private sendSpringBoard(p: Player): void {
    if (p.disconnectedUntil !== null) return;
    p.conn.send({ t: 'springBoard', entries: this.springLeaderboardEntries() });
  }

  private broadcastSpringBoard(): void {
    const entries = this.springLeaderboardEntries();
    this.messages.broadcastAll({ t: 'springBoard', entries });
  }

  /** 从存档恢复当期驱年榜；换年时清空。 */
  restoreSpringLeaderboard(year: number, entries: readonly SpringLeaderboardEntry[]): void {
    this.springLeaderboardYear = year;
    this.springLeaderboard.clear();
    for (const entry of entries.slice(0, 20)) {
      if (!Number.isSafeInteger(entry.characterId) || entry.characterId <= 0 || typeof entry.name !== 'string' || entry.score <= 0) continue;
      this.springLeaderboard.set(entry.characterId, { characterId: entry.characterId, name: entry.name, score: Math.round(entry.score) });
    }
  }

  private updateSpringLeaderboard(year: number, eligible: readonly { p: Player; score: number }[]): void {
    if (this.springLeaderboardYear !== year) {
      this.springLeaderboardYear = year;
      this.springLeaderboard.clear();
    }
    let changed = false;
    for (const { p, score } of eligible) {
      const value = Math.round(score);
      const previous = this.springLeaderboard.get(p.characterId);
      if (!previous || value > previous.score) {
        this.springLeaderboard.set(p.characterId, { characterId: p.characterId, name: p.name, score: value });
        changed = true;
      }
    }
    if (!changed) return;
    const entries = this.springLeaderboardEntries();
    this.springLeaderboard.clear();
    for (const entry of entries) this.springLeaderboard.set(entry.characterId, entry);
    this.persistence?.springLeaderboard?.(year, entries);
    this.broadcastSpringBoard();
  }

  private refreshSpringClock(p: Player, wall: number): boolean {
    const changed = refreshSpringState(p.quests.spring, wall);
    const active = springBuffActive(p.quests.spring, wall);
    if (p.springBuffActive !== active) {
      p.springBuffActive = active;
      this.refreshAttributes(p);
    }
    if (changed) p.questUpdatePending = true;
    return changed;
  }

  private saveSpringQuest(p: Player): void {
    p.questUpdatePending = true;
    this.sendQuests(p);
    this.checkpoint(p);
  }

  private springSelfView(p: Player, wall: number): SpringSelfView {
    const active = this.spring !== null;
    return {
      charges: p.springCharges,
      maxCharges: SPRING_CRACKER.maxCharges,
      nextChargeInMs: p.springCharges < SPRING_CRACKER.maxCharges && p.springNextChargeAt > 0
        ? Math.max(0, p.springNextChargeAt - this.clock) : 0,
      carryingWick: p.springWick,
      buffRemainingMs: Math.max(0, p.quests.spring.buffUntil - wall),
      inArena: active && this.springInField(p),
    };
  }

  private pushSpringSelf(p: Player, wall = this.wallClock(), force = false): void {
    if (p.disconnectedUntil !== null) return;
    const self = this.springSelfView(p, wall);
    const key = `${self.charges}|${self.carryingWick ? 1 : 0}|${self.buffRemainingMs > 0 ? 1 : 0}|${self.inArena ? 1 : 0}`;
    if (!force && key === p.springSelfKey) return;
    p.springSelfKey = key;
    p.conn.send({ t: 'springSelf', self });
  }

  private springEventView(now: number): SpringEventView {
    const run = this.spring;
    const nian = this.springNianMonster();
    if (!run || !nian || nian.dead) {
      return {
        active: false, kind: null, modifier: null, nianId: null, nianX: 0, nianZ: 0, hp: 0, maxHp: 0, shield: 0, maxShield: 0,
        phase: 1, lanterns: [true, true, true, true], wicks: [], bags: [], su: [], participants: 0, scalePct: 100,
        endsInMs: 0, staggerInMs: 0, swallowInMs: 0, escaping: false, escapeInMs: 0, finaleInMs: 0,
      };
    }
    const su = [...run.suIds].flatMap((suId) => {
      const monster = this.monstersById.get(suId);
      const state = run.suStates.get(suId);
      if (!monster || monster.dead || !monster.inWorld) return [];
      return [{
        id: suId, x: Math.round(monster.x * 10) / 10, z: Math.round(monster.z * 10) / 10,
        carrying: state?.carrying === true, thief: state?.thief === true || monster.eventVariant === 'thief',
      }];
    });
    return {
      active: true,
      kind: run.session.kind,
      modifier: run.session.modifier,
      nianId: nian.id,
      nianX: Math.round(nian.x * 10) / 10,
      nianZ: Math.round(nian.z * 10) / 10,
      hp: nian.hp,
      maxHp: nian.maxHp,
      shield: run.shield,
      maxShield: run.maxShield,
      phase: run.phase,
      lanterns: [...run.lanterns],
      wicks: run.wicks.filter((wick) => wick.appearAt <= now).map((wick) => ({ id: wick.id, x: Math.round(wick.x * 10) / 10, z: Math.round(wick.z * 10) / 10 })),
      bags: run.bags.filter((bag) => bag.expireAt > now).map((bag) => ({ id: bag.id, x: Math.round(bag.x * 10) / 10, z: Math.round(bag.z * 10) / 10 })),
      su,
      participants: run.participantCount,
      scalePct: Math.round(run.scaleFactor * 100),
      endsInMs: Math.max(0, run.nowEnd - now),
      staggerInMs: Math.max(0, run.staggerUntil - now),
      swallowInMs: Math.max(0, run.swallowEndsAt - now),
      escaping: run.escaping,
      escapeInMs: run.escaping ? Math.max(0, run.escapeEndsAt - now) : 0,
      finaleInMs: run.finaleUntil > now ? run.finaleUntil - now : 0,
    };
  }

  private broadcastSpringEvent(now: number, force = false): void {
    const run = this.spring;
    if (!run) {
      if (force) this.messages.broadcastAll({ t: 'springEvent', event: this.springEventView(now) });
      return;
    }
    if (!force && now < run.lastBroadcastAt + 500) return;
    run.lastBroadcastAt = now;
    const event = this.springEventView(now);
    for (const p of this.players.values()) {
      if (p.disconnectedUntil !== null) continue;
      if (force || Math.hypot(p.x - SPRING_ARENA.center.x, p.z - SPRING_ARENA.center.z) <= SPRING_NIAN.arenaVisibleRadius + 60) {
        p.conn.send({ t: 'springEvent', event });
      }
    }
  }

  private sendSpringFx(kind: SpringFxKind, x: number, z: number, extra: Partial<SpringFxMessage> = {}): void {
    const fx: SpringFxMessage = { kind, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, ...extra };
    for (const p of this.players.values()) {
      if (p.disconnectedUntil !== null) continue;
      if (Math.hypot(p.x - x, p.z - z) <= 100) p.conn.send({ t: 'springFx', fx });
    }
  }

  private addSpringContribution(playerId: number, field: keyof Omit<SpringContributionRecord, 'lastAt'>, amount: number, now: number): void {
    const run = this.spring;
    if (!run || amount <= 0) return;
    if (!run.contributions.has(playerId)) {
      run.contributions.set(playerId, { damage: 0, shield: 0, swallow: 0, su: 0, wick: 0, relight: 0, taken: 0, pillar: 0, bag: 0, roleBonus: 0, lastAt: now });
    }
    const record = run.contributions.get(playerId)!;
    record[field] += amount;
    record.lastAt = now;
  }

  private springContributionScore(record: SpringContributionRecord): number {
    const c = SPRING_CONTRIBUTION;
    return record.damage * c.damage + record.shield * c.shieldBreakPoint + record.swallow * c.swallowInterrupt +
      record.su * c.suKill + record.wick * c.wickPickup + record.relight * c.relightLantern +
      record.pillar * c.pillarLure + record.bag * c.bagPickup + record.roleBonus +
      Math.min(record.taken * c.takenFactor, c.takenCap);
  }

  private springBuffMinutes(p: Player, minutes: number, wall: number, force = false): void {
    const state = p.quests.spring;
    const until = wall + minutes * 60_000;
    if (until > state.buffUntil) state.buffUntil = until;
    if (!p.springBuffActive) {
      p.springBuffActive = true;
      this.refreshAttributes(p);
    }
    p.questUpdatePending = true;
    this.pushSpringSelf(p, wall, force);
  }

  private grantSpringReward(p: Player, currency: number, gold: number, items: readonly { id: ItemId; count: number }[], done?: () => void): void {
    const state = p.quests.spring;
    if (currency > 0) state.currency = Math.min(10_000_000, state.currency + currency);
    if (gold > 0 || items.length) {
      const bag = { gold: p.bag.gold + gold, slots: cloneSlots(p.bag.slots) };
      let fits = true;
      for (const entry of items) {
        if (putInBag(bag, entry.id, entry.count) !== entry.count) { fits = false; break; }
      }
      if (fits) p.bag = bag;
      else {
        this.platforms.systemMail(p.characterId, p.name, '「年兽闹春」奖励（背包已满，自动转为邮件）', gold,
          items.map((entry) => ({ item: entry.id, count: entry.count })));
      }
    }
    p.questUpdatePending = true;
    this.commitInventory(p, done);
  }

  private createSpringMonster(kind: 'nian' | 'su', x: number, z: number, now: number, variant?: 'thief'): Monster {
    const id = this.nextId++;
    const isNian = kind === 'nian';
    const monster: Monster = {
      kind: 'monster', eventKind: kind, ...(variant ? { eventVariant: variant } : {}), id,
      name: isNian ? SPRING_NIAN.name : variant === 'thief' ? '盗火祟' : SPRING_SU.name,
      monsterKind: isNian ? 'bull' : 'slime',
      level: isNian ? SPRING_NIAN.level : SPRING_SU.level,
      x, z, homeX: x, homeZ: z, path: null, pathIndex: 0,
      maxHp: isNian ? SPRING_NIAN.maxHp : SPRING_SU.maxHp,
      hp: isNian ? SPRING_NIAN.maxHp : SPRING_SU.maxHp,
      attackDamage: isNian ? SPRING_NIAN.attackDamage : SPRING_SU.attackDamage,
      attackIntervalMs: isNian ? SPRING_NIAN.attackIntervalMs : SPRING_SU.attackIntervalMs,
      moveSpeed: isNian ? SPRING_NIAN.moveSpeed : SPRING_SU.speed,
      aggroRadius: isNian ? 46 : 24,
      stopDistance: isNian ? 3.2 : 1.6,
      combatRadius: isNian ? SPRING_NIAN.combatRadius : 0.5,
      separationRadius: isNian ? 2.6 : 0.4,
      habitat: null, contributions: new Map(), bossCast: null,
      threat: new Map(), lastAttacked: new Map(), threatSwitchAt: 0, tauntUntil: 0, tauntBy: null,
      nextBossSkillAt: 0, nextBossSkill: 'breath',
      moving: false, dead: false, targetId: 0, nextAttackAt: 0, attackStep: 0, respawnAt: 0,
      ai: 'idle', inWorld: true, nextThinkAt: Infinity, nextPathAt: Infinity,
      chaseX: x, chaseZ: z, hideAt: 0,
    };
    this.monsters.push(monster);
    this.monstersById.set(id, monster);
    this.entities.set(id, monster);
    this.monsterHomes.add(id, x, z);
    this.view.addToView(monster);
    if (isNian) void now;
    return monster;
  }

  private removeSpringMonster(m: Monster): void {
    if (m.inWorld) this.removeFromView(m, false);
    m.inWorld = false;
    this.monsterHomes.remove(m.id);
    this.entities.delete(m.id);
    this.monstersById.delete(m.id);
    this.forgetThreat(m.id);
    const index = this.monsters.indexOf(m);
    if (index >= 0) this.monsters.splice(index, 1);
  }

  private startSpringSession(session: SpringNianSession, wall: number, now: number): void {
    const remaining = Math.max(1000, session.end - wall);
    const center = SPRING_ARENA.center;
    const modifier = session.modifier;
    const shieldMult = modifier === 'thickHide' ? 1.25 : 1;
    const participants = this.springParticipantCount();
    const scaleFactor = springNianScaleFactor(Math.max(1, participants));
    const nian = this.createSpringMonster('nian', center.x, center.z, now);
    nian.maxHp = Math.max(1, Math.round(SPRING_NIAN.maxHp * scaleFactor));
    nian.hp = nian.maxHp;
    const maxShield = Math.max(1, Math.round(SPRING_NIAN.shields[0] * shieldMult * scaleFactor));
    this.spring = {
      key: `${session.date}:${session.kind}`, session, nowStart: now, nowEnd: now + remaining, nianId: nian.id,
      phase: 1, shield: maxShield, maxShield,
      staggerUntil: 0, swallowNextAt: now + SPRING_NIAN.swallowFirstMs, swallowEndsAt: 0,
      groundNextAt: now + SPRING_NIAN.groundFirstMs,
      chargeNextAt: now + SPRING_NIAN.chargeFirstMs,
      escaping: false, escapeEndsAt: 0, escapeSlowUntil: 0,
      lanterns: [true, true, true, true], wicks: [], bags: [], bagSeq: 1,
      suIds: new Set(), suStates: new Map(), nextSuWaveAt: now,
      groundCasts: [], chargeCast: null, contributions: new Map(), settled: false, lastEventKey: '', lastBroadcastAt: 0,
      finaleUntil: 0, lastAllLanternBonusAt: -SPRING_CONTRIBUTION.allLanternsCooldownMs, lastSwallowInterrupter: 0, swallowInterruptStreak: 0,
      nextScaleAt: now + SPRING_NIAN.scaleIntervalMs, participantCount: participants, scaleFactor,
    };
    const label = session.kind === 'eve' ? '守岁驱年场' : session.kind === 'lantern' ? '元宵收官场' : '年兽闹春';
    const modifierText = modifier ? `今夜特性：${SPRING_NIAN_MODIFIERS[modifier].name}。` : '';
    this.announceSystem(`「${SPRING_EVENT_NAME}」${label}开始！年兽现身迎炬门外，${modifierText}全服勇士快去守灯驱年。`);
    this.sendSpringFx('swallow', center.x, center.z, { text: '年兽现身' });
    this.broadcastSpringEvent(now, true);
    for (const p of this.players.values()) {
      p.springCharges = 0;
      p.springNextChargeAt = 0;
      p.springWick = false;
      this.pushSpringSelf(p, wall, true);
    }
  }

  private cleanupSpringMonsters(run: SpringSessionRuntime): void {
    for (const m of [...this.monsters]) if (m.eventKind) this.removeSpringMonster(m);
    run.suIds.clear();
    run.suStates.clear();
  }

  private finishSpringSession(success: boolean, now: number, wall: number): void {
    const run = this.spring;
    if (!run || run.settled) return;
    run.settled = true;
    this.springFinishedKey = run.key;
    const nian = this.springNianMonster();
    const center = nian ? { x: nian.x, z: nian.z } : { ...SPRING_ARENA.center };
    this.springTruceCenter = { x: center.x, z: center.z, until: now + SPRING_NIAN.truceAfterMs };
    this.sendSpringFx(success ? 'nianDefeat' : 'nianEscape', center.x, center.z);
    const rewards = SPRING_NIAN_REWARDS;
    const eligible: { p: Player; score: number }[] = [];
    for (const [playerId, record] of run.contributions) {
      if (now - record.lastAt > SPRING_CONTRIBUTION.windowMs) continue;
      const score = this.springContributionScore(record);
      if (score < SPRING_CONTRIBUTION.threshold) continue;
      const p = this.players.get(playerId);
      if (!p) continue;
      eligible.push({ p, score });
    }
    eligible.sort((a, b) => b.score - a.score);
    const base = success ? rewards.success : rewards.escape;
    const topIds = new Set(eligible.slice(0, rewards.top.count).map((entry) => entry.p.id));
    const partyCounts = new Map<number, number>();
    for (const { p } of eligible) {
      const party = this.parties.partyOf(p.characterId);
      if (party) partyCounts.set(party.id, (partyCounts.get(party.id) ?? 0) + 1);
    }
    for (const { p, score } of eligible) {
      const record = run.contributions.get(p.id);
      const isTop = success && topIds.has(p.id);
      const partyId = this.parties.partyOf(p.characterId)?.id;
      const partyBonus = partyId !== undefined && (partyCounts.get(partyId) ?? 0) >= 2 ? rewards.partyBonus : 0;
      const noDamageBonus = success && record?.taken === 0 ? rewards.noDamageBonus : 0;
      const lanternBonus = success && run.session.kind === 'lantern' ? rewards.lanternBonus : 0;
      const currency = base.currency + (success ? rewards.greatVictoryBonus : 0) + (isTop ? rewards.top.currency : 0) +
        partyBonus + noDamageBonus + lanternBonus;
      const items: { id: ItemId; count: number }[] = isTop
        ? [{ id: 'refined_iron', count: rewards.top.refinedIron }] : [];
      if (success) this.springBuffMinutes(p, rewards.buffMinutes, wall, true);
      // 先结算经验并让奖励事务回调发布升级，避免升级后的等级/属性停留在旧值。
      this.addXp(p, base.xp);
      this.grantSpringReward(p, currency, base.gold, items, () => {
        this.publishLevel(p);
        this.sendProgression(p);
      });
      if (!success) this.pushSpringSelf(p, wall, true);
      const extras = [
        isTop ? '精铁矿 ×2' : '',
        partyBonus ? `组队 +${partyBonus} 年货` : '',
        noDamageBonus ? `无伤 +${noDamageBonus} 年货` : '',
        lanternBonus ? `元宵 +${lanternBonus} 年货` : '',
      ].filter(Boolean);
      this.springNotice(p, `${success ? '驱年大捷' : '年兽遁走'}！贡献 ${Math.round(score)}，获得年货 ${currency}、金币 ${base.gold}、经验 ${base.xp}${extras.length ? `、${extras.join('、')}` : ''}。`);
    }
    const year = springFestivalAt(wall)?.year ?? this.springLeaderboardYear;
    if (year > 0 && eligible.length) this.updateSpringLeaderboard(year, eligible);
    if (success) {
      const topText = eligible.slice(0, rewards.top.count).map((entry) => `${entry.p.name}（${Math.round(entry.score)}）`).join('、');
      this.announceSystem(`「${SPRING_EVENT_NAME}」驱年大捷！年兽被全服勇士击退，${eligible.length ? `共有 ${eligible.length} 位玩家达标领奖。` : '城门重归安宁。'}${topText ? ` 贡献前三：${topText}。` : ''}`);
    } else {
      this.announceSystem(`「${SPRING_EVENT_NAME}」年兽遁走，今夜守岁暂歇；明晚再来。`);
    }
    this.broadcastSpringEvent(now, true);
    this.cleanupSpringMonsters(run);
    this.spring = null;
    for (const p of this.players.values()) {
      p.springCharges = 0;
      p.springNextChargeAt = 0;
      p.springWick = false;
      p.springSelfKey = '';
      this.pushSpringSelf(p, wall, true);
    }
  }

  private enterSpringPhase(run: SpringSessionRuntime, phase: 2 | 3, now: number): void {
    run.phase = phase;
    const modifier = run.session.modifier;
    const maxShield = Math.max(1, Math.round(SPRING_NIAN.shields[phase - 1] * (modifier === 'thickHide' ? 1.25 : 1) * run.scaleFactor));
    run.maxShield = maxShield;
    run.shield = maxShield;
    run.staggerUntil = 0;
    run.nextSuWaveAt = now;
    if (phase === 2) run.chargeNextAt = now + 2500;
    run.groundNextAt = Math.min(run.groundNextAt, now + 2000);
    this.sendSpringFx('shieldBreak', SPRING_ARENA.center.x, SPRING_ARENA.center.z, { text: phase === 2 ? '年兽怒吼，祟潮将至！' : '年兽狂暴，准备冲撞！' });
    this.broadcastSpringEvent(now, true);
  }

  private spawnSpringSuWave(run: SpringSessionRuntime, now: number): void {
    const modifier = run.session.modifier;
    const count = (run.phase === 2 ? SPRING_SU.phase2Wave : SPRING_SU.phase3Wave) + (modifier === 'manySu' ? 1 : 0);
    for (let i = 0; i < count && run.suIds.size < SPRING_SU.maxAlive; i++) {
      let x: number = SPRING_ARENA.center.x, z: number = SPRING_ARENA.center.z;
      for (let attempt = 0; attempt < 10; attempt++) {
        const angle = (this.springWickSeq * 1.7 + i * 0.9 + attempt * 0.6) % (Math.PI * 2);
        const radius = 6 + ((i + attempt) % 4) * 2;
        const cx = SPRING_ARENA.center.x + Math.cos(angle) * radius;
        const cz = SPRING_ARENA.center.z + Math.sin(angle) * radius;
        if (isWalkable(this.map, cx, cz)) { x = cx; z = cz; break; }
      }
      const thief = modifier === 'manySu' && i === 0;
      const su = this.createSpringMonster('su', x, z, now, thief ? 'thief' : undefined);
      run.suIds.add(su.id);
      if (thief) run.suStates.set(su.id, { lantern: -1, carrying: false, channelUntil: 0, fleeStart: 0, nextAttackAt: 0, thief: true });
    }
    run.nextSuWaveAt = now + (run.phase === 3 ? SPRING_SU.phase3WaveIntervalMs : SPRING_SU.phase2WaveIntervalMs);
  }

  private springMoveToward(m: Monster, tx: number, tz: number, speed: number, maxCenterDistance?: number): boolean {
    const dx = tx - m.x, dz = tz - m.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.01) { m.moving = false; return false; }
    const step = Math.min(distance, speed * DT);
    let nx = m.x + dx / distance * step, nz = m.z + dz / distance * step;
    if (maxCenterDistance !== undefined) {
      const cx = nx - SPRING_ARENA.center.x, cz = nz - SPRING_ARENA.center.z;
      const d = Math.hypot(cx, cz);
      if (d > maxCenterDistance) { nx = SPRING_ARENA.center.x + cx / d * maxCenterDistance; nz = SPRING_ARENA.center.z + cz / d * maxCenterDistance; }
    }
    if (!isWalkable(this.map, nx, nz)) { m.moving = false; return false; }
    m.x = nx; m.z = nz; m.moving = true;
    this.view.afterMove(m);
    return true;
  }

  private springCompleteSwallow(run: SpringSessionRuntime, nian: Monster, now: number): void {
    const heal = Math.min(nian.maxHp - nian.hp, Math.round(nian.maxHp * SPRING_NIAN.swallowHealRatio));
    if (heal > 0) {
      nian.hp += heal;
      this.messages.broadcastNear(nian.id, { t: 'heal', id: nian.id, amount: heal });
    }
    for (const p of this.players.values()) {
      if (p.dead || Math.hypot(p.x - nian.x, p.z - nian.z) > 9) continue;
      const dx = p.x - nian.x, dz = p.z - nian.z, d = Math.hypot(dx, dz) || 1;
      const nx = p.x + dx / d * SPRING_NIAN.swallowKnockback, nz = p.z + dz / d * SPRING_NIAN.swallowKnockback;
      if (isWalkable(this.map, nx, nz)) { p.x = nx; p.z = nz; p.path = null; p.moving = false; this.view.afterMove(p); }
    }
    run.swallowEndsAt = 0;
    run.lastSwallowInterrupter = 0;
    run.swallowInterruptStreak = 0;
    if (run.session.modifier === 'greedy') {
      // 贪食吞福后吐出福袋，玩家可抢回补充爆竹并获得额外贡献。
      const angle = (run.bagSeq * 1.9) % (Math.PI * 2);
      let bx = nian.x + Math.cos(angle) * 3.5, bz = nian.z + Math.sin(angle) * 3.5;
      if (!isWalkable(this.map, bx, bz)) { bx = nian.x; bz = nian.z; }
      run.bags.push({ id: run.bagSeq++, x: bx, z: bz, expireAt: now + SPRING_NIAN.bagLifetimeMs });
      this.sendSpringFx('bag', bx, bz, { text: '贪食吐出福袋！' });
    }
    this.broadcastSpringEvent(now, true);
  }

  private resolveSpringCharge(run: SpringSessionRuntime, nian: Monster, now: number): void {
    const cast = run.chargeCast;
    run.chargeCast = null;
    if (!cast) return;
    const dx = cast.toX - cast.fromX, dz = cast.toZ - cast.fromZ;
    const lengthSq = dx * dx + dz * dz || 1;
    if (cast.pillar >= 0) {
      const pillar = SPRING_PILLARS[cast.pillar]!;
      const dirX = dx / Math.sqrt(lengthSq), dirZ = dz / Math.sqrt(lengthSq);
      for (let back = 1.5; back <= 3; back += 0.5) {
        const nx = pillar.x - dirX * back, nz = pillar.z - dirZ * back;
        if (isWalkable(this.map, nx, nz)) { nian.x = nx; nian.z = nz; break; }
      }
      nian.stunnedUntil = now + SPRING_NIAN.pillarStunMs;
      if (run.shield > 0) {
        run.shield = Math.max(0, run.shield - SPRING_NIAN.pillarShieldLoss);
        if (run.shield === 0) {
          run.staggerUntil = now + this.springStaggerMs(run);
          this.sendSpringFx('shieldBreak', nian.x, nian.z, { text: '年兽撞柱破盾，硬直！' });
        }
      } else {
        const loss = this.springNianIncomingDamage(nian, SPRING_NIAN.pillarHpLoss, now);
        nian.hp = Math.max(0, nian.hp - loss);
        if (nian.hp === 0) {
          this.sendSpringFx('pillar', pillar.x, pillar.z, { text: '年兽撞上铜柱！' });
          this.kill(nian, nian, now);
          return;
        }
        this.afterSpringNianDamage(nian, now);
        if (!this.spring) return;
      }
      if (cast.luredBy > 0) {
        this.addSpringContribution(cast.luredBy, 'pillar', 1, now);
        const lurer = this.players.get(cast.luredBy);
        if (lurer) this.springNotice(lurer, `引撞铜柱成功！贡献 +${SPRING_CONTRIBUTION.pillarLure}。`);
      }
      this.sendSpringFx('pillar', pillar.x, pillar.z, { text: '年兽撞上铜柱，眩晕 4 秒！' });
    } else {
      for (const p of this.players.values()) {
        if (p.dead) continue;
        const px = p.x - cast.fromX, pz = p.z - cast.fromZ;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / lengthSq));
        const cx = cast.fromX + dx * t, cz = cast.fromZ + dz * t;
        if (Math.hypot(p.x - cx, p.z - cz) <= SPRING_NIAN.chargeHalfWidth) {
          this.dealDamage(nian, p, SPRING_NIAN.chargeDamage, now, undefined, {}, 'ground');
        }
      }
      const endX = cast.toX, endZ = cast.toZ;
      if (isWalkable(this.map, endX, endZ)) { nian.x = endX; nian.z = endZ; }
    }
    this.view.afterMove(nian);
    this.broadcastSpringEvent(now, true);
  }

  private tickSpringNian(run: SpringSessionRuntime, nian: Monster, now: number): void {
    const modifier = run.session.modifier;
    if (run.phase === 1 && run.shield === 0 && nian.hp <= nian.maxHp * SPRING_NIAN.phaseGates[0]) this.enterSpringPhase(run, 2, now);
    else if (run.phase === 2 && run.shield === 0 && nian.hp <= nian.maxHp * SPRING_NIAN.phaseGates[1]) this.enterSpringPhase(run, 3, now);
    if (!run.escaping && run.finaleUntil <= 0 && nian.hp > 0 && nian.hp <= nian.maxHp * SPRING_NIAN.escapeThreshold) {
      this.maybeStartSpringEscape(run, nian, now);
    }
    if (run.finaleUntil > 0) {
      if (run.lanterns.every(Boolean)) {
        run.finaleUntil = 0;
        this.sendSpringFx('firework', SPRING_ARENA.center.x, SPRING_ARENA.center.z, { text: '元宵烟花终结！' });
        this.announceSystem('「年兽闹春」元宵灯阵全亮，烟花齐放，年兽伏诛！');
        this.kill(nian, nian, now);
        return;
      }
      if (now >= run.finaleUntil) {
        run.finaleUntil = 0;
        run.escaping = true;
        run.escapeEndsAt = now + SPRING_NIAN.escapeMs;
        this.announceSystem('灯阵未成，年兽趁机欲逃！快用爆竹拖住它！');
        this.sendSpringFx('swallow', nian.x, nian.z, { text: '年兽要逃了！' });
        this.broadcastSpringEvent(now, true);
      } else {
        nian.moving = false;
        return;
      }
    }
    // 结算已经落地的震地红圈。
    for (let i = run.groundCasts.length - 1; i >= 0; i--) {
      const cast = run.groundCasts[i]!;
      if (now < cast.resolveAt) continue;
      run.groundCasts.splice(i, 1);
      for (const p of this.players.values()) {
        if (p.dead) continue;
        if (Math.hypot(p.x - cast.x, p.z - cast.z) <= cast.radius) this.dealDamage(nian, p, cast.damage, now, undefined, {}, 'ground');
      }
    }
    if (run.chargeCast && now >= run.chargeCast.resolveAt) {
      this.resolveSpringCharge(run, nian, now);
      // 撞柱可能直接击杀年兽并结束场次，不能继续执行后续年兽 AI。
      if (!this.spring || this.spring !== run || run.settled || nian.dead) return;
    }

    if (run.escaping) {
      const cx = nian.x - SPRING_ARENA.center.x, cz = nian.z - SPRING_ARENA.center.z;
      const d = Math.hypot(cx, cz) || 1;
      const slow = now < run.escapeSlowUntil ? SPRING_NIAN.escapeSlowFactor : 1;
      const nextX = nian.x + cx / d * SPRING_NIAN.moveSpeed * 0.56 * slow * DT;
      const nextZ = nian.z + cz / d * SPRING_NIAN.moveSpeed * 0.56 * slow * DT;
      if (isWalkable(this.map, nextX, nextZ)) { nian.x = nextX; nian.z = nextZ; nian.moving = true; this.view.afterMove(nian); }
      else nian.moving = false;
      const dist = Math.hypot(nian.x - SPRING_ARENA.center.x, nian.z - SPRING_ARENA.center.z);
      if (dist >= SPRING_ARENA.radius + 14 || now >= run.escapeEndsAt) {
        this.finishSpringSession(false, now, this.wallClock());
      }
      return;
    }
    if ((nian.stunnedUntil ?? 0) > now || now < run.staggerUntil) {
      nian.moving = false;
      return;
    }
    if (run.swallowEndsAt > 0) {
      nian.moving = false;
      if (now >= run.swallowEndsAt) this.springCompleteSwallow(run, nian, now);
      return;
    }
    if (run.chargeCast) { nian.moving = false; return; }
    if (now >= run.swallowNextAt) {
      run.swallowEndsAt = now + SPRING_NIAN.swallowCastMs;
      const interval = (run.phase === 3 ? SPRING_NIAN.swallowIntervalP3Ms : SPRING_NIAN.swallowIntervalMs) * (modifier === 'greedy' ? 0.75 : 1);
      run.swallowNextAt = now + interval;
      this.sendSpringFx('swallow', nian.x, nian.z, { durationMs: SPRING_NIAN.swallowCastMs, radius: 9 });
      this.broadcastSpringEvent(now, true);
      return;
    }
    if (now >= run.groundNextAt) {
      run.groundNextAt = now + SPRING_NIAN.groundIntervalMs;
      const candidates = [...this.players.values()].filter((p) => !p.dead && Math.hypot(p.x - nian.x, p.z - nian.z) <= 12);
      for (let i = 0; i < Math.min(SPRING_NIAN.groundTargets, candidates.length); i++) {
        const index = randomInt(candidates.length);
        const target = candidates.splice(index, 1)[0]!;
        run.groundCasts.push({ x: target.x, z: target.z, radius: SPRING_NIAN.groundRadius, resolveAt: now + SPRING_NIAN.groundTelegraphMs, damage: SPRING_NIAN.groundDamage });
        this.sendSpringFx('ground', target.x, target.z, { durationMs: SPRING_NIAN.groundTelegraphMs, radius: SPRING_NIAN.groundRadius, text: '震地践踏' });
      }
    }
    if (run.phase >= 2 && now >= run.chargeNextAt) {
      run.chargeNextAt = now + SPRING_NIAN.chargeIntervalMs;
      const candidates = [...this.players.values()].filter((p) => !p.dead && Math.hypot(p.x - nian.x, p.z - nian.z) <= SPRING_NIAN.chargeRange && Math.hypot(p.x - nian.x, p.z - nian.z) >= 6);
      if (candidates.length) {
        const target = candidates[randomInt(candidates.length)]!;
        const dx = target.x - nian.x, dz = target.z - nian.z;
        const dist = Math.hypot(dx, dz) || 1;
        const ux = dx / dist, uz = dz / dist;
        const length = Math.min(SPRING_NIAN.chargeRange, Math.max(8, dist));
        let toX = nian.x + ux * length, toZ = nian.z + uz * length;
        let pillar = -1;
        for (const candidate of SPRING_PILLARS) {
          const px = candidate.x - nian.x, pz = candidate.z - nian.z;
          const t = px * ux + pz * uz;
          if (t <= 0 || t > length) continue;
          const cx = nian.x + ux * t, cz = nian.z + uz * t;
          if (Math.hypot(candidate.x - cx, candidate.z - cz) <= 2.2) { pillar = candidate.index; toX = cx; toZ = cz; break; }
        }
        run.chargeCast = { fromX: nian.x, fromZ: nian.z, toX, toZ, resolveAt: now + SPRING_NIAN.chargeTelegraphMs, pillar, luredBy: target.id };
        this.sendSpringFx('charge', nian.x, nian.z, { x2: toX, z2: toZ, durationMs: SPRING_NIAN.chargeTelegraphMs, radius: SPRING_NIAN.chargeHalfWidth, text: pillar >= 0 ? '冲撞！' : '' });
        this.broadcastSpringEvent(now, true);
        return;
      }
    }
    // 普通阶段：在场地里缓慢追随最近玩家并近身攻击，不会站着不动。
    let target: Player | undefined;
    let best = 46;
    for (const p of this.players.values()) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - nian.x, p.z - nian.z);
      if (d < best) { best = d; target = p; }
    }
    if (target) {
      nian.targetId = target.id;
      if (best > nian.stopDistance) {
        this.springMoveToward(nian, target.x, target.z, SPRING_NIAN.moveSpeed * ((run.phase === 3 && this.springFieldDistanceToCenter(nian.x, nian.z) > 10) ? 1.05 : 1), SPRING_ARENA.radius - 3);
      } else {
        nian.moving = false;
        if (now >= nian.nextAttackAt) {
          nian.nextAttackAt = now + SPRING_NIAN.attackIntervalMs;
          this.dealDamage(nian, target, SPRING_NIAN.attackDamage, now, undefined, {}, 'melee');
        }
      }
    } else nian.moving = false;
  }

  private springFieldDistanceToCenter(x: number, z: number): number {
    return Math.hypot(x - SPRING_ARENA.center.x, z - SPRING_ARENA.center.z);
  }

  private tickSpringSu(run: SpringSessionRuntime, now: number): void {
    for (const suId of [...run.suIds]) {
      const su = this.monstersById.get(suId);
      if (!su || su.dead || !su.inWorld) { run.suIds.delete(suId); run.suStates.delete(suId); continue; }
      let state = run.suStates.get(suId);
      if (!state) {
        state = { lantern: -1, carrying: false, channelUntil: 0, fleeStart: 0, nextAttackAt: 0, thief: su.eventVariant === 'thief' };
        run.suStates.set(suId, state);
      }
      const speed = SPRING_SU.speed * (state.thief ? 1.15 : 1);
      if ((su.stunnedUntil ?? 0) > now) { su.moving = false; continue; }
      if (state.carrying) {
        const dx = su.x - SPRING_ARENA.center.x, dz = su.z - SPRING_ARENA.center.z;
        const d = Math.hypot(dx, dz) || 1;
        const tx = SPRING_ARENA.center.x + dx / d * (SPRING_ARENA.radius + 8);
        const tz = SPRING_ARENA.center.z + dz / d * (SPRING_ARENA.radius + 8);
        this.springMoveToward(su, tx, tz, speed);
        const escaped = this.springFieldDistanceToCenter(su.x, su.z) >= SPRING_ARENA.radius + 6 || now - state.fleeStart >= SPRING_SU.fleeTimeoutMs;
        if (escaped) {
          const center = SPRING_ARENA.center;
          run.wicks.push({ id: this.springWickSeq++, x: center.x, z: center.z + 1.5, appearAt: now + SPRING_SU.wickReturnMs });
          this.removeSpringMonster(su);
          run.suIds.delete(suId);
          run.suStates.delete(suId);
        }
        continue;
      }
      if (state.channelUntil > 0) {
        su.moving = false;
        if (now >= state.channelUntil) {
          const lantern = SPRING_LANTERNS[state.lantern];
          if (lantern && run.lanterns[lantern.index]) {
            run.lanterns[lantern.index] = false;
            state.carrying = true;
            state.fleeStart = now;
            this.sendSpringFx('suSteal', lantern.x, lantern.z, { text: '长明灯被祟抢走了灯芯！' });
            this.broadcastSpringEvent(now, true);
          }
          state.channelUntil = 0;
        }
        continue;
      }
      let targetLantern = -1;
      let best = Infinity;
      for (const lantern of SPRING_LANTERNS) {
        if (!run.lanterns[lantern.index]) continue;
        const d = Math.hypot(su.x - lantern.x, su.z - lantern.z);
        if (d < best) { best = d; targetLantern = lantern.index; }
      }
      if (targetLantern >= 0) {
        state.lantern = targetLantern;
        const lantern = SPRING_LANTERNS[targetLantern]!;
        this.springMoveToward(su, lantern.x, lantern.z, speed);
        if (Math.hypot(su.x - lantern.x, su.z - lantern.z) <= 1.4) {
          su.moving = false;
          state.channelUntil = now + SPRING_SU.stealMs * (state.thief ? 0.65 : 1);
        }
      } else {
        // 四盏灯都灭了就去攻击最近玩家。
        let target: Player | undefined, nearest = 24;
        for (const p of this.players.values()) {
          if (p.dead) continue;
          const d = Math.hypot(p.x - su.x, p.z - su.z);
          if (d < nearest) { nearest = d; target = p; }
        }
        if (target) {
          if (nearest > 1.5) this.springMoveToward(su, target.x, target.z, speed);
          else {
            su.moving = false;
            if (now >= state.nextAttackAt) {
              state.nextAttackAt = now + SPRING_SU.attackIntervalMs;
              this.dealDamage(su, target, SPRING_SU.attackDamage, now, undefined, {}, 'melee');
            }
          }
        } else su.moving = false;
      }
    }
  }

  private tickSpringEvent(now: number): void {
    const wall = this.wallClock();
    if (this.tickCount % 10 === 0) this.tickSpringAmbient(wall);
    const session = activeSpringNianSession(wall);
    if (!session) {
      if (this.spring) this.finishSpringSession(false, now, wall);
      if (this.tickCount % 20 === 0) {
        const next = nextSpringNianSession(wall);
        if (next && wall >= next.start - 5 * 60_000 && wall < next.start) {
          const key = `${next.date}:${next.kind}`;
          if (this.springWarnedKey !== key) {
            this.springWarnedKey = key;
            const time = next.kind === 'eve' ? '今晚 23:30 守岁场' : '今晚 21:15';
            this.announceSystem(`「${SPRING_EVENT_NAME}」预告：${time}年兽将在迎炬门外现身，记得带上爆竹守灯驱年。`);
          }
        }
      }
      return;
    }
    const key = `${session.date}:${session.kind}`;
    if (this.springFinishedKey === key) return;
    if (!this.spring || this.spring.key !== key) {
      if (this.spring) this.finishSpringSession(false, now, wall);
      this.startSpringSession(session, wall, now);
    }
    const run = this.spring!;
    const nian = this.springNianMonster();
    if (!nian || nian.dead) return;
    if (now >= run.nowEnd) { this.finishSpringSession(false, now, wall); return; }
    if (now >= run.nextScaleAt) {
      run.nextScaleAt = now + SPRING_NIAN.scaleIntervalMs;
      this.springApplyScale(run, nian, now);
    }
    this.tickSpringNian(run, nian, now);
    if (!this.spring) return;
    if (run.phase >= 2 && now >= run.nextSuWaveAt) this.spawnSpringSuWave(run, now);
    this.tickSpringSu(run, now);
    if (this.tickCount % 10 === 0) {
      // 灯芯自动拾取。
      for (const p of this.players.values()) {
        if (p.dead || p.springWick) continue;
        for (let i = run.wicks.length - 1; i >= 0; i--) {
          const wick = run.wicks[i]!;
          if (wick.appearAt > now) continue;
          if (Math.hypot(p.x - wick.x, p.z - wick.z) > SPRING_ARENA.wickPickupRadius) continue;
          run.wicks.splice(i, 1);
          p.springWick = true;
          this.addSpringContribution(p.id, 'wick', 1, now);
          this.springNotice(p, '捡起灯芯，送到熄灭的长明灯旁点亮它。');
          this.pushSpringSelf(p, wall, true);
          break;
        }
      }
      // 贪食福袋自动拾取：补 1 枚爆竹并获得额外贡献。
      let bagChanged = false;
      for (let i = run.bags.length - 1; i >= 0; i--) {
        const bag = run.bags[i]!;
        if (bag.expireAt <= now) { run.bags.splice(i, 1); bagChanged = true; continue; }
        for (const p of this.players.values()) {
          if (p.dead || p.disconnectedUntil !== null) continue;
          if (Math.hypot(p.x - bag.x, p.z - bag.z) > SPRING_NIAN.bagPickupRadius) continue;
          run.bags.splice(i, 1);
          this.addSpringContribution(p.id, 'bag', 1, now);
          p.springCharges = Math.min(SPRING_CRACKER.maxCharges, p.springCharges + 1);
          p.springSelfKey = '';
          this.pushSpringSelf(p, wall, true);
          this.sendSpringFx('bag', bag.x, bag.z, { text: '抢回福袋！' });
          this.springNotice(p, `抢回贪食福袋：贡献 +${SPRING_CONTRIBUTION.bagPickup}，爆竹 +1。`);
          bagChanged = true;
          break;
        }
      }
      if (bagChanged) this.broadcastSpringEvent(now, true);
      // 场内爆竹充能。
      for (const p of this.players.values()) {
        if (p.dead) continue;
        const inField = this.springInField(p);
        if (inField) {
          if (p.springCharges === 0 && p.springNextChargeAt === 0) {
            p.springCharges = SPRING_CRACKER.maxCharges;
            p.springNextChargeAt = now + SPRING_CRACKER.rechargeMs;
          } else if (p.springCharges < SPRING_CRACKER.maxCharges && now >= p.springNextChargeAt) {
            p.springCharges++;
            p.springNextChargeAt = now + SPRING_CRACKER.rechargeMs;
          }
        }
        this.pushSpringSelf(p, wall);
      }
    }
    this.broadcastSpringEvent(now);
  }

  private tickSpringAmbient(wall: number): void {
    for (const p of this.players.values()) {
      if (p.springBuffActive && p.quests.spring.buffUntil <= wall) {
        p.springBuffActive = false;
        this.refreshAttributes(p);
        p.springSelfKey = '';
        this.pushSpringSelf(p, wall, true);
      }
    }
    const info = springFestivalAt(wall);
    if (info) {
      const phaseKey = `${info.year}:${info.phase}`;
      if (phaseKey !== this.springPhaseKey) {
        this.springPhaseKey = phaseKey;
        this.announceSystem(`「${SPRING_EVENT_NAME}」进入${SPRING_PHASE_TITLES[info.phase]}阶段。`);
      }
      const midnight = springBeijingDayStart(info.eve) + 86_400_000;
      if (wall >= midnight - 10_000 && wall < midnight) {
        const seconds = Math.ceil((midnight - wall) / 1000);
        if (seconds !== this.springLastCountdown) {
          this.springLastCountdown = seconds;
          const fx: SpringFxMessage = { kind: 'countdown', x: SPRING_ARENA.center.x, z: SPRING_ARENA.center.z, durationMs: seconds * 1000, text: `守岁倒计时 ${seconds} 秒` };
          for (const p of this.players.values()) if (p.disconnectedUntil === null) p.conn.send({ t: 'springFx', fx });
        }
      } else if (wall >= midnight && wall < midnight + SPRING_NEW_YEAR_GIFT_WINDOW_MS) {
        const firstAnnounce = this.springNewYearYear !== info.year;
        if (firstAnnounce) {
          this.springNewYearYear = info.year;
          this.springLastCountdown = -1;
          this.announceSystem(`新春快乐！「${SPRING_EVENT_NAME}」守岁礼已发放：在线玩家获得 20 年货，并刷新 60 分钟「${SPRING_BUFF.name}」。`);
        }
        const fx: SpringFxMessage = { kind: 'newYear', x: SPRING_ARENA.center.x, z: SPRING_ARENA.center.z, text: '新春快乐！' };
        for (const p of this.players.values()) {
          if (p.disconnectedUntil !== null) continue;
          // 守岁礼按角色存档只发一次；服务器重启后不会重复领取。
          if (p.quests.spring.newYearGiftYear === info.year) continue;
          p.quests.spring.newYearGiftYear = info.year;
          if (firstAnnounce) p.conn.send({ t: 'springFx', fx });
          this.springBuffMinutes(p, SPRING_BUFF.keepDurationMs / 60_000, wall, true);
          this.grantSpringReward(p, 20, 0, []);
          this.springNotice(p, '守岁礼：年货 +20，新春纳福刷新 60 分钟。');
        }
      } else if (wall >= midnight && wall >= midnight + SPRING_NEW_YEAR_GIFT_WINDOW_MS) {
        this.springLastCountdown = -1;
      }
    } else this.springLastCountdown = -1;
    const parade = springParadePosition(wall);
    if (!parade) return;
    for (const p of this.players.values()) {
      if (p.dead || p.disconnectedUntil !== null) continue;
      if (Math.hypot(p.x - parade.x, p.z - parade.z) > SPRING_PARADE.pickRadius) continue;
      const state = p.quests.spring;
      if (refreshSpringState(state, wall)) p.questUpdatePending = true;
      if (state.paradeClaimed >= SPRING_PARADE.dailyCap) continue;
      if (state.paradeAt > 0 && wall - state.paradeAt < SPRING_PARADE.pickupIntervalMs) continue;
      const amount = Math.min(SPRING_PARADE.pickupValue, SPRING_PARADE.dailyCap - state.paradeClaimed);
      state.paradeClaimed += amount;
      state.paradeAt = wall;
      state.currency = Math.min(10_000_000, state.currency + amount);
      p.questUpdatePending = true;
      this.festivalChanged(p);
      this.springNotice(p, `跟随舞狮拾到彩头：年货 +${amount}。`);
    }
  }

  /** 春节活动意图入口：灯谜、祈福、红包灯笼、商店、爆竹和点亮长明灯。 */
  springAction(id: number, op: SpringOp, a?: number, b?: number, now = this.wallClock()): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.dead) return this.springError(p, 'dead');
    if (p.lootWrites) return this.springError(p, 'busy');
    this.refreshFestivalClock(p, now);
    const info = springFestivalAt(now);
    const state = p.quests.spring;
    switch (op) {
      case 'riddle': {
        if (!info) return this.springError(p, 'notActive');
        if (a === undefined || b === undefined || a < 0 || a > 2 || b < 0 || b > 2) return this.springError(p, 'unavailable');
        if (state.riddleSolved.includes(a) || state.riddleFailed.includes(a)) return this.springError(p, 'claimed');
        const riddle = springDailyRiddles(now, info)[a];
        const stand = SPRING_RIDDLE_STANDS[a];
        if (!riddle || !stand) return this.springError(p, 'unavailable');
        const lantern = stand.lanterns[b];
        if (!lantern || Math.hypot(p.x - lantern[0], p.z - lantern[1]) > SPRING_RIDDLE_RANGE) return this.springError(p, 'outOfRange');
        if (b !== riddle.answer) {
          state.riddleFailed.push(a);
          state.riddleFailed.sort((x, y) => x - y);
          this.sendSpringFx('riddleWrong', lantern[0], lantern[1], { text: '灯谜答错了' });
          this.saveSpringQuest(p);
          return this.springError(p, 'wrong');
        }
        state.riddleSolved.push(a);
        state.riddleSolved.sort((x, y) => x - y);
        let currency = SPRING_RIDDLE_REWARDS.perRiddle;
        let bonus = false;
        if (state.riddleSolved.length >= 3 && !state.riddleBonus) {
          state.riddleBonus = true;
          currency += SPRING_RIDDLE_REWARDS.allThreeBonus;
          bonus = true;
        }
        state.currency = Math.min(10_000_000, state.currency + currency);
        this.sendSpringFx('riddleOk', lantern[0], lantern[1], { text: bonus ? '连中三元！' : '灯谜答对' });
        if (bonus) this.springBuffMinutes(p, SPRING_BUFF.durationMs / 60_000, now, true);
        p.questUpdatePending = true;
        this.commitInventory(p);
        this.springNotice(p, bonus ? `连中三元！灯谜全对，年货 +${currency}，新春纳福刷新 30 分钟。` : `灯谜答对，年货 +${currency}。`);
        return true;
      }
      case 'bless': {
        if (!info) return this.springError(p, 'notActive');
        if (state.blessed) return this.springError(p, 'claimed');
        const spot = springBlessSpotFor(now);
        if (Math.hypot(p.x - spot.x, p.z - spot.z) > SPRING_BLESS_RANGE) return this.springError(p, 'outOfRange');
        state.blessed = true;
        state.currency = Math.min(10_000_000, state.currency + SPRING_BLESS_REWARD);
        this.springBuffMinutes(p, SPRING_BUFF.durationMs / 60_000, now, true);
        this.sendSpringFx('bless', spot.x, spot.z, { text: `福灯在${spot.name}放飞` });
        p.questUpdatePending = true;
        this.commitInventory(p);
        this.springNotice(p, `在${spot.name}放飞福灯：年货 +${SPRING_BLESS_REWARD}，新春纳福刷新 30 分钟。`);
        return true;
      }
      case 'redPacket': {
        if (!info) return this.springError(p, 'notActive');
        if (a === undefined || !Number.isInteger(a) || a < 0 || a >= SPRING_RED_PACKET_LANTERNS.length) return this.springError(p, 'unavailable');
        const lantern = SPRING_RED_PACKET_LANTERNS[a]!;
        if (Math.hypot(p.x - lantern.x, p.z - lantern.z) > SPRING_RED_PACKET.range) return this.springError(p, 'outOfRange');
        if (state.redPacketOpened.includes(a)) return this.springError(p, 'claimed');
        if (state.redPacketOpened.length >= springRedPacketChances(state)) return this.springError(p, 'notEnough');
        const roll = randomInt(SPRING_RED_PACKET.min, SPRING_RED_PACKET.max + 1);
        state.redPacketOpened.push(a);
        state.redPacketOpened.sort((x, y) => x - y);
        state.currency = Math.min(10_000_000, state.currency + roll);
        p.questUpdatePending = true;
        this.commitInventory(p);
        if (roll === SPRING_RED_PACKET.luckyRoll) {
          this.sendSpringFx('redPacketLucky', lantern.x, lantern.z, { text: `鸿运红包 ${roll} 年货！` });
          if (now >= this.springAnnounceAt) {
            this.springAnnounceAt = now + 30_000;
            this.announceSystem(`「${p.name}」拆开红包灯笼，开出鸿运大奖 ${roll} 年货！`);
          }
        } else {
          this.sendSpringFx('redPacketLucky', lantern.x, lantern.z, { text: `年货 +${roll}` });
        }
        this.springNotice(p, `拆开${lantern.name}：年货 +${roll}。剩余次数 ${Math.max(0, springRedPacketChances(state) - state.redPacketOpened.length)}。`);
        return true;
      }
      case 'shop': {
        if (!info) return this.springError(p, 'notActive');
        if (a === undefined || a < 0 || a >= SPRING_SHOP.length) return this.springError(p, 'unavailable');
        const item = SPRING_SHOP[a]!;
        if (item.unique && state.owned.includes(item.id)) return this.springError(p, 'claimed');
        if (item.requires && !state.owned.includes(item.requires)) return this.springError(p, 'requires');
        if (state.currency < item.cost) return this.springError(p, 'notEnough');
        if (item.kind === 'frame') {
          state.currency -= item.cost;
          state.owned.push(item.id);
          if (!p.quests.meta.frames.includes('spring')) p.quests.meta.frames.push('spring');
          p.quests.meta.frame = 'spring';
          this.saveSpringQuest(p);
          this.broadcastStyle(p);
        } else if (item.kind === 'title' || item.kind === 'titleUpgrade') {
          state.currency -= item.cost;
          state.owned.push(item.id);
          const title = item.kind === 'titleUpgrade' ? 'springMaster' : 'spring';
          if (!p.quests.meta.titles.includes(title)) p.quests.meta.titles.push(title);
          p.quests.meta.title = title;
          this.saveSpringQuest(p);
          this.broadcastStyle(p);
        } else if (item.kind === 'mount') {
          state.currency -= item.cost;
          state.owned.push(item.id);
          if (!p.quests.meta.mounts.includes('spring')) p.quests.meta.mounts.push('spring');
          this.saveSpringQuest(p);
        } else if (item.kind === 'back') {
          state.currency -= item.cost;
          state.owned.push(item.id);
          if (!p.quests.meta.backs.includes('springLantern')) p.quests.meta.backs.push('springLantern');
          p.quests.meta.back = 'springLantern';
          this.saveSpringQuest(p);
          this.broadcastStyle(p);
        } else if (item.kind === 'blueprint') {
          const bag = { gold: p.bag.gold, slots: cloneSlots(p.bag.slots) };
          if (item.item && putInBag(bag, item.item, item.count ?? 1) !== (item.count ?? 1)) return this.springError(p, 'bagFull');
          state.currency -= item.cost;
          state.owned.push(item.id);
          p.bag = bag;
          p.questUpdatePending = true;
          this.commitInventory(p);
        } else if (item.kind === 'buff') {
          state.currency -= item.cost;
          this.springBuffMinutes(p, SPRING_BUFF.durationMs / 60_000, now, true);
          this.saveSpringQuest(p);
        } else if (item.item) {
          const bag = { gold: p.bag.gold, slots: cloneSlots(p.bag.slots) };
          if (putInBag(bag, item.item, item.count ?? 1) !== (item.count ?? 1)) return this.springError(p, 'bagFull');
          state.currency -= item.cost;
          p.bag = bag;
          p.questUpdatePending = true;
          this.commitInventory(p);
        }
        this.springNotice(p, `兑换成功：${item.name}。`);
        return true;
      }
      case 'cracker': {
        if (!this.spring) return this.springError(p, 'notActive');
        const run = this.spring;
        const worldNow = this.clock;
        if (p.springCharges <= 0) return this.springError(p, 'noCharges');
        if (!this.springInField(p) && this.springFieldDistanceToCenter(p.x, p.z) > SPRING_NIAN.fieldRadius + 12) return this.springError(p, 'outOfRange');
        let target: Monster | undefined;
        if (a !== undefined && a > 0) {
          const found = this.monstersById.get(a);
          if (found && found.eventKind && !found.dead && found.inWorld) target = found;
        }
        if (!target) {
          let best: number = SPRING_CRACKER.range;
          for (const suId of run.suIds) {
            const su = this.monstersById.get(suId);
            if (!su || su.dead || !su.inWorld) continue;
            const d = Math.hypot(su.x - p.x, su.z - p.z);
            if (d <= best) { best = d; target = su; }
          }
          const nian = this.springNianMonster();
          if (nian && !nian.dead) {
            const d = Math.hypot(nian.x - p.x, nian.z - p.z) - nian.combatRadius;
            if (d <= best) target = nian;
          }
        }
        if (!target) return this.springError(p, 'noTarget');
        const reach = SPRING_CRACKER.range + (target.eventKind === 'nian' ? target.combatRadius : 0);
        if (Math.hypot(target.x - p.x, target.z - p.z) > reach) return this.springError(p, 'outOfRange');
        if (target.eventKind === 'nian' && run.finaleUntil > worldNow) return this.springError(p, 'finale');
        p.springCharges--;
        if (p.springNextChargeAt === 0) p.springNextChargeAt = this.clock + SPRING_CRACKER.rechargeMs;
        const tx = target.x, tz = target.z;
        this.sendSpringFx('cracker', tx, tz);
        if (target.eventKind === 'su') {
          this.dealDamage(p, target, SPRING_CRACKER.suDamage, now, undefined, {}, 'ground');
        } else {
          const nian = target;
          if (run.swallowEndsAt > worldNow) {
            run.swallowEndsAt = 0;
            this.addSpringContribution(p.id, 'swallow', run.session.modifier === 'greedy' ? 1.5 : 1, worldNow);
            if (run.lastSwallowInterrupter === p.id) run.swallowInterruptStreak++;
            else { run.lastSwallowInterrupter = p.id; run.swallowInterruptStreak = 1; }
            if (run.swallowInterruptStreak >= 2) {
              this.addSpringContribution(p.id, 'roleBonus', SPRING_CONTRIBUTION.consecutiveInterruptBonus, worldNow);
              this.springNotice(p, `连续打断吞福！额外贡献 +${SPRING_CONTRIBUTION.consecutiveInterruptBonus}。`);
            }
            this.sendSpringFx('swallowBreak', nian.x, nian.z, { text: '吞福被打断！' });
          } else if (run.escaping) {
            run.escapeSlowUntil = worldNow + SPRING_NIAN.escapeSlowMs;
            this.springNotice(p, '爆竹惊住了逃跑的年兽！');
          } else if (run.shield > 0) {
            run.shield = Math.max(0, run.shield - SPRING_CRACKER.shieldBreak);
            this.addSpringContribution(p.id, 'shield', SPRING_CRACKER.shieldBreak, worldNow);
            if (run.shield === 0) {
              run.staggerUntil = worldNow + this.springStaggerMs(run);
              this.sendSpringFx('shieldBreak', nian.x, nian.z, { text: run.session.modifier === 'thickHide' ? '厚皮年气破碎，年兽长时硬直！' : '年气破碎，年兽硬直！' });
            }
          }
        }
        p.springSelfKey = '';
        this.pushSpringSelf(p, now, true);
        this.broadcastSpringEvent(worldNow, true);
        return true;
      }
      case 'lantern': {
        if (!this.spring) return this.springError(p, 'notActive');
        if (a === undefined || !Number.isInteger(a) || a < 0 || a >= SPRING_LANTERNS.length) return this.springError(p, 'unavailable');
        const run = this.spring;
        const lantern = SPRING_LANTERNS[a]!;
        if (run.lanterns[a]) return this.springError(p, 'alreadyLit');
        if (!p.springWick) return this.springError(p, 'noWick');
        if (Math.hypot(p.x - lantern.x, p.z - lantern.z) > SPRING_ARENA.lanternLitRadius) return this.springError(p, 'outOfRange');
        run.lanterns[a] = true;
        p.springWick = false;
        this.addSpringContribution(p.id, 'relight', 1, this.clock);
        if (run.lanterns.every(Boolean) && this.clock >= run.lastAllLanternBonusAt + SPRING_CONTRIBUTION.allLanternsCooldownMs) {
          run.lastAllLanternBonusAt = this.clock;
          this.addSpringContribution(p.id, 'roleBonus', SPRING_CONTRIBUTION.allLanternsBonus, this.clock);
          this.springNotice(p, `四盏长明灯全亮！额外贡献 +${SPRING_CONTRIBUTION.allLanternsBonus}。`);
        }
        this.sendSpringFx('relight', lantern.x, lantern.z, { text: '长明灯重新点亮' });
        this.pushSpringSelf(p, now, true);
        this.broadcastSpringEvent(this.clock, true);
        return true;
      }
      default:
        return this.springError(p, 'unavailable');
    }
  }

  private onSpringMonsterDeath(e: Monster, attacker: Character, now: number): void {
    const run = this.spring;
    if (!run) {
      if (e.inWorld) this.removeFromView(e, false);
      e.inWorld = false;
      return;
    }
    if (e.eventKind === 'su') {
      run.suIds.delete(e.id);
      run.suStates.delete(e.id);
      if (attacker.kind === 'player') {
        const mult = run.session.modifier === 'manySu' ? 1.5 : 1;
        this.addSpringContribution(attacker.id, 'su', mult, now);
      }
      run.wicks.push({ id: this.springWickSeq++, x: e.x, z: e.z, appearAt: now });
      if (e.inWorld) this.removeFromView(e, false);
      e.inWorld = false;
      this.broadcastSpringEvent(now, true);
      return;
    }
    if (e.eventKind === 'nian') {
      this.finishSpringSession(true, now, this.wallClock());
    }
  }


  /** 上下坐骑：需要已拥有、存活、站定且脱战；可指定具体坐骑。 */
  mountAction(id: number, on: boolean, now = this.clock, mountId?: MountId): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    const fail = (reason: FestivalErrorReason): false => {
      p.conn.send({ t: 'festivalError', reason });
      return false;
    };
    if (p.dead) return fail('dead');
    if (on) {
      const target = mountId ?? p.quests.meta.mount ?? (mountOwned(p.quests.meta, 'newyear') ? 'newyear'
        : mountOwned(p.quests.meta, 'spring') ? 'spring' : undefined);
      if (!target || !mountOwned(p.quests.meta, target)) return fail('notOwned');
      if (p.mount === target) return true;
      if (!p.mount) {
        if (p.lootWrites) return fail('busy');
        if (p.moving || p.path || p.pendingTarget || p.motion || p.mageCast || p.work) return fail('inCombat');
        if (p.lastCombatAt !== p.enteredWorldAt && now - p.lastCombatAt < REGEN_DELAY_MS) return fail('inCombat');
      }
      p.mount = target;
    } else {
      if (!p.mount) return true;
      delete p.mount;
    }
    p.quests.meta.mount = p.mount ?? null;
    this.broadcastMount(p);
    this.checkpoint(p);
    this.sendQuests(p);
    return true;
  }

  private skillBusy(p: Player, skill: SkillId, busyReason: SkillBusyReason): false {
    p.conn.send({ t: 'skillError', skill, reason: 'busy', busyReason });
    return false;
  }

  /** 技能实级 + 天赋专精 + 3/5 级质变后的定义；PvP 时随机词条的冷却与特化数值折半。 */
  private skillEff(p: Player, skill: SkillId, pvp = false) {
    const mastery = skillMastery(p.classId, p.talents.investment, skill);
    const stats = pvp ? p.pvpStats : p.stats;
    const bonus = stats.bonus;
    const spec = bonusSkillModifiers(p.publishedBonus, p.publishedEquipment, p.classId, skill, 4, pvp);
    const cooldownReduction = Math.min(EQUIPMENT_TOTAL_CAPS.cooldownReduction,
      (bonus?.cooldownReduction ?? 0) + (stats.cooldownReduction ?? 0) + spec.cooldown);
    const result = effectiveSkill(skill, skillRankOf(p.skillRanks, skill), mastery.power, mastery.cooldown, cooldownReduction);
    const skillReduction = stats.skillCostReduction ?? 0;
    const reduce = (cost: number | undefined) => cost === undefined ? undefined : Math.max(0, Math.round(cost * (1 - skillReduction)));
    return { ...result, power: result.power * (1 + spec.damage + spec.effect),
      manaCost: reduce(result.manaCost), focusCost: reduce(result.focusCost),
      rageCost: reduce(result.rageCost), holyCost: reduce(result.holyCost) };
  }

  private sendSkillLevels(p: Player, requestId?: number): void {
    const spent = skillPointsSpent(p.classId, p.skillRanks);
    const message: SkillLevelStateMessage = {
      t: 'skillLevelState', classId: p.classId, level: p.publishedLevel,
      ranks: { ...p.skillRanks }, spent,
      available: skillPointsAvailable(p.classId, p.publishedLevel, p.skillRanks),
      revision: p.skillRevision, resetCost: skillResetCost(p.publishedLevel),
      ...(requestId !== undefined && { requestId }),
    };
    p.conn.send(message);
  }

  private sendResources(p: Player): void {
    if (p.lootWrites) return;
    if (p.classId === 'adventurer') p.conn.send({ t: 'rageState', value: p.rage });
    if (p.classId === 'knight') p.conn.send({ t: 'holyState', value: p.holy });
    if (p.classId === 'mage') p.conn.send({ t: 'arcaneState', charge: p.arcaneCharge, max: ARCANE_CHARGE_MAX });
    if (p.classId === 'archer') p.conn.send({ t: 'focusState', focus: p.focus });
    p.conn.send({ t: 'ultimateState', charge: p.ultimateCharge, ready: p.level >= ULTIMATE_LEVEL && p.ultimateCharge >= ULTIMATE_CHARGE_MAX,
      level: p.level, skill: ultimateForClass(p.classId) });
  }

  private sendRage(p: Player): void { if (p.classId === 'adventurer' && !p.lootWrites) p.conn.send({ t: 'rageState', value: p.rage }); }
  private sendHoly(p: Player): void { if (p.classId === 'knight' && !p.lootWrites) p.conn.send({ t: 'holyState', value: p.holy }); }
  private sendArcane(p: Player): void { if (p.classId === 'mage' && !p.lootWrites) p.conn.send({ t: 'arcaneState', charge: p.arcaneCharge, max: ARCANE_CHARGE_MAX }); }
  private sendUltimate(p: Player): void {
    if (p.lootWrites) return;
    p.conn.send({ t: 'ultimateState', charge: p.ultimateCharge,
      ready: p.level >= ULTIMATE_LEVEL && p.ultimateCharge >= ULTIMATE_CHARGE_MAX,
      level: p.level, skill: ultimateForClass(p.classId) });
  }

  private addRage(p: Player, amount: number): void {
    if (p.classId !== 'adventurer' || p.dead || amount <= 0) return;
    const next = Math.min(RAGE_MAX, p.rage + amount);
    if (next === p.rage) return;
    p.rage = next; this.sendRage(p);
  }
  private addHoly(p: Player, amount: number): void {
    if (p.classId !== 'knight' || p.dead || amount <= 0) return;
    const next = Math.min(HOLY_MAX, p.holy + amount);
    if (next === p.holy) return;
    p.holy = next; this.sendHoly(p);
  }
  private refundSkillResource(p: Player, kind: 'rage' | 'holy' | 'mana' | 'focus', spent: number, pvp = false): void {
    const refund = (pvp ? p.pvpStats.bonus?.skillResourceRefund : p.stats.bonus?.skillResourceRefund) ?? 0;
    if (!(refund > 0 && spent > 0)) return;
    const now = this.clock;
    if (now < (p.bonusRefundReadyAt ?? 0) || this.critRandom() >= BONUS_MECHANIC_RULES.skillResourceRefund.trigger) return;
    p.bonusRefundReadyAt = now + bonusMechanicCooldown(BONUS_MECHANIC_RULES.skillResourceRefund.cooldownMs, pvp);
    const amount = Math.min(spent, Math.floor(refund));
    if (kind === 'rage') this.addRage(p, amount);
    else if (kind === 'holy') this.addHoly(p, amount);
    else if (kind === 'focus') setFocus(p, p.focus + amount);
    else { p.mana = Math.min(maxMana(p.classId, p.level, p.activePoints), p.mana + amount); this.sendMana(p); }
  }
  private spendResource(p: Player, greedy: number | undefined, holy: number | undefined, pvp = false): boolean {
    if (p.classId === 'adventurer' && greedy) {
      if (p.rage < greedy) return false;
      p.rage -= greedy; this.sendRage(p); this.refundSkillResource(p, 'rage', greedy, pvp); return true;
    }
    if (p.classId === 'knight' && holy) {
      if (p.holy < holy) return false;
      p.holy -= holy; this.sendHoly(p); this.refundSkillResource(p, 'holy', holy, pvp); return true;
    }
    return true;
  }
  private canAffordSkill(p: Player, def: { rageCost?: number; holyCost?: number }): SkillErrorReason | undefined {
    if (p.classId === 'adventurer' && (def.rageCost ?? 0) > p.rage) return 'rage';
    if (p.classId === 'knight' && (def.holyCost ?? 0) > p.holy) return 'holy';
    return undefined;
  }
  private addArcaneCharge(p: Player, amount: number): void {
    if (p.classId !== 'mage' || p.dead) return;
    const next = Math.max(0, Math.min(ARCANE_CHARGE_MAX, p.arcaneCharge + amount));
    if (next === p.arcaneCharge) return;
    p.arcaneCharge = next; this.sendArcane(p);
  }
  private addUltimateCharge(p: Player, amount: number): void {
    if (p.dead || p.level < ULTIMATE_LEVEL || amount <= 0 || p.ultimateCharge >= ULTIMATE_CHARGE_MAX) return;
    p.ultimateCharge = Math.min(ULTIMATE_CHARGE_MAX, p.ultimateCharge + amount);
    this.sendUltimate(p);
  }

  private skillLevelBusy(p: Player, now: number, reject: (text: string) => void): boolean {
    if (p.dead || p.moving || p.motion || p.path || p.pendingTarget || p.queued || p.pathJobSeq !== null ||
      this.keyboardSteps.has(p) || now - p.lastCombatAt < REGEN_DELAY_MS ||
      now - p.lastPvpAt < PVP_DISCONNECT_MS || this.duels.opponentId(p.id)) {
      reject('请在存活、脱战并站定后调整技能。');
      return true;
    }
    if (p.mageCast || p.profession.sequence || this.interactions.busy(p.id) || this.relics.channeling(p) || p.returnCast ||
      p.firearm.reloadUntil !== null || p.reviveCast) {
      reject('请先完成当前动作。');
      return true;
    }
    if (p.lootWrites || p.level !== p.publishedLevel || p.dragonClaims.size || this.military.ledger.busy(p.characterId)) {
      reject('正在保存角色，请稍后再试。');
      return true;
    }
    return false;
  }

  private applySkillRanks(p: Player, ranks: SkillRanks, revision: number, requestId?: number): void {
    p.skillRanks = { ...ranks };
    p.skillRevision = revision;
    this.sendSkillLevels(p, requestId);
  }

  applySkillPlan(id: number, msg: import('@mmo/shared').ClientMsg & { t: 'applySkillPlan' }, now = this.clock): void {
    const p = this.players.get(id);
    if (!p || p.disconnectedUntil !== null) return;
    const { conn } = p, { requestId } = msg;
    if (requestId <= (this.skillRequests.get(conn) ?? 0)) return;
    this.skillRequests.set(conn, requestId);
    const reject = (text: string) => { if (p.conn === conn) conn.send({ t: 'skillLevelError', requestId, text }); };
    if (this.skillLevelBusy(p, now, reject)) return;
    if (msg.revision !== p.skillRevision) {
      this.sendSkillLevels(p);
      return reject('技能状态已变化，请重新确认加点。');
    }
    const problem = skillPlanProblem(p.classId, p.publishedLevel, p.skillRanks, msg.ranks);
    if (problem) return reject(problem);
    const nextRanks = normalizeSkillRanks(p.classId, msg.ranks);
    const lowered = skillPlanLowered(p.classId, p.skillRanks, nextRanks);
    const cost = lowered ? skillResetCost(p.publishedLevel) : 0;
    if (cost > 0 && !takeFromBag(p.bag, 'gold', cost)) {
      return reject(`金币不足，调整已降低的技能需要 ${cost} 金币。`);
    }
    const nextRevision = p.skillRevision + 1;
    this.transferLoot(p, { kind: 'skills', classId: p.classId, revision: p.skillRevision, ranks: nextRanks as Record<string, number> }, now,
      (_id, _at, conflict, skillConflict) => {
        if (conflict || skillConflict) {
          if (cost > 0) {
            p.bag.gold += cost;
            this.sendInventory(p);
          }
          this.sendSkillLevels(p);
          reject('技能状态已变化，请重新确认加点。');
          return;
        }
        this.applySkillRanks(p, nextRanks, nextRevision, p.conn === conn ? requestId : undefined);
      });
  }

  /** 30 级终极技能：独立充能条，充满后释放并清空。 */
  useUltimate(id: number, now: number, direction?: Point): boolean {
    const p = this.players.get(id);
    const reject = (reason: SkillErrorReason) => { p?.conn.send({ t: 'ultimateError', reason }); return false; };
    if (!p || p.dead || p.disconnectedUntil !== null) return reject('dead');
    if (p.level < ULTIMATE_LEVEL) return reject('ultimateLevel');
    if (p.ultimateCharge < ULTIMATE_CHARGE_MAX) return reject('charge');
    if (p.lootWrites) return reject('busy');
    if (p.motion || p.mageCast || p.profession.sequence || p.reviveCast || this.interactions.busy(p.id) || this.relics.channeling(p)) return reject('busy');
    const skill = ultimateForClass(p.classId);
    if (p.returnCast) this.cancelReturnCast(p, '施放终极技能打断了回城卷引导。');
    if (p.classId === 'knight') {
      const target = this.reviveTargetFor(p, now);
      if (!target) return reject('reviveTarget');
      p.ultimateCharge = 0;
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      p.reviveCast = { targetId: target.id, until: now + REVIVE_CAST_MS, start: now };
      this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: target.id,
        center: { x: target.x, z: target.z }, at: now, ultimate: true });
      this.messages.broadcastNear(p.id, { t: 'reviveChannel', id: p.id, targetId: target.id, until: now + REVIVE_CAST_MS });
      this.sendUltimate(p);
      this.broadcastEffects(p, now);
      return true;
    }
    if (p.classId === 'adventurer') {
      const targets = this.nearbyTargets(p, p, 7, now).slice(0, 8);
      if (!targets.length) return reject('target');
      p.ultimateCharge = 0;
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      for (const target of targets) {
        if (target.dead || !this.mageTarget(p, target.id, now)) continue;
        const base = levelDamage((target.kind === 'player' ? p.pvpStats : p.stats).damage, p.level) * 3.8;
        const multiplier = target.hp <= target.maxHp * .3 ? 1.4 : 1;
        this.dealDamage(p, target, Math.max(1, Math.round(base * multiplier)), now, undefined,
          { technique: skill }, 'melee');
        if (!target.dead && target.kind === 'monster' && !target.elite && target !== this.boss && !target.relicGuard) {
          target.stunnedUntil = Math.max(target.stunnedUntil ?? 0, now + this.controlMs(target, 1500));
          target.moving = false;
          this.broadcastEffects(target, now);
        }
      }
      p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
      p.lastCombatAt = now;
      this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: { x: p.x, z: p.z }, at: now, ultimate: true });
      this.sendUltimate(p); this.sendSkillState(p, now); this.broadcastEffects(p, now);
      return true;
    }
    if (p.classId === 'mage') {
      const selected = this.mageTarget(p, p.targetId, now);
      let center: Point = selected ? { x: selected.x, z: selected.z } : { x: p.x, z: p.z };
      if (!selected && direction && Number.isFinite(direction.x + direction.z) && Math.hypot(direction.x, direction.z) >= .5) {
        const length = Math.hypot(direction.x, direction.z);
        center = { x: p.x + direction.x / length * 6, z: p.z + direction.z / length * 6 };
      }
      const targets = this.nearbyTargets(p, center, 6, now).slice(0, 8);
      if (!targets.length) return reject('target');
      p.ultimateCharge = 0;
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      for (const target of targets) {
        if (target.dead || !this.mageTarget(p, target.id, now)) continue;
        const base = levelDamage((target.kind === 'player' ? p.pvpStats : p.stats).damage, p.level) * 4.2;
        const dealt = this.dealDamage(p, target, Math.max(1, Math.round(base)), now, undefined,
          { technique: skill }, 'ground');
        if (dealt !== false && !target.dead && target.kind === 'monster' && target.monsterKind !== 'ancientDragon') {
          target.frostUntil = Math.max(target.frostUntil ?? 0, now + this.controlMs(target, 3000));
          this.broadcastEffects(target, now);
        }
      }
      p.lastCombatAt = now;
      this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center, at: now, ultimate: true });
      this.sendUltimate(p); this.sendSkillState(p, now); this.broadcastEffects(p, now);
      return true;
    }
    // 游侠：开启十波箭雨序列
    const selected = this.mageTarget(p, p.targetId, now);
    let center: Point = selected ? { x: selected.x, z: selected.z } : { x: p.x, z: p.z };
    if (!selected && direction && Number.isFinite(direction.x + direction.z) && Math.hypot(direction.x, direction.z) >= .5) {
      const length = Math.hypot(direction.x, direction.z);
      center = { x: p.x + direction.x / length * 6, z: p.z + direction.z / length * 6 };
    }
    if (!this.nearbyTargets(p, center, 6, now).length) return reject('target');
    p.ultimateCharge = 0;
    this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
    p.profession.sequence = { skill: 'ultRanger', center, target: selected?.id ?? 0, next: now, remaining: 10,
      sparkBonus: 0, synergyMultiplier: 1, budget: Math.floor(p.maxHp * .04), weapon: p.publishedEquipment.mainHand,
      power: 1, radiusBonus: 0, targetsBonus: 0 };
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center, at: now, ultimate: true });
    this.sendUltimate(p); this.sendSkillState(p, now); this.broadcastEffects(p, now);
    return true;
  }

  private reviveTargetFor(p: Player, _now: number): Player | undefined {
    let best: Player | undefined, bestDistance = Infinity;
    for (const mate of this.parties.members(p.characterId)) {
      if (mate === p || !mate.dead || mate.disconnectedUntil !== null) continue;
      const distance = Math.hypot(mate.x - p.x, mate.z - p.z);
      if (distance > REVIVE_RANGE) continue;
      if (!this.pathfinder.lineOfSight(p.x, p.z, mate.x, mate.z)) continue;
      if (distance < bestDistance || (distance === bestDistance && mate.id < (best?.id ?? Infinity))) { best = mate; bestDistance = distance; }
    }
    return best;
  }

  private cancelReviveCast(p: Player, now: number): void {
    const cast = p.reviveCast;
    if (!cast) return;
    p.reviveCast = undefined;
    this.messages.broadcastNear(p.id, { t: 'reviveChannel', id: p.id, targetId: cast.targetId, until: 0 });
    this.broadcastEffects(p, now);
  }

  private tickReviveCast(p: Player, now: number): void {
    const cast = p.reviveCast;
    if (!cast) return;
    const target = this.players.get(cast.targetId);
    if (p.dead || p.disconnectedUntil !== null || p.motion || p.moving || p.path || p.mageCast || p.profession.sequence ||
      !target || !target.dead || Math.hypot(target.x - p.x, target.z - p.z) > REVIVE_RANGE + 1 ||
      !this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) {
      this.cancelReviveCast(p, now);
      return;
    }
    if (now < cast.until) return;
    p.reviveCast = undefined;
    this.messages.broadcastNear(p.id, { t: 'reviveChannel', id: p.id, targetId: target.id, until: 0 });
    this.revivePlayer(target, p, now);
  }

  private revivePlayer(target: Player, healer: Player, now: number): void {
    target.dead = false;
    target.respawnAt = 0;
    target.hp = Math.max(1, Math.round(target.maxHp * REVIVE_HEAL_FRACTION * (1 + (target.stats.healingReceived ?? 0))));
    target.reviveInvulnerableUntil = now + REVIVE_INVULNERABLE_MS;
    target.pendingPvpDeath = undefined;
    target.pvpRespawn = undefined;
    target.diedInPvp = false;
    target.pvpHeat = 0;
    target.pvpHeatAt = 0;
    target.lastCombatAt = now;
    target.lastPvpAt = -Infinity;
    target.lastAttacker = 0;
    target.frostUntil = target.stunnedUntil = undefined;
    target.bleed = undefined; target.burn = undefined; target.spore = undefined;
    target.focus = 100;
    target.mana = maxMana(target.classId, target.level, target.activePoints);
    target.rage = RAGE_MAX; target.holy = HOLY_MAX; target.arcaneCharge = 0; target.magicElement = undefined;
    target.reviveCast = undefined;
    target.guardUntil = 0; target.blockUntil = 0; target.battleShoutUntil = 0; target.battleFuryUntil = 0;
    target.bloodlustUntil = 0; target.arcaneEmpowerUntil = 0; target.windwalkUntil = 0;
    this.messages.broadcastNear(target.id, { t: 'revived', id: target.id, by: healer.id });
    this.sendMana(target);
    this.sendResources(target);
    this.sendSkillState(target, now);
    this.broadcastEffects(target, now);
    this.broadcastEffects(healer, now);
  }

  private partyCanRevive(target: Player): boolean {
    return this.parties.members(target.characterId).some(m => m !== target && m.classId === 'knight' &&
      m.level >= ULTIMATE_LEVEL && !m.dead && m.disconnectedUntil === null);
  }

  private finalizePendingPvpDeath(victim: Player, now: number): void {
    const pending = victim.pendingPvpDeath;
    if (!pending) return;
    victim.pendingPvpDeath = undefined;
    const attacker = this.players.get(pending.attackerId);
    this.dropPlayerLoot(victim, pending.attackerCharacterId, now);
    if (attacker) {
      this.platforms.onPvpKill(attacker, victim, now);
      this.creditPvpKill(attacker, victim, pending.victimHeat, now);
    }
  }

  useSkill(id: number, skill: SkillId, now: number, direction?: Point): boolean {
    const p = this.players.get(id);
    const reject = (reason: SkillErrorReason) => { p?.conn.send({ t: 'skillError', skill, reason }); return false; };
    if (!p || p.dead || p.disconnectedUntil !== null) return reject('dead');
    const definition = this.skillEff(p, skill);
    if (!skillForClass(p.classId, skill)) return reject('class');
    if (skill !== 'dodge' && skill !== 'jump' && p.classId !== 'mage') {
      const main = p.publishedEquipment.mainHand;
      if (main && !isNativeClassItem(p.classId, main)) return reject('weapon');
    }
    if (p.talentStrict) {
      if (!p.learnedSkills.has(skill)) return reject('unlearned');
    } else if (!definition || p.level < definition.level) return reject('locked');
    if (p.lootWrites) return this.skillBusy(p, skill, now - (p.lootPendingSince ?? now) >= 5000 ? 'delayed' : 'saving');
    if (p.motion) return this.skillBusy(p, skill, 'motion');
    if (p.reviveCast) return this.skillBusy(p, skill, 'casting');
    if (p.returnCast) this.cancelReturnCast(p, '施放技能打断了回城卷引导。');
    if (skill === 'dodge' || skill === 'jump') this.cancelCast(p.id, now);
    if (p.mageCast) return this.skillBusy(p, skill, 'casting');
    if ((p.skillCooldowns[skill] ?? 0) > now) return reject('cooldown');
    const resourceIssue = this.canAffordSkill(p, definition);
    if (resourceIssue) return reject(resourceIssue);
    if (skill === 'rend') return this.useRend(p, now);
    if (skill === 'blessing') return this.useBlessing(p, now);
    if (skill === 'haste') return this.useHaste(p, now);
    if (skill === 'execute') return this.useExecute(p, now);
    if (skill === 'bloodlust') return this.useBloodlust(p, now);
    if (skill === 'holyLight') return this.useHolyLight(p, now);
    if (skill === 'windwalk') return this.useWindwalk(p, now);
    if (skill !== 'dodge' && skill !== 'jump' && (p.classId === 'knight' || p.classId === 'archer' || skill === 'whirlwind' || skill === 'shieldBash' ||
      (p.classId === 'adventurer' && (skill === 'battleShout' || skill === 'warTaunt' || skill === 'charge' || skill === 'block' || skill === 'counter' ||
        skill === 'earthShatter' || skill === 'axeThrow'))))
      return this.castTechnique(p, skill, now, direction);
    if (isMageSpell(skill)) return this.useMageSpell(p, skill, now, direction);
    if ((skill === 'armorBreak' || skill === 'repel') && isPistol(p.publishedEquipment)) return reject('weapon');
    let target: Character | undefined;
    let destination: Point | undefined;
    if (skill === 'dodge' || skill === 'jump') {
      if (!direction || !Number.isFinite(direction.x + direction.z) || Math.abs(direction.x) > 1 ||
        Math.abs(direction.z) > 1 || Math.hypot(direction.x, direction.z) < .5) return reject('blocked');
      const next = skill === 'jump' ? runningJumpWaypoint(p) : undefined;
      if (next) {
        destination = this.skillDestination(p, { x: next.x - p.x, z: next.z - p.z }, RUNNING_JUMP_DISTANCE * (p.relicId ? RELIC.speed : 1), false);
      } else {
        destination = this.skillDestination(p, direction, (skill === 'jump' ? JUMP_DISTANCE : DODGE_DISTANCE) * (p.relicId ? RELIC.speed : 1), false);
      }
      if (Math.hypot(destination.x - p.x, destination.z - p.z) < .3) return reject('blocked');
    }
    if (skill === 'repel') {
      target = this.attackTarget(p, p.targetId, now);
      if (target && this.evadingMonster(target)) {
        this.rejectTarget(p, target.id, 'evading');
        return false;
      }
      if (!target || (target.kind === 'monster' && this.inSafeZone(p.x, p.z)) || target.motion ||
        p.path || p.pendingTarget || p.pathJobSeq !== null ||
        Math.hypot(target.x - p.x, target.z - p.z) > REPEL_RANGE + (target.kind === 'monster' ? target.combatRadius : 0) ||
        !this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('target');
    }
    if (definition.cost && !takeFromBag(p.bag, 'battle_sigil', definition.cost)) return reject('missingItem');
    const pvpTarget = target?.kind === 'player';
    const pvpDefinition = pvpTarget ? this.skillEff(p, skill, true) : definition;
    if (!this.spendResource(p, pvpDefinition.rageCost, pvpDefinition.holyCost, pvpTarget)) return reject(this.canAffordSkill(p, pvpDefinition) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.skillCooldowns[skill] = now + pvpDefinition.cooldownMs;
    if (skill === 'chargedStrike') p.chargedStrikeUntil = now + definition.durationMs;
    else if (skill === 'guard') p.guardUntil = now + definition.durationMs;
    else if (skill === 'battleFury') p.battleFuryUntil = now + definition.durationMs;
    else if (skill === 'armorBreak') p.armorBreakUntil = now + definition.durationMs;
    else if (skill === 'jump') {
      this.startCombatMotion(p, destination!, 'jump', now);
    } else if (skill === 'dodge') {
      p.dodgeUntil = now + DODGE_IMMUNITY_MS;
      this.startCombatMotion(p, destination!, 'dodge', now);
    } else if (target) {
      p.repelUntil = now + SKILLS.repel.durationMs;
      const repelStats = target.kind === 'player' ? p.pvpStats : p.stats;
      this.dealDamage(p, target, Math.max(1, Math.round(levelDamage(repelStats.damage, p.level) * REPEL_DAMAGE_MULTIPLIER * pvpDefinition.power)), now, undefined, { repel: true });
      if (this.attackTarget(p, target.id, now) && !target.dead && !(target.kind === 'monster' && target.monsterKind === 'ancientDragon') && !((target.kind === 'player' ? target.dodgeUntil ?? 0 : 0) > now)) {
        const point = this.skillDestination(target, { x: target.x - p.x, z: target.z - p.z }, REPEL_DISTANCE, true);
        this.startCombatMotion(target, point, 'repel', now);
      }
      p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
    }
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill') || p.questUpdatePending) {
      this.sendQuests(p);
      this.checkpoint(p);
    }
    if (definition.cost) this.commitInventory(p);
    return true;
  }

  /** 只从周围 AOI 取候选。技能开始和每一段伤害分别核实目标与遮挡。 */
  private nearbyTargets(p: Player, center: Point, radius: number, now: number): Character[] {
    const targets: Character[] = [];
    for (const cell of this.aoi.neighbors(this.aoi.cellAt(center.x, center.z))) {
      for (const id of this.aoi.idsIn(cell)) {
        const t = this.mageTarget(p, id, now);
        if (!t || Math.hypot(t.x - center.x, t.z - center.z) > radius + (t.kind === 'monster' ? t.combatRadius : 0)) continue;
        if (this.pathfinder.lineOfSight(center.x, center.z, t.x, t.z) && this.pathfinder.lineOfSight(p.x, p.z, t.x, t.z)) targets.push(t);
      }
    }
    return targets.sort((a,b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z) || a.id - b.id);
  }

  /** 扇形与直线技能按出手方向筛选目标，不依赖当前选中目标；每个目标仍逐次校验视线与可攻击性。 */
  private techniqueShapeTargets(p: Player, skill: 'volleyShot' | 'piercingShot', direction: Point, now: number): Character[] {
    const candidates = this.nearbyTargets(p, p, Math.max(VOLLEY_RANGE, PIERCING_RANGE) + 1, now);
    const found: { target: Character; distance: number; along: number }[] = [];
    for (const t of candidates) {
      const dx = t.x - p.x, dz = t.z - p.z, distance = Math.hypot(dx, dz);
      if (distance < .001) continue;
      const radius = t.kind === 'monster' ? t.combatRadius : .45;
      if (skill === 'volleyShot') {
        if (distance > VOLLEY_RANGE + radius) continue;
        const dot = (dx * direction.x + dz * direction.z) / distance;
        if (dot < Math.cos(VOLLEY_HALF_ANGLE + Math.atan2(radius, distance))) continue;
        found.push({ target: t, distance, along: distance });
      } else {
        const along = dx * direction.x + dz * direction.z;
        const side = Math.abs(dx * direction.z - dz * direction.x);
        if (along < -radius || along > PIERCING_RANGE + radius || side > PIERCING_HALF_WIDTH + radius) continue;
        found.push({ target: t, distance, along });
      }
    }
    if (skill === 'volleyShot') found.sort((a, b) => a.distance - b.distance || a.target.id - b.target.id);
    else found.sort((a, b) => a.along - b.along || a.target.id - b.target.id);
    return found.slice(0, skill === 'volleyShot' ? VOLLEY_TARGETS : PIERCING_TARGETS).map(entry => entry.target);
  }

  private allies(p: Player): Player[] {
    if (this.duels.opponentId(p.id)) return [];
    return this.parties.members(p.characterId).filter(t => t !== p && !t.dead && t.disconnectedUntil === null &&
      !this.duels.opponentId(t.id) && Math.hypot(t.x - p.x, t.z - p.z) <= 8 &&
      this.pathfinder.lineOfSight(p.x, p.z, t.x, t.z));
  }

  private castTechnique(p: Player, skill: SkillId, now: number, direction?: Point): boolean {
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const def = this.skillEff(p, skill), state = p.profession;
    const issue = checkGear(p, skill, def);
    if (issue) return reject(issue);
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence && skill !== 'backstep') return this.skillBusy(p, skill, 'motion');
    if (skill === 'counter' && p.blockUntil <= now && p.counterReadyUntil <= now) return reject('combo');
    const hand = p.publishedEquipment.mainHand;
    const pistol = isPistol(p.publishedEquipment);
    const shoot = pistol && isRangerShot(skill);
    if (shoot) {
      if (now < p.firearmBlockedUntil) return this.skillBusy(p, skill, 'item');
      if (!this.canHandleFirearm(p, now)) return this.skillBusy(p, skill, 'interaction');
      const problem = firearmProblem(p.firearm);
      if (problem) return reject(problem);
    }
    let center: Point = { x: p.x, z: p.z }, target: Character | undefined;
    let aimDirection: Point | undefined;
    let enemies: Character[] = [];
    let pvpArea = false;
    if (skill === 'backstep') {
      if (!direction || !Number.isFinite(direction.x + direction.z) || Math.hypot(direction.x, direction.z) < .5) return reject('blocked');
      center = this.skillDestination(p, { x: -direction.x, z: -direction.z }, (4 + (def.radiusBonus ?? 0)) * (p.relicId ? RELIC.speed : 1), false);
      if (Math.hypot(center.x - p.x, center.z - p.z) < .3) return reject('blocked');
    } else if (skill === 'taunt' || skill === 'warTaunt') {
      enemies = this.nearbyTargets(p, p, TAUNT_RANGE, now).filter(t => t.kind === 'monster' &&
        t.monsterKind !== 'ancientDragon' && Math.hypot(t.x-p.x,t.z-p.z) <= TAUNT_RANGE).slice(0,5);
      if (!THREAT_ENABLED || !enemies.length) return reject('target');
    } else if (skill === 'charge') {
      target = this.mageTarget(p, p.targetId, now);
      if (!target) return reject('target');
      if (this.evadingMonster(target)) { this.rejectTarget(p, target.id, 'evading'); return false; }
      const radius = target.kind === 'monster' ? target.combatRadius : .45;
      const distance = Math.hypot(target.x - p.x, target.z - p.z);
      if (distance > CHARGE_MAX_RANGE + radius) return reject('range');
      if (distance - radius < CHARGE_MIN_RANGE) return reject('close');
      if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('obstructed');
      const dx = target.x - p.x, dz = target.z - p.z, length = Math.hypot(dx, dz) || 1;
      const travel = Math.max(1, distance - radius - CHARGE_STOP_DISTANCE);
      center = this.skillDestination(p, { x: dx / length, z: dz / length }, travel, false);
      if (Math.hypot(center.x - p.x, center.z - p.z) < Math.max(1, travel - .5)) return reject('blocked');
    } else if (skill === 'counter') {
      target = this.mageTarget(p, p.targetId, now) ?? this.nearbyTargets(p, p, COUNTER_RANGE, now)[0];
      if (!target) return reject('target');
      if (this.evadingMonster(target)) { this.rejectTarget(p, target.id, 'evading'); return false; }
      const radius = target.kind === 'monster' ? target.combatRadius : .45;
      if (Math.hypot(target.x - p.x, target.z - p.z) > COUNTER_RANGE + radius) return reject('range');
      if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('obstructed');
      center = { x: target.x, z: target.z };
    } else if (skill === 'whirlwind' || skill === 'holyShock' || skill === 'earthShatter' || skill === 'consecration') {
      const radius = TECHNIQUES[skill as Technique].radius + def.radiusBonus;
      const areaTargets = this.nearbyTargets(p, p, radius, now);
      if (!areaTargets.length) return reject('target');
      pvpArea = areaTargets.some(entry => entry.kind === 'player');
    } else if (skill === 'volleyShot' || skill === 'piercingShot') {
      if (direction && Number.isFinite(direction.x + direction.z) && Math.hypot(direction.x, direction.z) >= .5) {
        const length = Math.hypot(direction.x, direction.z);
        aimDirection = { x: direction.x / length, z: direction.z / length };
      } else {
        const selected = this.mageTarget(p, p.targetId, now);
        if (selected) {
          const dx = selected.x - p.x, dz = selected.z - p.z, length = Math.hypot(dx, dz);
          if (length >= .001) aimDirection = { x: dx / length, z: dz / length };
        }
      }
      if (!aimDirection) return reject('target');
      center = this.skillDestination(p, aimDirection, TECHNIQUES[skill].radius, false);
      const shapeTargets = this.techniqueShapeTargets(p, skill, aimDirection, now);
      if (!shapeTargets.length) return reject('target');
      pvpArea = shapeTargets.some(entry => entry.kind === 'player');
    } else if (skill === 'shieldBash' || p.classId === 'archer' || skill === 'axeThrow' || skill === 'judgment' || skill === 'hammerOfLight' || skill === 'explosiveShot') {
      target = this.mageTarget(p, p.targetId, now);
      if (!target) return reject('target');
      const range = skill === 'axeThrow' ? 8 : skill === 'judgment' ? 7 : skill === 'hammerOfLight' ? 8 : skill === 'snipe' ? 14 : attackDistance(p);
      const rangeBonus = def.radiusBonus ?? 0;
      if (Math.hypot(target.x - p.x, target.z - p.z) > range + rangeBonus + (target.kind === 'monster' ? target.combatRadius : 0)) return reject('range');
      if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('obstructed');
      center = { x: target.x, z: target.z };
    }
    if (def.cost && !takeFromBag(p.bag, 'battle_sigil', def.cost)) return reject('missingItem');
    const pvpCast = target?.kind === 'player' || pvpArea;
    const pvpDef = pvpCast ? this.skillEff(p, skill, true) : def;
    if (!this.spendResource(p, def.rageCost, def.holyCost, pvpCast)) return reject(this.canAffordSkill(p, def) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.skillCooldowns[skill] = now + pvpDef.cooldownMs;
    // 所有校验结束后再扣费，多段、群攻只结算一次。过期与否按出手时刻判定。
    let sparkBonus = 0;
    if (shoot) {
      if (hand && (p.firearm.charge ?? 0) >= SPARK_MAX_STACKS && (p.firearm.chargeUntil ?? 0) > now) {
        sparkBonus = ITEMS[hand].sparkBonus ?? 0;
        p.firearm.charge = 0;
        p.firearm.chargeUntil = null;
      }
      this.spendRound(p, now);
    }
    if (def.focusCost) { setFocus(p, p.focus - def.focusCost); this.refundSkillResource(p, 'focus', def.focusCost, pvpCast); }
    state.globalUntil = now + 400;
    if (skill === 'backstep') {
      p.frostUntil = undefined;
      state.sequence = undefined;
      this.startCombatMotion(p, center, skill, now);
    } else if (skill === 'taunt' || skill === 'warTaunt') {
      for (const monster of enemies) {
        if (monster.kind !== 'monster') continue;
        applyTaunt(monster, p, now, validThreatIds(monster.threat, id => {
          const other = this.players.get(id);
          return !!other && !other.dead && other.disconnectedUntil === null && !this.inSafeZone(other.x, other.z)
            && Math.hypot(other.x - monster.x, other.z - monster.z) <= MONSTER_LOSE_RADIUS;
        }));
        monster.rewards?.taunt(p.characterId);
        monster.nextThinkAt = 0;
      }
      p.lastCombatAt = now;
    } else if (skill === 'battleShout') {
      const followUp = (state.chargeFollowUntil ?? 0) > now;
      p.battleShoutUntil = now + def.durationMs + (followUp ? WARRIOR_CHARGE_SHOUT_BONUS_MS : 0);
      state.chargeFollowUntil = undefined;
    } else if (skill === 'block') {
      p.blockUntil = now + def.durationMs;
      p.counterReadyUntil = Math.max(p.counterReadyUntil, now + BLOCK_COUNTER_WINDOW_MS);
      p.counterEmpoweredUntil = 0;
    } else if (skill === 'charge') {
      state.chargeTarget = target!.id;
      this.startCombatMotion(p, center, 'charge', now);
    } else if (skill === 'counter') {
      const empowered = p.counterEmpoweredUntil > now;
      const multiplier = (empowered ? COUNTER_EMPOWERED_MULTIPLIER : COUNTER_DAMAGE_MULTIPLIER) * pvpDef.power;
      const counterStats = target!.kind === 'player' ? p.pvpStats : p.stats;
      this.dealDamage(p, target!, Math.max(1, Math.round(levelDamage(counterStats.damage, p.level) * multiplier)), now, undefined,
        { counter: true, ...(empowered ? { counterEmpowered: true } : {}) }, 'melee');
      if (empowered && !target!.dead && target!.kind === 'monster' && !target!.elite && target !== this.boss && !target!.relicGuard) {
        target!.stunnedUntil = now + COUNTER_STUN_MS;
        target!.moving = false;
        this.broadcastEffects(target!, now);
      }
      p.blockUntil = 0;
      p.counterReadyUntil = 0;
      p.counterEmpoweredUntil = 0;
      p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
      p.lastCombatAt = now;
    } else if (skill === 'mark') {
      state.marked = { target: target!.id, until: now + def.durationMs + (this.setActive(p,'falcon',4) ? 2000 : 0) };
    } else if (skill === 'holyGuard') {
      state.guard = now + def.durationMs;
    } else if (skill === 'pledge' || skill === 'bastion') {
      const mates = this.allies(p).sort((a,b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id);
      for (const recipient of skill === 'pledge' ? [mates[0] ?? p] : [p, ...mates]) {
        const shields = recipient.profession.shields ??= {};
        const amount = Math.round(recipient.maxHp * (skill === 'pledge' ? .2 : .25) * (this.setActive(p,'dawn',6) ? 1.2 : 1));
        const old = shields[skill];
        if (!old || old.until <= now || old.amount <= amount) shields[skill] = { from: p.id, until: now + def.durationMs, amount };
        this.broadcastEffects(recipient, now);
        if (skill === 'pledge') target = recipient;
      }
    } else if (Object.hasOwn(TECHNIQUES, skill)) {
      const id = skill as Technique;
      state.sequence = { skill: id, center, target: target?.id ?? 0, next: now + (id === 'arrowRain' ? 750 : 0),
        remaining: TECHNIQUES[id].count, sparkBonus, synergyMultiplier: 1,
        budget: Math.floor(p.maxHp * .04), weapon: p.publishedEquipment.mainHand,
        power: def.power, radiusBonus: def.radiusBonus, targetsBonus: def.targetsBonus,
        ...(aimDirection ? { direction: aimDirection } : {}) };
      if (skill === 'whirlwind') state.spin = now + def.durationMs;
      const castBlock = skill === 'arrowRain' || skill === 'flurry' || skill === 'whirlwind' ? def.durationMs
        : skill === 'hawkStrike' ? def.durationMs : 0;
      p.nextAttackAt = Math.max(p.nextAttackAt, now + Math.max(p.stats.interval, castBlock));
    }
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: target?.id, center, at: now,
      rank: skillRankOf(p.skillRanks, skill),
      ...(pistol ? { weapon: 'pistol' as const } : isBow(p.publishedEquipment) ? { weapon: 'bow' as const } : {}),
      ...(sparkBonus ? { overcharge: true as const } : {}) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill') || p.questUpdatePending) { this.sendQuests(p); this.checkpoint(p); }
    if (def.cost) this.commitInventory(p);
    this.tickTechnique(p, now);
    return true;
  }

  /** 更换主手或连接时清掉余段，避免换回同款或重连后继续结算。保留已付消耗和冷却。 */
  private cancelTechnique(p: Player, now: number): void {
    const state = p.profession;
    state.sequence = undefined;
    state.chargeTarget = undefined;
    state.chargeFollowUntil = undefined;
    const spinning = (state.spin ?? 0) > now;
    state.spin = undefined;
    if (spinning) this.broadcastEffects(p, now);
  }

  /** 割裂：近战命中挂流血，流血期间战士的盾击与旋风斩获得联动增伤。 */
  private useRend(p: Player, now: number): boolean {
    const skill = 'rend' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const issue = checkGear(p, skill, def);
    if (!this.spendResource(p, def.rageCost, def.holyCost)) return reject(this.canAffordSkill(p, def) ?? 'weapon');
    if (issue) return reject(issue);
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    const target = this.mageTarget(p, p.targetId, now);
    if (!target) return reject('target');
    if (this.evadingMonster(target)) { this.rejectTarget(p, target.id, 'evading'); return false; }
    const radius = target.kind === 'monster' ? target.combatRadius : .45;
    if (Math.hypot(target.x - p.x, target.z - p.z) > attackDistance(p) + radius) return reject('range');
    if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('obstructed');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    const pvp = target.kind === 'player';
    const rendStats = pvp ? p.pvpStats : p.stats;
    const rendDef = pvp ? this.skillEff(p, skill, true) : def;
    p.skillCooldowns[skill] = now + rendDef.cooldownMs;
    state.globalUntil = now + 400;
    const hitDamage = Math.max(1, Math.round(levelDamage(rendStats.damage, p.level) * REND_INITIAL_MULTIPLIER * rendDef.power));
    const tickDamage = Math.max(1, Math.round(levelDamage(rendStats.damage, p.level) * REND_TICK_MULTIPLIER * rendDef.power));
    const dealt = this.dealDamage(p, target, hitDamage, now, undefined, { technique: 'rend', bleed: true }, 'melee');
    if (dealt !== false && !target.dead) {
      target.bleed = { from: p.id, until: now + def.durationMs, nextAt: now + REND_TICK_MS, damage: tickDamage };
      this.broadcastEffects(target, now);
    }
    p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: target.id,
      center: { x: target.x, z: target.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 圣光祝福：优先祝福生命比例最低的队友，无队友时祝福自己。 */
  private useBlessing(p: Player, now: number): boolean {
    const skill = 'blessing' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    if (!this.spendResource(p, def.rageCost, def.holyCost)) return reject(this.canAffordSkill(p, def) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    state.globalUntil = now + 400;
    const mates = this.allies(p).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id);
    const recipient = mates[0] ?? p;
    recipient.profession.blessing = {
      from: p.id, until: now + def.durationMs,
      damage: 1 + (KNIGHT_BLESSING_DAMAGE_MULTIPLIER - 1) * def.power,
      reduction: 1 - (1 - KNIGHT_BLESSING_DAMAGE_TAKEN_MULTIPLIER) * def.power,
    };
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: recipient.id,
      center: { x: p.x, z: p.z }, at: now });
    this.broadcastEffects(recipient, now);
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 猎手急速：短时间缩短攻击间隔并提高游侠技能伤害。 */
  private useHaste(p: Player, now: number): boolean {
    const skill = 'haste' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const issue = checkGear(p, skill, def);
    if (issue) return reject(issue);
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    state.globalUntil = now + 400;
    state.hasteUntil = now + def.durationMs;
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: { x: p.x, z: p.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 处决：目标残血时伤害提高，击杀返还怒气并缩短冷却。 */
  private useExecute(p: Player, now: number): boolean {
    const skill = 'execute' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const issue = checkGear(p, skill, def);
    if (issue) return reject(issue);
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    const target = this.mageTarget(p, p.targetId, now);
    if (!target) return reject('target');
    if (this.evadingMonster(target)) { this.rejectTarget(p, target.id, 'evading'); return false; }
    const radius = target.kind === 'monster' ? target.combatRadius : .45;
    if (Math.hypot(target.x - p.x, target.z - p.z) > attackDistance(p) + radius) return reject('range');
    if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('obstructed');
    const pvp = target.kind === 'player';
    const executeDef = pvp ? this.skillEff(p, skill, true) : def;
    if (!this.spendResource(p, executeDef.rageCost, executeDef.holyCost, pvp)) return reject(this.canAffordSkill(p, executeDef) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    const lowHp = target.hp <= target.maxHp * (skillRankOf(p.skillRanks, skill) >= 3 ? .4 : .35);
    const multiplier = 2 * executeDef.power * (lowHp ? 1.6 : 1);
    const executeStats = pvp ? p.pvpStats : p.stats;
    const dealt = this.dealDamage(p, target, Math.max(1, Math.round(levelDamage(executeStats.damage, p.level) * multiplier)), now,
      undefined, { technique: skill }, 'melee');
    p.skillCooldowns[skill] = now + executeDef.cooldownMs;
    state.globalUntil = now + 400;
    if (dealt !== false && target.dead) {
      this.addRage(p, 20);
      p.skillCooldowns[skill] = Math.max(now, p.skillCooldowns[skill]! - 4000);
    }
    p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: target.id, center: { x: target.x, z: target.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 浴血战意：长持续增伤、吸血并让普攻额外产生怒气。 */
  private useBloodlust(p: Player, now: number): boolean {
    const skill = 'bloodlust' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    if (!this.spendResource(p, def.rageCost, def.holyCost)) return reject(this.canAffordSkill(p, def) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    state.globalUntil = now + 400;
    p.bloodlustUntil = now + def.durationMs;
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: { x: p.x, z: p.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 圣光治愈：治疗生命比例最低的队友。 */
  private useHolyLight(p: Player, now: number): boolean {
    const skill = 'holyLight' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    if (!this.spendResource(p, def.rageCost, def.holyCost)) return reject(this.canAffordSkill(p, def) ?? 'weapon');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    state.globalUntil = now + 400;
    const mates = this.allies(p).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id);
    const recipient = mates[0] ?? p;
    const amount = Math.min(recipient.maxHp - recipient.hp, Math.round(recipient.maxHp * .25 * def.power * (1 + (recipient.stats.healingReceived ?? 0))));
    if (amount > 0) { recipient.hp += amount; this.messages.broadcastNear(recipient.id, { t: 'heal', id: recipient.id, amount }); }
    if (skillRankOf(p.skillRanks, skill) >= 3) recipient.profession.wardUntil = Math.max(recipient.profession.wardUntil ?? 0, now + 4000);
    if (skillRankOf(p.skillRanks, skill) >= 5) recipient.frostUntil = undefined;
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, target: recipient.id, center: { x: p.x, z: p.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.broadcastEffects(recipient, now);
    this.sendSkillState(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 疾风步：短时加速并解除减速。 */
  private useWindwalk(p: Player, now: number): boolean {
    const skill = 'windwalk' as const, def = this.skillEff(p, skill), state = p.profession;
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const issue = checkGear(p, skill, def);
    if (issue) return reject(issue);
    if ((state.globalUntil ?? 0) > now) return reject('cooldown');
    if (state.sequence) return this.skillBusy(p, skill, 'motion');
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    state.globalUntil = now + 400;
    p.windwalkUntil = now + def.durationMs;
    p.frostUntil = undefined;
    p.lastCombatAt = now;
    this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: { x: p.x, z: p.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
    this.sendSkillState(p, now);
    this.broadcastEffects(p, now);
    if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
    return true;
  }

  /** 玩家点燃的灼烧：每 1 秒结算一次，玩家死亡或离线即清除。与怪物对玩家施加的 burn 共用字段。 */
  private tickMonsterBurn(target: Character, now: number): void {
    const burn = target.burn;
    if (!burn) return;
    const source = this.players.get(burn.fromId);
    if (!source || target.dead || burn.until <= now) {
      if (source) { target.burn = undefined; this.broadcastEffects(target, now); }
      return;
    }
    if (now < burn.nextAt) return;
    burn.nextAt += 1000;
    const dealt = this.dealDamage(source, target, burn.damage, now, undefined, { bleed: true, monsterDot: 'burn' }, 'ground');
    if (dealt === false || target.dead || burn.nextAt >= burn.until) {
      target.burn = undefined;
      this.broadcastEffects(target, now);
    }
  }

  /** 割裂流血按 2 秒一跳结算；到期、施法者离线或目标死亡时清理。 */
  private tickBleed(target: Character, now: number): void {
    const bleed = target.bleed;
    if (!bleed) return;
    if (target.dead || bleed.until <= now) {
      target.bleed = undefined;
      this.broadcastEffects(target, now);
      return;
    }
    if (now < bleed.nextAt) return;
    const playerAttacker = this.players.get(bleed.from);
    const monsterAttacker = playerAttacker ? undefined : this.monstersById.get(bleed.from);
    if (playerAttacker && (playerAttacker.dead || playerAttacker.disconnectedUntil !== null)) {
      target.bleed = undefined;
      this.broadcastEffects(target, now);
      return;
    }
    if (!playerAttacker && !monsterAttacker) {
      target.bleed = undefined;
      this.broadcastEffects(target, now);
      return;
    }
    bleed.nextAt += monsterAttacker ? 1000 : REND_TICK_MS;
    const source: Character = playerAttacker ?? monsterAttacker!;
    this.dealDamage(source, target, bleed.damage, now, undefined,
      monsterAttacker ? { bleed: true, monsterDot: 'bleed' } : { bleed: true }, 'melee');
    if (target.dead || bleed.nextAt >= bleed.until) {
      target.bleed = undefined;
      this.broadcastEffects(target, now);
    }
  }

  private resolveCharge(p: Player, now: number): void {
    const state = p.profession;
    const targetId = state.chargeTarget;
    state.chargeTarget = undefined;
    if (!targetId || p.dead) return;
    const target = this.attackTarget(p, targetId, now);
    if (!target) return;
    const radius = target.kind === 'monster' ? target.combatRadius : .45;
    if (Math.hypot(target.x - p.x, target.z - p.z) > CHARGE_HIT_RANGE + radius ||
      !this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return;
    const chargeStats = target.kind === 'player' ? p.pvpStats : p.stats;
    this.dealDamage(p, target, Math.max(1, Math.round(levelDamage(chargeStats.damage, p.level) * CHARGE_DAMAGE_MULTIPLIER * this.skillEff(p, 'charge', target.kind === 'player').power)), now,
      undefined, { charge: true }, 'melee');
    if (!target.dead && target.kind === 'monster' && !target.elite && target !== this.boss && !target.relicGuard) {
      target.stunnedUntil = now + CHARGE_STUN_MS;
      target.moving = false;
      this.broadcastEffects(target, now);
    }
    if (!target.dead && p.classId === 'adventurer') state.chargeFollowUntil = now + WARRIOR_CHARGE_FOLLOW_MS;
    p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
    p.lastCombatAt = now;
    if (p.classId === 'adventurer') this.broadcastEffects(p, now);
  }

  private tickTechnique(p: Player, now: number): void {
    const state = p.profession, seq = state.sequence;
    if (!seq || now < seq.next) return;
    const { skill } = seq;
    if (p.dead || p.disconnectedUntil !== null || p.publishedEquipment.mainHand !== seq.weapon ||
      (p.motion && skill !== 'arrowRain')) {
      this.cancelTechnique(p, now);
      return;
    }
    const def = TECHNIQUES[skill];
    const centeredOnTarget = skill === 'arrowRain' || skill === 'explosiveShot' || skill === 'ultRanger' || skill === 'axeThrow';
    const center = centeredOnTarget ? seq.center : p;
    const ranged = p.classId === 'archer';
    const maxRange = (skill === 'axeThrow' ? 8 : skill === 'judgment' ? 7 : skill === 'hammerOfLight' ? 8
      : skill === 'snipe' ? 14 : attackDistance(p)) + (seq.radiusBonus ?? 0);
    let targets: Character[];
    if (skill === 'volleyShot' || skill === 'piercingShot') {
      if (!seq.direction) { state.sequence = undefined; return; }
      targets = this.techniqueShapeTargets(p, skill, seq.direction, now);
      if (!targets.length) { state.sequence = undefined; return; }
    } else if (seq.target && skill !== 'arrowRain' && skill !== 'ultRanger') {
      // 单目标技能逐段复核主目标仍可攻击且在射程内；范围技能再取主目标周围的副目标。
      const primary = this.mageTarget(p, seq.target, now);
      const radius = primary?.kind === 'monster' ? primary.combatRadius : .45;
      if (!primary || Math.hypot(primary.x - p.x, primary.z - p.z) > maxRange + radius) {
        state.sequence = undefined; return;
      }
      targets = [primary];
      const bonusRadius = seq.radiusBonus ?? 0, bonusTargets = seq.targetsBonus ?? 0;
      if (def.radius > 0 || def.targets > 1 || bonusRadius > 0 || bonusTargets > 0) {
        const extraCenter = centeredOnTarget || def.radius === 0 ? seq.center : p;
        const extraRange = def.radius > 0 ? def.radius + bonusRadius
          : (skill === 'axeThrow' && bonusTargets > 0 ? maxRange : (bonusRadius > 0 && bonusTargets > 0 ? bonusRadius : maxRange));
        targets.push(...this.nearbyTargets(p, extraCenter, extraRange, now)
          .filter(t => t.id !== primary.id));
      }
    } else {
      const range = (def.radius || attackDistance(p)) + (seq.radiusBonus ?? 0);
      targets = this.nearbyTargets(p, center, range, now);
    }
    const limit = def.targets + (seq.targetsBonus ?? 0);
    const pistol = (skill === 'flurry' || skill === 'multiShot') && isPistol(p.publishedEquipment);
    p.spellLifestealBudget = seq.budget;
    try {
      for (const t of targets.slice(0, limit)) {
        if (p.dead || !this.mageTarget(p, t.id, now)) continue;
        const pvp = t.kind === 'player';
        const hitStats = pvp ? p.pvpStats : p.stats;
        const crit = this.critRandom() < hitStats.critRate;
        const hitPower = pvp && skill !== 'ultRanger' ? this.skillEff(p, skill, true).power : seq.power ?? 1;
        let damage = techniqueDamage(p, t, skill, now, this.effectsFor(p), seq.sparkBonus, seq.synergyMultiplier, hitPower);
        if (skill === 'judgment' && ((t.stunnedUntil ?? 0) > now || (t.kind === 'monster' && t.tauntBy === p.id && (t.tauntUntil ?? 0) > now))) {
          damage = Math.round(damage * 1.3);
        }
        const shoutBonus = skill === 'shieldBash' && p.classId === 'adventurer' && p.battleShoutUntil > now;
        const bleedBonus = (skill === 'shieldBash' || skill === 'whirlwind') && p.classId === 'adventurer' && (t.bleed?.until ?? 0) > now;
        const controlledBonus = p.classId === 'archer' && ((t.stunnedUntil ?? 0) > now || (t.frostUntil ?? 0) > now);
        const haste = p.classId === 'archer' && (p.profession.hasteUntil ?? 0) > now;
        const landed = this.dealDamage(p, t, Math.round(damage * (crit ? hitStats.critDamage : 1)), now, undefined,
          { technique: skill, ...(crit ? { crit: true } : {}),
            ...(pistol ? { pistolShot: seq.remaining === def.count && t.id === seq.target ? 'primary' : 'extra' } : {}),
            ...(skill === 'flurry' && !pistol ? { flurryIndex: def.count - seq.remaining } : {}),
            ...(seq.sparkBonus ? { overcharge: true } : {}),
            ...(shoutBonus ? { shoutBonus: true } : {}),
            ...(bleedBonus ? { bleedBonus: true } : {}),
            ...(controlledBonus ? { controlledBonus: true } : {}),
            ...(haste ? { haste: true } : {}) }, skill === 'arrowRain' || skill === 'ultRanger' ? 'ground' : ranged ? 'ranged' : 'melee');
        if (landed !== false && !t.dead) {
          if (skill === 'shieldBash' && t.kind === 'monster' && !t.elite && t !== this.boss && !t.relicGuard) {
            t.stunnedUntil = now + 1000;
            t.moving = false;
            this.broadcastEffects(t, now);
          } else if ((skill === 'earthShatter' || skill === 'hammerOfLight') && t.kind === 'monster' && !t.elite && t !== this.boss && !t.relicGuard) {
            t.stunnedUntil = Math.max(t.stunnedUntil ?? 0, now + (skill === 'earthShatter' ? 800 : 1000));
            t.moving = false;
            this.broadcastEffects(t, now);
          }
          if (skill === 'axeThrow' && t.kind === 'monster' && t !== this.boss && !t.relicGuard) {
            t.frostUntil = Math.max(t.frostUntil ?? 0, now + 2000);
            this.broadcastEffects(t, now);
          }
          if (skill === 'explosiveShot') {
            t.burn = { fromId: p.id, until: now + SKILLS.explosiveShot.durationMs, nextAt: now + 1000,
              damage: Math.max(1, Math.round(levelDamage(hitStats.damage, p.level) * .3)) };
            this.broadcastEffects(t, now);
          }
        }
      }
    } finally { seq.budget = p.spellLifestealBudget; p.spellLifestealBudget = undefined; }
    seq.next += def.interval;
    if (--seq.remaining <= 0) state.sequence = undefined;
  }

  private resourceRegenBonus(p: Player): number {
    return Math.min(EQUIPMENT_TOTAL_CAPS.resourceRegen,
      (p.stats.bonus?.resourceRegen ?? 0) + (p.stats.resourceRegen ?? 0));
  }

  private tickProfession(p: Player, now: number): void {
    if (p.dead || p.disconnectedUntil !== null) return;
    const s = p.profession;
    if (s.sequence) this.tickTechnique(p, now);
    if (s.flow && !p.lootWrites && now >= s.flow.next) {
      this.gainMana(p, maxMana(p.classId, p.level, p.activePoints) * .05);
      s.flow.next += 1000;
      if (--s.flow.remaining <= 0) s.flow = undefined;
      this.sendMana(p);
    }
    if (p.classId === 'archer' && now >= p.nextManaRegenAt) {
      p.nextManaRegenAt = now + 1000;
      setFocus(p, p.focus + 4 * (1 + this.resourceRegenBonus(p)));
    }
    if ((p.classId === 'adventurer' || p.classId === 'knight') && now >= p.nextManaRegenAt) {
      p.nextManaRegenAt = now + 1000;
      if (now - p.lastCombatAt >= REGEN_DELAY_MS) {
        const amount = Math.round(12 * (1 + this.resourceRegenBonus(p)));
        if (p.classId === 'adventurer') this.addRage(p, amount);
        else this.addHoly(p, amount);
      }
    }
  }

  private protect(p: Player, damage: number, pvp: boolean, now: number): number {
    const s = p.profession;
    if (!s.shields) return damage;
    for (const kind of ['pledge','bastion'] as const) {
      const shield = s.shields[kind];
      if (!shield || shield.until <= now) continue;
      if (shield.from !== p.id && this.duels.opponentId(p.id)) continue;
      const absorbed = Math.min(damage, Math.floor(shield.amount / (pvp ? 2 : 1)));
      damage -= absorbed;
      shield.amount -= absorbed * (pvp ? 2 : 1);
      if (shield.amount <= 0) delete s.shields[kind];
      if (absorbed) this.broadcastEffects(p, now);
    }
    return damage;
  }

  private sendMana(p: Player): void {
    if (p.classId === 'archer' && !p.lootWrites) p.conn.send({ t: 'focusState', focus: p.focus });
    if (p.classId === 'mage' && !p.lootWrites) p.conn.send({ t: 'manaState', mana: p.mana, maxMana: maxMana(p.classId, p.publishedLevel, p.activePoints) });
  }

  cancelCast(id: number, now = this.clock, castId?: number): void {
    const p = this.players.get(id), cast = p?.mageCast;
    if (!p || !cast || (castId !== undefined && castId !== cast.id)) return;
    p.mageCast = undefined;
    p.spellReadyAt = Math.max(p.spellReadyAt, now + MAGE.cancelRecoveryMs);
    this.stats.spellsCancelled++;
    this.messages.broadcastNear(id, { t: 'castState', id, castId: cast.id, cast: null });
    this.sendSkillState(p, now);
  }

  private mageTarget(p: Player, id: number, now: number): Character | undefined {
    const target = this.attackTarget(p, id, now);
    if (!target || target === p || this.evadingMonster(target) ||
      (target.kind === 'monster' && (this.inSafeZone(p.x, p.z) || this.inSafeZone(target.x, target.z)))) return;
    return target;
  }

  private useMageSpell(p: Player, skill: MageSpell, now: number, direction?: Point): boolean {
    const reject = (reason: SkillErrorReason) => { p.conn.send({ t: 'skillError', skill, reason }); return false; };
    const def = this.skillEff(p, skill);
    if (now < p.spellReadyAt) return reject('cooldown');
    if (now < p.firearmBlockedUntil) return this.skillBusy(p, skill, 'item');
    if (this.interactions.busy(p.id)) return this.skillBusy(p, skill, 'interaction');
    const mainHand = p.publishedEquipment.mainHand;
    if (mainHand && !isNativeClassItem(p.classId, mainHand)) return reject('weapon');
    const selfSpell = skill === 'arcaneShield' || skill === 'manaFlow' || skill === 'arcaneEmpower' || skill === 'blink';
    if (!selfSpell && !isStaff(p.publishedEquipment)) return reject('weapon');
    let target: Character | undefined;
    const staffBonusRange = staffSpec(p.publishedEquipment)?.spellRange ?? 0;
    if (skill === 'manaFlow') {
      if (p.mana >= maxMana(p.classId, p.level, p.activePoints)) return reject('manaFull');
      this.interactions.endVillageRest(p);
      p.profession.flow = { next: now + 1000, remaining: 5 };
      p.spellReadyAt = now + MAGE.globalCooldownMs;
      p.skillCooldowns[skill] = now + def.cooldownMs;
      this.messages.broadcastNear(p.id, { t:'technique', id:p.id, skill, center:{x:p.x,z:p.z}, at:now, rank: skillRankOf(p.skillRanks, skill) });
      this.sendSkillState(p, now);
      this.broadcastEffects(p, now);
      if (this.creditWeekly(p, 'skill') || p.questUpdatePending) { this.sendQuests(p); this.checkpoint(p); }
      return true;
    }
    if (skill === 'arcaneEmpower') {
      const duel = false;
      const cost = this.mageManaCost(p, skill, now, false, duel);
      if (p.mana < cost) return reject('mana');
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      p.mana -= cost;
      p.skillCooldowns[skill] = now + def.cooldownMs;
      p.spellReadyAt = now + MAGE.globalCooldownMs;
      p.firearmBlockedUntil = Math.max(p.firearmBlockedUntil, p.spellReadyAt);
      p.arcaneEmpowerUntil = now + def.durationMs;
      this.stats.spellsCompleted++;
      this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: { x: p.x, z: p.z }, at: now, rank: skillRankOf(p.skillRanks, skill) });
      this.sendMana(p); this.sendSkillState(p, now); this.broadcastEffects(p, now);
      if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
      return true;
    }
    if (skill === 'blink') {
      if (!direction || !Number.isFinite(direction.x + direction.z) || Math.abs(direction.x) > 1 || Math.abs(direction.z) > 1 || Math.hypot(direction.x, direction.z) < .5) return reject('blocked');
      const cost = this.mageManaCost(p, skill, now, false, false);
      if (p.mana < cost) return reject('mana');
      const dest = this.skillDestination(p, direction, 5 + def.radiusBonus, false);
      if (Math.hypot(dest.x - p.x, dest.z - p.z) < .3) return reject('blocked');
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      p.mana -= cost;
      p.skillCooldowns[skill] = now + def.cooldownMs;
      p.spellReadyAt = now + MAGE.globalCooldownMs;
      p.firearmBlockedUntil = Math.max(p.firearmBlockedUntil, p.spellReadyAt);
      p.frostUntil = undefined;
      this.startCombatMotion(p, dest, 'blink', now);
      this.stats.spellsCompleted++;
      this.messages.broadcastNear(p.id, { t: 'technique', id: p.id, skill, center: dest, at: now, rank: skillRankOf(p.skillRanks, skill) });
      this.sendMana(p); this.sendSkillState(p, now); this.broadcastEffects(p, now);
      if (this.creditWeekly(p, 'skill')) { this.sendQuests(p); this.checkpoint(p); }
      return true;
    }
    if (skill === 'frostNova') {
      const cost = this.mageManaCost(p, skill, now, false, false);
      if (p.mana < cost) return reject('mana');
      const targets = this.nearbyTargets(p, p, 4 + def.radiusBonus, now).slice(0, 5 + def.targetsBonus);
      if (!targets.length) return reject('target');
      this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
      this.stats.spellsStarted++;
      this.releaseMageSpell(p, skill, now, { x: p.x, z: p.z }, targets, cost);
      return true;
    }
    if (skill !== 'arcaneShield') {
      target = this.mageTarget(p, p.targetId, now);
      if (!target || Math.hypot(target.x - p.x, target.z - p.z) > MAGE.range + staffBonusRange + (target.kind === 'monster' ? target.combatRadius : 0) ||
        !this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return reject('target');
    }
    if (def.castMs && (p.moving || p.path || p.pendingTarget || p.pathJobSeq !== null || p.queued)) return reject('moving');
    const duel = target?.kind === 'player' ? Boolean(this.duels.pair(p.id, target.id, now)) : false;
    const cost = this.mageManaCost(p, skill, now, target?.kind === 'player', duel);
    if (p.mana < cost) return reject('mana');
    this.interactions.cancel(p); this.relics.cancel(p); this.cancelReload(p);
    this.stats.spellsStarted++;
    if (skill === 'arcaneBurst' || skill === 'starfall' || skill === 'frostStorm') {
      p.mageCast = { id: this.nextMageCastId++, skill, start: now, until: now + def.castMs!, center: { x: target!.x, z: target!.z }, cost };
      p.spellReadyAt = now + MAGE.globalCooldownMs;
      this.messages.broadcastNear(p.id, { t: 'castState', id: p.id, castId: p.mageCast.id, cast: p.mageCast });
      this.sendSkillState(p, now);
    } else if (skill === 'flameStorm') {
      const center = { x: target!.x, z: target!.z };
      const targets = this.nearbyTargets(p, center, 3.5 + def.radiusBonus, now).slice(0, 5 + def.targetsBonus);
      this.releaseMageSpell(p, skill, now, center, targets, cost);
    } else this.releaseMageSpell(p, skill, now, target ? { x: target.x, z: target.z } : p, target ? [target] : [], cost);
    return true;
  }

  private releaseMageSpell(p: Player, skill: MageSpell, now: number, center: Point, targets: Character[],
    manaCost = this.skillEff(p, skill).manaCost ?? 0): void {
    const pvpCast = targets.some(target => target.kind === 'player');
    const def = this.skillEff(p, skill, pvpCast);
    p.mana -= manaCost;
    this.refundSkillResource(p, 'mana', manaCost, pvpCast);
    p.skillCooldowns[skill] = now + def.cooldownMs;
    p.spellReadyAt = now + MAGE.globalCooldownMs;
    p.nextAttackAt = Math.max(p.nextAttackAt, now + p.stats.interval);
    p.firearmBlockedUntil = Math.max(p.firearmBlockedUntil, p.spellReadyAt);
    this.stats.spellsCompleted++;
    this.messages.broadcastNear(p.id, { t: 'spellRelease', id: p.id, skill, from: { x: p.x, z: p.z }, to: { x: center.x, z: center.z },
      rank: skillRankOf(p.skillRanks, skill),
      ...(isStaff(p.publishedEquipment) ? { staff: true as const } : {}) });
    if (skill === 'arcaneShield') {
      const shieldBonus = this.setActive(p, 'moonveil', 4) ? SET_MOON_SHIELD_BONUS : 0;
      const durationBonus = this.setActive(p, 'moonveil', 4) ? SET_MOON_SHIELD_DURATION_MS : 0;
      p.shieldAmount = Math.round(p.maxHp * (MAGE.shieldFraction + shieldBonus) * def.power);
      p.shieldUntil = now + def.durationMs + durationBonus;
      this.broadcastEffects(p, now);
    } else {
      p.lastCombatAt = now;
      p.spellLifestealBudget = Math.floor(p.maxHp * .04);
      const landedHits: { target: Character; amount: number; pvp: boolean }[] = [];
      let critRefund = false;
      const element: 'fire' | 'frost' | 'arcane' = skill === 'fireBolt' || skill === 'flameStorm' ? 'fire'
        : skill === 'frostBolt' || skill === 'frostStorm' || skill === 'frostNova' ? 'frost' : 'arcane';
      let arcaneSurge = 1;
      if (p.arcaneCharge >= ARCANE_CHARGE_MAX) {
        arcaneSurge = 1 + .15 * ARCANE_CHARGE_MAX;
        p.arcaneCharge = 0;
        this.sendArcane(p);
      }
      try {
        for (const target of targets) {
          // 前一个目标可能结束了切磋，必须逐个重新检查敌对关系。
          if (!this.mageTarget(p, target.id, now)) continue;
          const duel = target.kind === 'player' ? this.duels.pair(p.id, target.id, now) : undefined;
          const pvp = target.kind === 'player';
          const hitStats = pvp ? p.pvpStats : p.stats;
          const effects = talentEffects(p.classId, p.talents);
          const multiplier = skill === 'fireBolt' ? MAGE.fireDamage : skill === 'frostBolt' ? MAGE.frostDamage
            : skill === 'starfall' ? 2.1 : skill === 'frostStorm' ? 1.55 : skill === 'flameStorm' ? 1.25
            : skill === 'frostNova' ? .8 : MAGE.burstDamage;
          let amount = levelDamage(hitStats.damage, p.level) * multiplier * def.power * arcaneSurge * (pvp ? skill === 'starfall' || skill === 'frostStorm' || skill === 'flameStorm' || skill === 'frostNova' ? .75 : MAGE.pvpDamage : 1);
          const frost = p.profession.frostHit;
          const frostFire = skill === 'fireBolt' && frost?.target === target.id && frost.until > now;
          if (frostFire) amount *= 1.2;
          if (skill !== 'arcaneBurst' && p.moving) amount *= MOVING_STAFF_DAMAGE_MULTIPLIER;
          amount *= 1 + this.spellPower(p, skill, now, pvp, Boolean(duel));
          if (p.arcaneEmpowerUntil > now) amount *= 1.2;
          const critical = this.critRandom() < this.spellCritChance(p, now, pvp, Boolean(duel));
          if (critical) amount *= this.spellCritDamage(p, pvp);
          const rounded = Math.max(1, Math.round(amount));
          const dealt = this.dealDamage(p, target, rounded, now, undefined,
            { spell: skill, ...(critical ? { crit: true as const } : {}),
              ...(frostFire ? { comboStep: true as const } : {}),
              ...(arcaneSurge > 1 ? { overcharge: true as const } : {}) },
            SKILLS[skill].castMs ? 'ground' : 'ranged');
          if (dealt === false) continue;
          if (skill === 'frostBolt' && p.level >= 20) p.profession.frostHit = { target: target.id, until: now + 4000 };
          if (critical && p.level >= 25 && !critRefund) { this.gainMana(p, 5); critRefund = true; }
          this.stats.spellHits++;
          landedHits.push({ target, amount: dealt, pvp });
          if (!target.dead && (skill === 'frostBolt' || skill === 'frostStorm' || skill === 'frostNova') &&
            !(target.kind === 'monster' && target.monsterKind === 'ancientDragon') &&
            (!duel || this.duels.pair(p.id, target.id, now))) {
            const slowMs = skill === 'frostNova' ? def.durationMs : (pvp ? MAGE.frostPlayerMs : MAGE.frostMonsterMs);
            target.frostUntil = Math.max(target.frostUntil ?? 0, now + this.controlMs(target, slowMs * (1 + effects.controlPct), pvp));
            this.broadcastEffects(target, now);
          }
          if (!target.dead && skill === 'flameStorm' && target.kind === 'monster') {
            target.burn = { fromId: p.id, until: now + def.durationMs, nextAt: now + 1000,
              damage: Math.max(1, Math.round(levelDamage(hitStats.damage, p.level) * .1 * def.power)) };
            this.broadcastEffects(target, now);
          }
        }
      } finally { p.spellLifestealBudget = undefined; }
      if (landedHits.length) {
        if (p.magicElement && p.magicElement !== element && arcaneSurge === 1 && p.arcaneCharge < ARCANE_CHARGE_MAX) this.addArcaneCharge(p, 1);
        p.magicElement = element;
      }
      // 全额吸收仍算命中，但该目标没有实际扣血，不能再消耗它的护盾或触发最低 1 点回响。
      if (skill === 'arcaneBurst' && this.setActive(p, 'riftweaver', 6) && landedHits.length >= SET_RIFT_ECHO_MIN_TARGETS) {
        for (const hit of landedHits) {
          if (hit.target.dead || hit.amount === 0) continue;
          const echo = Math.max(1, Math.round(hit.amount * (hit.pvp ? SET_RIFT_ECHO_PVP_DAMAGE_MULTIPLIER : SET_RIFT_ECHO_DAMAGE_MULTIPLIER)));
          const dealt = this.applySetDamage(p, hit.target, echo, now, 'riftEcho');
          if (dealt > 0) this.setFx(p, 6, 'riftEcho', dealt);
        }
      }
    }
    this.sendMana(p); this.sendSkillState(p, now);
  }

  private gainMana(p: Player, amount: number): void {
    p.mana = Math.min(maxMana(p.classId, p.level, p.activePoints), p.mana + amount);
  }

  private tickMage(p: Player, now: number): void {
    if (p.frostUntil && p.frostUntil <= now) { p.frostUntil = undefined; this.broadcastEffects(p, now); }
    if (p.shieldUntil && p.shieldUntil <= now) {
      p.shieldUntil = p.shieldAmount = 0; this.broadcastEffects(p, now);
    }
    if (p.dead || p.disconnectedUntil !== null || p.classId !== 'mage') return;
    if (!p.lootWrites && now >= p.nextManaRegenAt) {
      p.nextManaRegenAt = now + 1000;
      const old = p.mana;
      p.mana = Math.min(maxMana(p.classId, p.level, p.activePoints), p.mana +
        ((now - p.lastCombatAt >= REGEN_DELAY_MS ? MAGE.idleRegen : MAGE.combatRegen) + p.stats.mage.manaRegen)
        * (1 + this.resourceRegenBonus(p)));
      if (p.mana !== old) this.sendMana(p);
    }
    const cast = p.mageCast;
    if (!cast || now < cast.until) return;
    if (p.lootWrites || p.motion || p.moving || p.path || !isStaff(p.publishedEquipment) ||
      !this.pathfinder.lineOfSight(p.x, p.z, cast.center.x, cast.center.z)) { this.cancelCast(p.id, now); return; }
    const burstEff = this.skillEff(p, cast.skill);
    const radius = (cast.skill === 'starfall' || cast.skill === 'frostStorm' ? 5 : MAGE.burstRadius) + burstEff.radiusBonus + (cast.skill !== 'starfall' && cast.skill !== 'frostStorm' && this.setActive(p, 'riftweaver', 4) ? SET_RIFT_RADIUS_BONUS : 0);
    const targets: Character[] = [];
    for (const cell of this.aoi.neighbors(this.aoi.cellAt(cast.center.x, cast.center.z))) for (const id of this.aoi.idsIn(cell)) {
      const target = this.mageTarget(p, id, now);
      if (target && Math.hypot(target.x - cast.center.x, target.z - cast.center.z) <= radius + (target.kind === 'monster' ? target.combatRadius : 0) &&
        this.pathfinder.lineOfSight(cast.center.x, cast.center.z, target.x, target.z) &&
        this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) targets.push(target);
    }
    targets.sort((a, b) => Math.hypot(a.x - cast.center.x, a.z - cast.center.z) - Math.hypot(b.x - cast.center.x, b.z - cast.center.z) || a.id - b.id);
    const baseTargets = cast.skill === 'starfall' || cast.skill === 'frostStorm' ? 6 : MAGE.burstTargets + (this.setActive(p, 'riftweaver', 4) ? SET_RIFT_TARGET_BONUS : 0);
    const selected = targets.slice(0, baseTargets + burstEff.targetsBonus);
    const pvp = selected.some(target => target.kind === 'player');
    const duel = selected.some(target => target.kind === 'player' && this.duels.pair(p.id, target.id, now));
    const cost = cast.cost ?? this.mageManaCost(p, cast.skill, now, pvp, duel);
    if (p.mana < cost) { this.cancelCast(p.id, now); return; }
    p.mageCast = undefined;
    this.messages.broadcastNear(p.id, { t: 'castState', id: p.id, castId: cast.id, cast: null });
    this.releaseMageSpell(p, cast.skill, now, cast.center, selected, cost);
  }

  private skillDestination(e: Character, direction: Point, distance: number, repel: boolean): Point {
    const finder = e.kind === 'monster' ? this.monsterPathfinder : this.pathfinder;
    const village = repel && e.kind === 'player' && e.faction ? villageAt(this.villages, e.x, e.z) : undefined;
    const invaded = village && e.kind === 'player' && village.faction !== e.faction ? village : undefined;
    return straightMotionDestination(e, direction, distance, (x, z, nx, nz) => finder.lineOfSight(x, z, nx, nz),
      repel ? point => {
        const nextVillage = villageAt(this.villages, point.x, point.z);
        // 已经入侵的玩家可在当前村内被推开或推出；不能从外面推进新的村区。
        return !!nextVillage && nextVillage !== invaded;
      } : undefined);
  }

  private startCombatMotion(e: Character, to: Point, skill: CombatMotion['skill'], now: number): void {
    if (e.kind === 'player') {
      // 位移只暂停追击与攻击，保留选敌意图，避免与在途的选敌请求相互覆盖。
      this.stopPlayer(e, 'motion'); this.cancelReload(e); this.interactions.cancel(e);
    } else { e.path = null; e.nextPathAt = now; }
    e.motion = { skill, from: { x: e.x, z: e.z }, to, start: now, until: now + SKILLS[skill].durationMs };
    if (e.kind === 'player') {
      e.staffStillSince = now;
      e.keyboardSettledThrough = Math.max(e.keyboardSettledThrough, e.motion.until);
    }
    e.moving = true;
    this.messages.broadcastNear(e.id, { t: 'combatMotion', id: e.id, motion: e.motion });
  }

  private updateCombatMotion(e: Character, now: number): void {
    const motion = e.motion;
    if (!motion) return;
    Object.assign(e, sampleCombatMotion(motion, now));
    e.moving = now < motion.until;
    if (!e.moving) {
      e.motion = undefined;
      // 位移期间不换目标，结束后立刻按最新仇恨重选，不等下一次决策。
      if (e.kind === 'monster') e.nextThinkAt = 0;
      if (e.kind === 'player' && motion.skill === 'charge') this.resolveCharge(e, now);
    }
    this.view.afterMove(e);
    if (!e.moving && e.kind === 'player' && motion.skill === 'jump') {
      const target = e.jumpMoveTarget;
      e.jumpMoveTarget = undefined;
      if (target && this.moveTo(e.id, target.x, target.z, now, target.keyboardAt !== undefined)) {
        e.jumpLandedAt = motion.until;
        e.keyboardAt = target.keyboardAt;
      }
    }
  }

  private nearQuestPoint(p: Player, point: Point): boolean {
    return Math.hypot(point.x - p.x, point.z - p.z) <= QUEST_INTERACTION_RANGE &&
      (insideSameHouse(this.map, p, point) || this.pathfinder.lineOfSight(p.x, p.z, point.x, point.z));
  }

  private contractComplete(progress: ContractProgress, offer: ContractOffer): boolean {
    return progress.count >= offer.required;
  }

  private refreshSupplyProgress(p: Player): boolean {
    let changed = false;
    const offers = questSnapshot(p.quests, p.characterId, p.level).offers;
    const totals = bagTotals(p.bag);
    for (const progress of p.quests.active) {
      const offer = offers[progress.slot];
      if (offer?.kind !== 'supply' || !offer.item) continue;
      const count = Math.min(offer.required, totals[offer.item] ?? 0);
      if (progress.count !== count) { progress.count = count; changed = true; }
    }
    return changed;
  }

  /** 永久敏捷改变时装备可用的余量也会改变。只截断超限值，不因加点或换装回复生命、法力。 */
  private refreshAttributes(p: Player): void {
    p.equipmentPoints = equipmentAttributes(p.classId, p.attributes, p.publishedEquipment, p.publishedGems, p.publishedBonus);
    p.activePoints = sumAttributes(p.attributes, p.equipmentPoints);
    const oldMax = p.maxHp;
    const life = 1 + bonusSummary(p.publishedBonus, p.publishedEquipment, p.classId, p.publishedAwaken).lifePct;
    const springHp = p.springBuffActive ? SPRING_BUFF.maxHp : 0;
    p.maxHp = Math.round(playerMaxHp(p.level, p.classId, p.activePoints) * life) + springHp;
    p.hp = Math.min(p.hp, p.maxHp);
    p.mana = Math.min(p.mana, maxMana(p.classId, p.level, p.activePoints));
    if (oldMax !== p.maxHp) this.messages.broadcastNear(p.id, { t: 'maxHpChanged', id: p.id,
      maxHp: Math.round(playerMaxHp(p.publishedLevel, p.classId, p.activePoints) * life) + springHp });
  }

  private sendAttributes(p: Player, requestId?: number): void {
    p.conn.send({ t: 'attributeState', classId: p.classId, level: p.publishedLevel, allocation: { ...p.attributes },
      ...(p.publishedGems.mainHand?.[0] && { weaponGem: p.publishedGems.mainHand[0] }),
      ...attributeStats(p.classId, p.publishedLevel, p.attributes, p.equipmentPoints),
      ...(requestId !== undefined && { requestId }) });
  }

  private sendTalents(p: Player, requestId?: number): void {
    const spent = Object.values(p.talents.investment).reduce((sum, rank) => sum + (rank || 0), 0);
    const maxPoints = talentPointsForLevel(p.publishedLevel);
    const message: TalentStateMessage = {
      t: 'talentState', classId: p.classId, level: p.publishedLevel,
      spec: p.talents.spec, investment: { ...p.talents.investment },
      spent, available: Math.max(0, maxPoints - spent), revision: p.talents.revision,
      learned: learnedSkills(p.classId, p.publishedLevel),
      ...(requestId !== undefined && { requestId }),
    };
    p.conn.send(message);
  }

  /** 天赋变更只在数据库确认后生效；属性和护甲上限按新状态重算，不回填生命或法力。 */
  private applyTalents(p: Player, next: TalentState): void {
    p.talents = { spec: next.spec, investment: { ...next.investment }, revision: next.revision };
    const effects = talentEffects(p.classId, p.talents);
    p.attributes = { ...sumAttributes(autoAttributesForLevel(p.classId, p.level), effects.attributes), revision: next.revision };
    p.learnedSkills = new Set(learnedSkills(p.classId, p.level));
    this.refreshAttributes(p);
    p.stats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.publishedLevel, effects.armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken);
    p.pvpStats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.publishedLevel, effects.armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken, true);
  }

  private talentBusy(p: Player, now: number, reject: (text: string) => void): boolean {
    if (p.dead || p.moving || p.motion || p.path || p.pendingTarget || p.queued || p.pathJobSeq !== null ||
      this.keyboardSteps.has(p) || now - p.lastCombatAt < REGEN_DELAY_MS ||
      now - p.lastPvpAt < PVP_DISCONNECT_MS || this.duels.opponentId(p.id)) {
      reject('请在存活、脱战并站定后学习天赋。');
      return true;
    }
    if (p.mageCast || p.profession.sequence || this.interactions.busy(p.id) || this.relics.channeling(p) || p.returnCast ||
      p.firearm.reloadUntil !== null) {
      reject('请先完成当前动作。');
      return true;
    }
    if (p.lootWrites || p.level !== p.publishedLevel || p.dragonClaims.size || this.military.ledger.busy(p.characterId)) {
      reject('正在保存角色，请稍后再试。');
      return true;
    }
    return false;
  }

  resetTalents(id: number, msg: import('@mmo/shared').ResetTalents, now = this.clock): void {
    const p = this.players.get(id);
    if (!p || p.disconnectedUntil !== null) return;
    const { conn } = p, { requestId } = msg;
    if (requestId <= (this.talentRequests.get(conn) ?? 0)) return;
    this.talentRequests.set(conn, requestId);
    const reject = (text: string) => { if (p.conn === conn) conn.send({ t: 'talentError', requestId, text }); };
    if (!p.talentStrict) return reject('当前角色使用旧技能规则，无法学习天赋。');
    if (this.talentBusy(p, now, reject)) return;
    if (msg.revision !== p.talents.revision) {
      this.sendTalents(p);
      return reject('天赋状态已变化，请重新学习。');
    }
    if (talentSpent(p.talents) <= 0) return reject('当前没有已投入的天赋点。');
    const next: TalentState = { spec: null, investment: {}, revision: p.talents.revision + 1 };
    this.transferLoot(p, { kind: 'talents', classId: p.classId, revision: p.talents.revision,
      spec: null, investment: {} }, now, (_id, _at, conflict) => {
      if (conflict) {
        this.applyTalents(p, conflict);
        this.sendTalents(p);
        this.sendAttributes(p);
        reject('天赋状态已变化，请重新学习。');
        return;
      }
      this.applyTalents(p, next);
      this.sendTalents(p, p.conn === conn ? requestId : undefined);
      this.sendAttributes(p);
    });
  }

  learnTalent(id: number, msg: import('@mmo/shared').LearnTalent, now = this.clock): void {
    const p = this.players.get(id);
    if (!p || p.disconnectedUntil !== null) return;
    const { conn } = p, { requestId } = msg;
    if (requestId <= (this.talentRequests.get(conn) ?? 0)) return;
    this.talentRequests.set(conn, requestId);
    const reject = (text: string) => { if (p.conn === conn) conn.send({ t: 'talentError', requestId, text }); };
    if (!p.talentStrict) return reject('当前角色使用旧技能规则，无法学习天赋。');
    if (this.talentBusy(p, now, reject)) return;
    if (msg.revision !== p.talents.revision) {
      this.sendTalents(p);
      return reject('天赋状态已变化，请重新学习。');
    }
    const problem = learnTalentProblem(p.classId, p.publishedLevel, p.talents, msg.nodeId, msg.count);
    if (problem) return reject(problem);
    const current = nodeRank(p.talents, msg.nodeId);
    const investment = { ...p.talents.investment, ...(current + msg.count > 0 && { [msg.nodeId]: current + msg.count }) };
    const next: TalentState = {
      spec: dominantTalentSpec(p.classId, investment), revision: p.talents.revision + 1, investment,
    };
    this.transferLoot(p, { kind: 'talents', classId: p.classId, revision: p.talents.revision,
      spec: next.spec, investment: next.investment }, now, (_id, _at, conflict) => {
      if (conflict) {
        this.applyTalents(p, conflict);
        this.sendTalents(p);
        this.sendAttributes(p);
        reject('天赋状态已变化，请重新学习。');
        return;
      }
      this.applyTalents(p, next);
      this.sendTalents(p, p.conn === conn ? requestId : undefined);
      this.sendAttributes(p);
    });
  }

  autoLearnTalents(id: number, msg: import('@mmo/shared').AutoLearnTalents, now = this.clock): void {
    const p = this.players.get(id);
    if (!p || p.disconnectedUntil !== null) return;
    const { conn } = p, { requestId } = msg;
    if (requestId <= (this.talentRequests.get(conn) ?? 0)) return;
    this.talentRequests.set(conn, requestId);
    const reject = (text: string) => { if (p.conn === conn) conn.send({ t: 'talentError', requestId, text }); };
    if (!p.talentStrict) return reject('当前角色使用旧技能规则，无法学习天赋。');
    if (this.talentBusy(p, now, reject)) return;
    if (msg.revision !== p.talents.revision) {
      this.sendTalents(p);
      return reject('天赋状态已变化，请重新学习。');
    }
    if (talentAvailable(p.classId, p.publishedLevel, p.talents) <= 0) return reject('没有可用的天赋点。');
    const learned = autoLearnTalentState(p.classId, p.publishedLevel, p.talents);
    if (!learned) return reject('没有可学习的推荐天赋。');
    const next: TalentState = {
      spec: dominantTalentSpec(p.classId, learned.investment), investment: { ...learned.investment }, revision: p.talents.revision + 1,
    };
    this.transferLoot(p, { kind: 'talents', classId: p.classId, revision: p.talents.revision,
      spec: next.spec, investment: next.investment }, now, (_id, _at, conflict) => {
      if (conflict) {
        this.applyTalents(p, conflict);
        this.sendTalents(p);
        this.sendAttributes(p);
        reject('天赋状态已变化，请重新学习。');
        return;
      }
      this.applyTalents(p, next);
      this.sendTalents(p, p.conn === conn ? requestId : undefined);
      this.sendAttributes(p);
    });
  }

  private sendProgression(p: Player): void {
    if (p.dragonClaims.size || p.level !== p.publishedLevel) return;
    p.conn.send({ t: 'progression', level: p.level, xp: p.xp });
    this.sendMana(p);
  }

  private sendQuests(p: Player): void {
    refreshWeeklyState(p.quests.weekly, p.level);
    refreshWeeklyBoard(p.quests.weekly, p.characterId, p.level);
    if (p.lootWrites) {
      p.questUpdatePending = true;
      return;
    }
    p.questUpdatePending = false;
    this.refreshSupplyProgress(p);
    this.refreshWeeklyProgress(p);
    p.conn.send({ t: 'quests', state: questSnapshot(p.quests, p.characterId, p.level) });
    p.conn.send({ t: 'festivalWorld', sparks: this.festivalWorldSparks });
  }

  private sendSkillState(p: Player, now: number): void {
    const cooldowns: Partial<Record<SkillId, number>> = {};
    for (const skill of Object.keys(SKILLS) as SkillId[]) {
      const until = p.skillCooldowns[skill];
      if (until && until > now) cooldowns[skill] = until;
    }
    p.conn.send({ t: 'skillState', cooldowns, ...(p.classId === 'mage' ? { spellReadyAt: p.spellReadyAt } : {}), effects: activeEffects(p, now) });
  }

  private broadcastEffects(p: Character, now: number): void {
    this.messages.broadcastNear(p.id, { t: 'effects', id: p.id, effects: activeEffects(p, now) });
  }

  private checkpoint(p: Player): void {
    this.persistence?.save(p.characterId, this.getSaveState(p.id)!);
  }

  useItem(id: number, item: ItemId, now: number, index?: number): boolean {
    const p = this.players.get(id);
    const def = ITEMS[item];
    if (!p || !def.usable) return false;
    if (def.useEffect === 'buildingBlueprint') return this.useBuildingBlueprint(p, item, now, index);
    if (def.useEffect === 'firework') return this.useSpringFirework(p, item, now, index);
    if (def.useEffect === 'returnScroll') {
      // 回城卷绑定归桥城初火台传送阵：只在野外使用，避免在安全区原地消耗或用来逃离战斗、切磋和物资交接。
      const blocked: UseErrorReason | null = p.dead ? 'dead'
        : p.lootWrites ? 'busy'
        : this.inSafeZone(p.x, p.z) ? 'safeZone'
        : this.duels.opponentId(id) ? 'duel'
        : this.relics.hasOrAcquiring(p) ? 'relic'
        : now - p.lastCombatAt < REGEN_DELAY_MS || now - p.lastPvpAt < PVP_DISCONNECT_MS ? 'inCombat'
        : p.returnCast || p.motion || p.mageCast || p.profession.sequence || this.interactions.busy(id) ||
          p.firearm.reloadUntil !== null || p.path || p.moving || p.pendingTarget || p.pathJobSeq !== null ||
          this.keyboardSteps.has(p) ? 'busy'
        : now < p.nextPotionAt || now < (p.returnScrollReadyAt ?? -Infinity) ? 'cooldown'
        : null;
      if (blocked) { p.conn.send({ t: 'useError', item, reason: blocked }); return false; }
    } else if (p.dead || p.lootWrites || now < p.nextPotionAt) return false;
    if (def.manaRestore && (p.classId !== 'mage' || p.mana >= maxMana(p.classId, p.level, p.activePoints))) return false;
    if ((def.heal || def.useEffect === 'rations') && p.hp >= p.maxHp) return false;
    if (item === 'bandage' && (p.path || p.pendingTarget || p.moving || now - p.lastCombatAt < REGEN_DELAY_MS)) return false;
    if (def.useEffect === 'rations' && now - p.lastCombatAt < REGEN_DELAY_MS) return false;
    let treasure: Point | undefined;
    if (def.useEffect === 'treasure') {
      treasure = this.map.sites?.objects
        .filter(o => o.kind === 'chest' && this.interactions.chests.get(o.id)?.phase === 'ready'
          && (!CHESTS[o.chest!].key || (bagTotals(p.bag)[CHESTS[o.chest!].key!] ?? 0) > 0))
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]?.at;
      if (!treasure) { p.conn.send({ t: 'useError', item, reason: 'noTreasure' }); return false; }
    }
    if (!takeFromBag(p.bag, item, 1, index)) return false;
    if (p.returnCast) this.cancelReturnCast(p, '使用物品打断了回城卷引导。');
    this.cancelCast(p.id, now);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.firearmBlockedUntil = Math.max(p.firearmBlockedUntil, now + ITEM_USE_LOCKOUT_MS);
    let healAmount = 0;
    if (def.manaRestore) {
      const restored = Math.round(def.manaRestore * (1 + p.stats.mage.manaPotionBonus));
      p.mana = Math.min(maxMana(p.classId, p.level, p.activePoints), p.mana + restored); this.stats.manaPotionsUsed++;
    } else if (def.heal) {
      const amount = Math.min(Math.round(def.heal * (1 + (p.stats.healingReceived ?? 0))), p.maxHp - p.hp);
      p.hp += amount;
      healAmount = amount;
      this.addHealThreat(p, p, amount, now);
    } else if (def.useEffect === 'rations') {
      p.rationsUntil = now + 10_000;
      p.nextRationAt = now + 1_000;
    } else if (def.useEffect === 'fireResist') {
      p.fireResistUntil = now + 30_000;
    } else if (def.useEffect === 'returnScroll') {
      p.returnScrollReadyAt = now + RETURN_SCROLL_COOLDOWN_MS;
      this.startReturnCast(p, now);
    }
    p.nextPotionAt = now + POTION_COOLDOWN_MS;
    if (treasure) this.transferLoot(p, { kind: 'inventory' }, now, () => {
      p.conn.send({ t: 'treasureHint', x: treasure.x, z: treasure.z, until: now + 60_000 });
    });
    else if (def.useEffect === 'rations' || def.useEffect === 'fireResist') {
      const until = def.useEffect === 'rations' ? p.rationsUntil! : p.fireResistUntil!;
      this.transferLoot(p, { kind: 'inventory' }, now, () => p.conn.send({ t: 'itemEffect', item, until }));
    }
    else this.commitInventory(p);
    if (healAmount) {
      // 绷带、食物与治疗药水共用回血逻辑，只有药水需要播放举瓶动作。
      const potion = item === 'potion' || item === 'greater_potion' || item === 'concentrated_potion';
      this.messages.broadcastNear(id, { t: 'heal', id, amount: healAmount, ...(potion ? { source: 'potion' as const } : {}) });
    }
    return true;
  }

  /** 消耗图纸并永久解锁账号；图纸扣除与解锁记录在同一事务中提交。 */
  private useBuildingBlueprint(p: Player, item: ItemId, now: number, index?: number): boolean {
    const blueprintId = BUILDING_BLUEPRINT_ITEM_IDS[item];
    if (!blueprintId) {
      p.conn.send({ t: 'useError', item, reason: 'blueprintInvalid' });
      return false;
    }
    if (p.dead) { p.conn.send({ t: 'useError', item, reason: 'dead' }); return false; }
    if (p.lootWrites || this.duels.opponentId(p.id) || this.relics.hasOrAcquiring(p)) {
      p.conn.send({ t: 'useError', item, reason: 'busy' });
      return false;
    }
    if (p.buildingUnlocks.includes(blueprintId)) {
      p.conn.send({ t: 'useError', item, reason: 'blueprintKnown' });
      return false;
    }
    if (p.accountId <= 0) {
      p.conn.send({ t: 'useError', item, reason: 'blueprintInvalid' });
      return false;
    }
    if (!takeFromBag(p.bag, item, 1, index)) return false;
    if (p.returnCast) this.cancelReturnCast(p, '使用物品打断了回城卷引导。');
    this.cancelCast(p.id, now);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.firearmBlockedUntil = Math.max(p.firearmBlockedUntil, now + ITEM_USE_LOCKOUT_MS);
    const next = unlockBuildingBlueprint(p.buildingUnlocks, blueprintId);
    this.transferLoot(p, { kind: 'blueprint', change: { accountId: p.accountId, blueprintId } }, now, () => {
      p.buildingUnlocks = next;
      p.conn.send({ t: 'buildingUnlocks', unlocked: next });
    });
    return true;
  }

  /** 燃放春节烟花：消耗 1 个，广播给附近玩家显示；1.5 秒冷却防止刷屏。 */
  private useSpringFirework(p: Player, item: ItemId, now: number, index?: number): boolean {
    if (p.dead) { p.conn.send({ t: 'useError', item, reason: 'dead' }); return false; }
    if (p.lootWrites) { p.conn.send({ t: 'useError', item, reason: 'busy' }); return false; }
    if (now < (p.springFireworkAt ?? -Infinity)) {
      p.conn.send({ t: 'useError', item, reason: 'cooldown' });
      return false;
    }
    if (!takeFromBag(p.bag, item, 1, index)) return false;
    if (p.returnCast) this.cancelReturnCast(p, '使用烟花打断了回城卷引导。');
    this.cancelCast(p.id, now);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    p.springFireworkAt = now + 1_500;
    this.transferLoot(p, { kind: 'inventory' }, now, () => {
      this.sendSpringFx('firework', p.x, p.z, { text: `${p.name} 燃放春节烟花` });
    });
    return true;
  }

  equip(id: number, item: ItemId, index?: number, requestId?: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    // 同款互换后原格物品编号不变，重放会换回旧装备。回执只发给原连接。
    if (p.returnCast) this.cancelReturnCast(p, '换装打断了回城卷引导。');
    const requests = this.equipRequests.get(p.conn) ?? { last: 0 };
    if (requestId !== undefined) {
      if (requestId <= requests.last) return false;
      requests.last = requestId;
      this.equipRequests.set(p.conn, requests);
    }
    const mainBefore = p.equipment.mainHand;
    if (p.dead || p.lootWrites || !canEquip(p.classId, p.publishedLevel, item, p.military?.rank) ||
      !equipFromBag(p.bag, p.equipment, p.equipmentAffixes, item, index, p.equipmentEnhance, p.socket, p.equipmentBonus, p.equipmentBlessing, p.equipmentSockets, p.equipmentGems, p.equipmentAwaken)) {
      if (requestId !== undefined) p.conn.send({ t: 'equipError', requestId,
        reason: p.dead ? 'dead' : p.lootWrites ? 'busy' : 'unavailable' });
      return false;
    }
    this.cancelCast(p.id);
    this.cancelReload(p);
    if (ITEMS[item].slot === 'mainHand' || p.equipment.mainHand !== mainBefore) this.mainHandChanged(p);
    this.commitInventory(p, () => {
      if (requestId !== undefined) requests.confirmed = requestId;
      this.sendFirearmState(p);
    });
    return true;
  }

  unequip(id: number, slot: EquipSlot = 'mainHand', expected?: ItemId): boolean {
    const p = this.players.get(id);
    const mainBefore = p?.equipment.mainHand;
    if (!p || p.dead || p.lootWrites ||
      !unequipToBag(p.bag, p.equipment, p.equipmentAffixes, slot, expected, p.equipmentEnhance, p.socket, p.equipmentBonus, p.equipmentBlessing, p.equipmentSockets, p.equipmentGems, p.equipmentAwaken)) return false;
    if (p.returnCast) this.cancelReturnCast(p, '换装打断了回城卷引导。');
    this.cancelCast(p.id);
    this.cancelReload(p);
    if (p.equipment.mainHand !== mainBefore) this.mainHandChanged(p);
    this.commitInventory(p, () => this.sendFirearmState(p));
    return true;
  }

  /** 换装成功时立即打断余段，不能等到下一段再比较物品编号，同款也可能是另一件。 */
  private mainHandChanged(p: Player): void {
    this.cancelTechnique(p, this.clock);
    p.firearm.charge = 0;
    p.firearm.chargeUntil = null;
    p.staffStillSince = this.clock;
  }

  sortInventory(id: number): void {
    const p = this.players.get(id);
    if (!p || p.dead || p.lootWrites) return;
    const before = p.bag.slots;
    sortBag(p.bag);
    if (before.length === p.bag.slots.length && p.bag.slots.every((slot, i) =>
      before[i]?.item === slot?.item && before[i]?.count === slot?.count &&
      sameGemList(stackGemList(before[i]), stackGemList(slot)) && (before[i]?.enhance ?? 0) === (slot?.enhance ?? 0) &&
      (before[i]?.blessing ?? 0) === (slot?.blessing ?? 0) &&
      (before[i]?.openedSockets ?? 0) === (slot?.openedSockets ?? 0) &&
      (before[i]?.bound === false) === (slot?.bound === false) &&
      sameAffixes(before[i]?.affixes, slot?.affixes) && sameBonusList(before[i]?.bonus, slot?.bonus))) {
      this.sendInventory(p);
    } else this.commitInventory(p);
  }

  /** 只交换两个完整格子。无效请求也回发权威背包，让客户端结束等待状态。 */
  swapInventory(id: number, from: number, to: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    if (p.lootWrites) return false;
    if (p.dead || !swapBagSlots(p.bag, from, to)) {
      this.sendInventory(p);
      return false;
    }
    this.commitInventory(p);
    return true;
  }

  discard(id: number, request: DiscardRequest, now: number): boolean {
    const p = this.players.get(id), key = readDiscardRequestId(request.requestId);
    if (!p || !key) return false;
    const previous = this.discardRequests.get(p.conn);
    // 同一连接不允许换会话前缀或倒退序号，重复请求不会再次扣物品或重复确认。
    if (previous && (previous.session !== key.session || key.sequence <= previous.sequence)) return false;
    this.discardRequests.set(p.conn, key);
    const reject = (reason: DiscardErrorReason): false => {
      p.conn.send({ t: 'discardError', requestId: request.requestId, reason });
      return false;
    };
    if (p.dead) return reject('dead');
    if (p.lootWrites) return reject('busy');
    if (p.path || p.moving || p.pendingTarget || p.queued || p.pathJobSeq !== null) return reject('moving');
    if (now - p.lastCombatAt < REGEN_DELAY_MS || now - p.lastPvpAt < PVP_DISCONNECT_MS) return reject('combat');
    if (now < p.nextDiscardAt) return reject('cooldown');
    const bag = prepareDiscard(p.bag, request);
    if (!bag) return reject('changed');
    const point = discardPosition(this.map, p, (x, z) => this.pathfinder.lineOfSight(p.x, p.z, x, z));
    if (!point) return reject('noSpace');
    p.nextDiscardAt = now + DISCARD_COOLDOWN_MS;
    const discarded = p.bag.slots[request.index];
    p.bag = bag;
    const stack: LootStack = { ownerId: p.characterId, item: request.item, count: request.count,
      ...(discarded?.affixes?.length ? { affixes: [...discarded.affixes] } : {}),
      ...(discarded?.bonus?.length ? { bonus: discarded.bonus.map(entry => ({ ...entry })) } : {}),
      ...packGemFields(stackGemList(discarded)),
      ...(discarded?.enhance ? { enhance: discarded.enhance } : {}),
      ...(discarded?.blessing ? { blessing: discarded.blessing } : {}),
      ...(discarded?.openedSockets ? { openedSockets: discarded.openedSockets } : {}),
      ...(discarded?.awaken ? { awaken: discarded.awaken } : {}),
      ...point, exclusiveMs: 0, lifetimeMs: DROP_LIFETIME_MS };
    this.transferLoot(p, { kind: 'discard', stacks: [stack] }, now, (transferId, settledAt) => {
      this.restoreLoot({ ...stack, key: lootKey(transferId, stack.item), settledAt,
        publicAt: settledAt, expiresAt: settledAt + DROP_LIFETIME_MS });
      p.discarded = { requestId: request.requestId, item: request.item, count: request.count };
    });
    return true;
  }

  /**
   * 玩家向商人买 count 个 item，返回是否买成了。
   * 要活着、站在商人旁边、金币够、背包放得下；要么全买成，要么一个都不买。
   */
  buy(id: number, item: ItemId, count: number): boolean {
    const p = this.players.get(id);
    if (!p || !this.canTrade(p) || buyProblem(bagTotals(p.bag), item, count, p.bag.slots) !== null) return false;
    p.bag.gold -= ITEMS[item].buyPrice! * count;
    this.growth.gold(p, 'shop', -ITEMS[item].buyPrice! * count);
    this.growth.produced(p, 'shop', item, count);
    if (ITEMS[item].slot && this.bonusRandom) {
      for (let i = 0; i < count; i++) putInBag(p.bag, item, 1, undefined, 0, undefined, rollBonusList(item, this.bonusRandom));
    } else putInBag(p.bag, item, count);
    this.stats.bought += count;
    this.commitInventory(p);
    return true;
  }

  /** 玩家把背包里的物品卖给商人；右键出售可以指定准确的格子。 */
  sell(id: number, item: ItemId, count: number, index?: number, expectedEnhance = 0): boolean {
    const p = this.players.get(id);
    if (!p || !this.canTrade(p) || sellProblem(bagTotals(p.bag), item, count) !== null) return false;
    const stack = index === undefined ? null : p.bag.slots[index];
    if (ITEMS[item].slot && (index === undefined || count !== 1 || stack?.item !== item ||
      (stack.enhance ?? 0) !== expectedEnhance)) return false;
    if (stack && expectedEnhance !== 0 && (stack.enhance ?? 0) !== expectedEnhance) return false;
    const next = copyBag(p.bag);
    if (!takeFromBag(next, item, count, index)) return false;
    // 多颗宝石按实际宝石类型逐颗退回；空间不足时整笔出售失败，不吞宝石。
    for (const gem of stack ? stackGemList(stack) : []) if (putInBag(next, gem, 1) !== 1) return false;
    next.gold += ITEMS[item].sellPrice! * count;
    p.bag = next;
    this.growth.gold(p, 'shop', ITEMS[item].sellPrice! * count);
    this.stats.sold += count;
    this.commitInventory(p);
    return true;
  }

  militaryCraft(id: number, msg: MilitaryCraft, now = this.clock): void {
    const p = this.players.get(id);
    if (!p || p.disconnectedUntil !== null) return;
    const { conn } = p, { requestId } = msg;
    if (requestId <= (this.craftRequests.get(conn) ?? 0)) return;
    this.craftRequests.set(conn, requestId);
    const reply = (text: string, ok = false) => {
      if (conn === p.conn) conn.send({ t: 'militaryCraftResult', requestId, ok, text });
    };
    if (p.dead || !p.faction || !this.nearQuestPoint(p, mentorPosition(this.map.size, p.faction)))
      return reply('请到本村战团导师身边制作。');
    if (p.moving || p.motion || p.path || p.pendingTarget || p.queued || p.pathJobSeq !== null || p.mageCast ||
      now - p.lastCombatAt < REGEN_DELAY_MS) return reply('请先脱战并站定。');
    if (p.lootWrites || this.military.ledger.busy(p.characterId)) return reply('正在保存上一笔操作，请稍后再试。');
    const result = craftMilitary({ bag: p.bag, merit: p.assets.merit, classId: p.classId,
      level: p.publishedLevel, rank: p.military?.rank }, msg, this.bonusRandom);
    if (typeof result === 'string') return reply(result);
    const goldChange = result.bag.gold - p.bag.gold;
    const stage = { classId: p.classId, level: p.publishedLevel };
    p.bag = result.bag;
    p.assets = { ...p.assets, merit: result.merit };
    this.transferLoot(p, { kind: 'village', assets: p.assets }, now, () => {
      this.growth.gold(stage, 'militaryCraft', goldChange);
      this.growth.produced(stage, 'militaryCraft', msg.item);
      this.publishMerit(p);
      reply(result.action + '成功，' + ITEMS[msg.item].name + '已放入行囊。', true);
    });
  }

  militaryAction(id: number, msg: MilitaryRequest): void {
    const p = this.players.get(id);
    if (p && p.disconnectedUntil === null) this.military.request(p, msg);
  }

  villageAction(id: number, msg: VillageMessage, now = this.clock): void {
    const p = this.players.get(id);
    if (!p?.faction || p.dead || p.disconnectedUntil !== null) return;
    this.cancelCast(p.id, now);
    if (msg.t === 'relic') {
      this.interactions.cancel(p);
      this.relics.request(p, msg, now);
      return;
    }
    const hint = (text: string) => p.conn.send({ t: 'villageHint', text });
    if (msg.t !== 'openWarehouse' && p.lootWrites) { hint('正在保存上一笔操作，请稍后再试。'); return; }
    if (msg.t === 'meritExchange') {
      if (!this.nearQuestPoint(p, mentorPosition(this.map.size, p.faction))) { hint('请到本村导师身边兑换。'); return; }
      const next = exchangeMerit(p.bag, p.assets.merit, msg.offer, p.classId, p.publishedLevel, p.military?.rank, this.bonusRandom);
      if (!next) { hint('请检查职业、等级、军衔、功勋和行囊空间。'); return; }
      for (const {item, count} of next.offer.items) this.growth.produced(p, 'merit', item, count);
      p.bag = next.bag;
      p.assets = { ...p.assets, merit: next.merit };
      this.transferLoot(p, { kind: 'village', assets: p.assets }, now, () => {
        this.publishMerit(p); hint('兑换成功，物品已放入行囊。');
      });
      return;
    }
    const warehouse = this.warehouses.find(
      (w) => Math.hypot(p.x - w.x, p.z - w.z) <= WAREHOUSE_RANGE,
    );
    if (!warehouse) { hint('请到仓库管理员身边使用仓库。'); return; }
    const sendBank = () => p.conn.send({ t: 'warehouseState', bank: copyBag(p.assets.bank) });
    if (msg.t === 'openWarehouse') {
      if (p.lootWrites) p.awaitingWarehouse = true;
      else sendBank();
      return;
    }
    if (msg.t === 'buyWarehouseSlot') {
      const capacity = p.assets.bank.capacity ?? WAREHOUSE_BASE_SIZE;
      const problem = warehouseUpgradeProblem(p.bag.gold, capacity);
      if (problem === 'max') { hint(`仓库已达到 ${WAREHOUSE_MAX_SIZE} 格上限。`); return; }
      if (problem === 'gold') { hint(`金币不足，扩容下一格需要 ${warehouseSlotPrice(capacity)} 金币。`); return; }
      const price = warehouseSlotPrice(capacity);
      p.bag.gold -= price;
      this.growth.gold(p, 'warehouse', -price);
      p.assets = { ...p.assets, bank: { ...p.assets.bank, capacity: capacity + 1 } };
      this.transferLoot(p, { kind: 'village', assets: p.assets }, now, () => {
        p.warehouseChange = { item: 'gold', amount: -price };
        sendBank();
        hint(`仓库扩容成功，当前 ${capacity + 1} 格。`);
      });
      return;
    }
    const next = warehouseTransfer(p.bag, p.assets.bank, msg);
    if (!next) { hint('格子内容已变动，或剩余容量不足。'); return; }
    p.bag = next.bag;
    p.assets = { ...p.assets, bank: next.bank };
    this.transferLoot(p, { kind: 'village', assets: p.assets }, now, () => {
      p.warehouseChange = { item: msg.item, amount: msg.direction === 'deposit' ? -msg.count : msg.count };
      sendBank();
    });
  }

  private publishMerit(p: Player): void {
    p.publishedMerit = { balance: p.assets.merit, earned: p.assets.earned };
    p.conn.send({ t: 'merit', ...p.publishedMerit });
    const title = honorTitle(p.assets.earned);
    if (title === p.publishedHonor) return;
    p.publishedHonor = title;
    this.messages.broadcastNear(p.id, { t: 'honor', id: p.id, title });
  }

  private canTrade(p: Player): boolean {
    return !p.dead && p.lootWrites === 0 && this.merchants.some((m) => Math.hypot(m.x - p.x, m.z - p.z) <= SHOP_RANGE);
  }

  /**
   * 在 (x, z) 的地上放一堆物品，返回它的 id。
   * 过一小会儿才能捡，没人捡的话到时间自己消失。
   */
  spawnDrop(item: ItemId, count: number, x: number, z: number, now: number,
    affixes?: readonly Affix[], noCredit = false, partyEligibleIds?: readonly number[],
    reservedFor?: { characterId: number; until: number }, enhance = 0,
    bonus?: readonly BonusAffix[], blessing = 0, openedSockets = 0, awaken = 0): number {
    // 贴墙的回退点取整后可能越过墙角。即使斜对面的格子可走，也要能从原位直达。
    const rx = round2(x), rz = round2(z);
    const canRound = isWalkable(this.map, rx, rz) && this.pathfinder.lineOfSight(x, z, rx, rz);
    const drop: Drop = {
      kind: 'drop',
      id: this.nextId++,
      x: canRound ? rx : x,
      z: canRound ? rz : z,
      item,
      count,
      ...(affixes?.length ? { affixes: [...affixes] } : {}),
      ...(bonus?.length ? { bonus: [...bonus] } : {}),
      ...(enhance > 0 ? { enhance } : {}),
      ...(blessing > 0 ? { blessing } : {}),
      ...(openedSockets > 0 ? { openedSockets } : {}),
      ...(awaken > 0 ? { awaken } : {}),
      pickableAt: now + DROP_PICKUP_DELAY_MS,
      expireAt: now + DROP_LIFETIME_MS,
      ...(noCredit ? { noCredit: true } : {}),
      ...(partyEligibleIds?.length ? { partyEligibleIds: [...partyEligibleIds], partyPublicAt: now + PARTY_LOOT_PRIORITY_MS } : {}),
      ...(reservedFor ? { reservedFor: { ...reservedFor } } : {}),
    };
    this.addDrop(drop);
    return drop.id;
  }

  restoreLoot(stack: SavedLootStack): void {
    const { key, ownerId, item, count, x, z, settledAt, affixes, bonus, enhance, blessing, openedSockets, awaken } = stack;
    const publicAt = stack.publicAt ?? settledAt + PVP_LOOT_EXCLUSIVE_MS;
    const expiresAt = stack.expiresAt ?? settledAt + DROP_LIFETIME_MS;
    // 新落地的堆只带相对时长，读库的堆带绝对时间；两条路径都换算成服务器时钟。
    const partyIds = stack.partyEligibleIds ?? stack.party?.eligibleIds;
    const partyPublicAt = stack.partyPublicAt ?? (stack.party ? settledAt + stack.party.publicMs : undefined);
    const reservedFor = stack.reservedFor
      ?? (stack.party?.reserved ? { characterId: stack.party.reserved.characterId, until: settledAt + stack.party.reserved.reservedMs } : undefined);
    this.addDrop({
      kind: 'drop', id: this.nextId++, x, z, item, count,
      ...(affixes?.length ? { affixes: [...affixes] } : {}),
      ...(bonus?.length ? { bonus: [...bonus] } : {}),
      ...(enhance ? { enhance } : {}), ...packGemFields(stackGemList(stack)),
      ...(blessing ? { blessing } : {}),
      ...(openedSockets ? { openedSockets } : {}),
      ...(awaken ? { awaken } : {}),
      pickableAt: settledAt + DROP_PICKUP_DELAY_MS,
      expireAt: expiresAt,
      persistent: { key, ownerId, publicAt, reserved: false, ownerOnly: publicAt >= expiresAt },
      ...(partyIds?.length ? { partyEligibleIds: [...partyIds] } : {}),
      ...(partyIds?.length && partyPublicAt !== undefined ? { partyPublicAt } : {}),
      ...(reservedFor ? { reservedFor: { ...reservedFor } } : {}),
    });
  }

  private addDrop(drop: Drop): void {
    if (drop.persistent) this.persistentDrops.add(drop);
    else this.drops.set(drop.id, drop);
    this.dropGrid.add(drop, this.clock);
    this.trackPickupCells(drop, 1);
    this.entities.set(drop.id, drop);
    this.stats.dropped++;
    this.view.addToView(drop);
  }

  /** 手动放置时建立局部固定栖息地；世界初始化传入共享的生态区候选表。 */
  /** 精锐词缀抽取：独立随机源，不消耗掉落随机数。10 级起 1 条，25 级起 2 条。 */
  private rollEliteAffixes(level: number): MonsterAffixId[] {
    if (level < 10) return [];
    const pool: MonsterAffixId[] = ['berserk', 'armored', 'swift', 'elemental', 'shielded', 'summoner', 'thorns', 'vampiric'];
    const result: MonsterAffixId[] = [];
    const count = level >= 25 ? 2 : 1;
    while (result.length < count && pool.length) {
      const index = Math.min(pool.length - 1, Math.floor(this.affixRandom() * pool.length));
      result.push(...pool.splice(index, 1));
    }
    return result;
  }

  spawnMonster(x: number, z: number, monsterKind: RegularMonsterKind = 'wolf', level = 1,
    habitat?: MonsterHabitat | null, elite = false, relicGuard = false,
    special?: { rare?: boolean; rareId?: string; memeSlot?: MonsterQuadrantId; surge?: boolean; hunter?: boolean; clone?: boolean; cloneOf?: string; ownerId?: number; cloneHpRatio?: number; cloneDamageRatio?: number; allianceBoss?: number; bossHp?: number }): number {
    const id = this.nextId++;
    const definition = MONSTERS[monsterKind];
    const rare = special?.rare === true, surge = special?.surge === true, hunter = special?.hunter === true;
    const clone = special?.clone === true;
    // 梗怪刷新位每次入场都随机抽一只：物种由刷新位定下，名字、机制和等级随抽到的名册走。
    const rareSpawn = rare ? (special?.rareId ? MONSTER_RARE_SPAWNS.find(entry => entry.id === special.rareId)
      : special?.memeSlot ? this.drawMemeSlot(special.memeSlot, monsterKind) : undefined) : undefined;
    const safeLevel = Math.max(1, Math.min(30, Math.floor(rareSpawn?.level ?? level)));
    const maxHpBase = monsterMaxHp(monsterKind, safeLevel);
    const meme = rareSpawn?.meme;
    const ranged = meme === 'ranged';
    // 键盘侠和蓝瘦香菇都能隔着一段距离出手，停步距离要跟着放宽，不能贴到近战位才停。
    const memeReach = meme ? Math.max(MEME_MONSTER_ATTACKS[meme].reach ?? 0, ranged ? MEME_MONSTER_TUNING.ranged.reach : 0) : 0;
    // 普通怪按已解锁的等级技能计算最长近战衔接距离；远程直线与地面技能不把怪物拉远。
    const normalReach = meme ? 0 : Math.max(0, ...unlockedMonsterSkills(monsterKind, safeLevel).map(skill => skill.reach ?? 0));
    const reach = meme ? memeReach : normalReach;
    const affixes: MonsterAffixId[] = elite && !rare && !relicGuard ? this.rollEliteAffixes(safeLevel) : [];
    const affixHp = affixes.reduce((value, id) => value * (MONSTER_AFFIXES[id].hpMult ?? 1), 1);
    const affixDamage = affixes.reduce((value, id) => value * (MONSTER_AFFIXES[id].damageMult ?? 1), 1);
    const affixSpeed = affixes.reduce((value, id) => value * (MONSTER_AFFIXES[id].speedMult ?? 1), 1);
    // 稀有感沿用精锐奖励路径，生命和伤害再高一档；涌动怪保持普通数值。
    const hpScale = rare ? 1.6 : hunter ? AFK_HUNTER.hpMultiplier : elite ? 1.35 : 1;
    const colossus = !meme && unlockedMonsterSkills(monsterKind, safeLevel).some(skill => skill.passive === 'colossus');
    const damageScale = (rare ? 1.25 : hunter ? AFK_HUNTER.damageMultiplier : elite ? 1.2 : 1) * affixDamage *
      (ranged ? MEME_MONSTER_TUNING.ranged.damageMultiplier : 1) *
      (meme === 'boast' ? MEME_MONSTER_TUNING.boast.damageMultiplier : 1);
    // 显眼包的满血加成不算进基础伤害，挨一下后按 baseDamage 恢复。
    const boast = meme === 'boast' ? MEME_MONSTER_TUNING.boast.damageMultiplier : 1;
    // 分身与召唤物按原怪同级数值打折，重生、公告和独特机制都不继承。
    const cloneHp = clone ? (special?.cloneHpRatio ?? MEME_MONSTER_TUNING.split.hpRatio) : 1;
    const cloneDamage = clone ? (special?.cloneDamageRatio ?? MEME_MONSTER_TUNING.split.damageRatio) : 1;
    const hp = special?.bossHp ? Math.max(1, Math.floor(special.bossHp))
      : Math.round(maxHpBase * hpScale * cloneHp * affixHp * (colossus ? 1.15 : 1));
    const damage = Math.round(monsterDamage(monsterKind, safeLevel) * damageScale * cloneDamage);
    const monster: Monster = {
      kind: 'monster',
      id,
      ...(relicGuard && { relicGuard: true as const }),
      ...(rare && { rare: true as const }),
      ...(surge && { surge: true as const }),
      ...(hunter && { hunter: true as const }),
      ...(clone && { clone: true as const }),
      ...(special?.allianceBoss !== undefined && { allianceBoss: special.allianceBoss }),
      ...(rareSpawn?.meme ? { meme: rareSpawn.meme, memeTaunt: rareSpawn.taunt } : {}),
      ...(special?.memeSlot && rareSpawn ? { memeSlot: special.memeSlot, memeId: rareSpawn.id } : {}),
      ...(meme === 'ambush' ? { ambushReady: true } : {}),
      ...(meme === 'boast' ? { boasting: true } : {}),
      name: relicGuard ? '北二桥遗迹守卫'
        : clone ? `${special?.cloneOf ?? '复读机'}·分身`
        : rare ? `${rareSpawn?.meme ? '梗怪' : '稀有'}·${rareSpawn?.name ?? definition.name}`
        : hunter ? AFK_HUNTER.name
        : elite ? `精锐·${affixes.length ? affixes.map(id => MONSTER_AFFIXES[id].name).join('') + '·' : ''}${definition.name}` : definition.name,
      ...(affixes.length ? { affixes } : {}),
      ...(special?.ownerId !== undefined ? { ownerId: special.ownerId } : {}),
      ...(clone ? { minion: true as const } : {}),
      skillReady: {},
      monsterBuffs: [],
      passiveUsed: {},
      monsterKind,
      level: safeLevel,
      ...(elite || rare ? { elite: true, rewards: new BattleContributions() } : {}),
      x,
      z,
      path: null,
      pathIndex: 0,
      maxHp: hp,
      hp,
      attackDamage: damage,
      baseDamage: Math.round(damage / boast),
      attackIntervalMs: MONSTER_ATTACK_INTERVAL_MS,
      moveSpeed: (hunter ? AFK_HUNTER.speed : definition.speed) * affixSpeed,
      aggroRadius: hunter ? AFK_HUNTER.aggroRadius : meme === 'ambush' ? MEME_MONSTER_TUNING.ambush.aggroRadius : MONSTER_AGGRO_RADIUS,
      // 键盘侠的射程同时作用于停步距离，免得它贴到近战位才出手。
      stopDistance: MONSTER_STOP_DISTANCE + definition.combatRadius + reach,
      reach: reach || undefined,
      combatRadius: definition.combatRadius,
      separationRadius: definition.separationRadius,
      habitat: relicGuard || surge || hunter || clone ? null : habitat ?? (this.habitatPlanner ??= new MonsterHabitatPlanner(this.map)).local({ x, z }),
      // 提前声明，避免首次交战或死亡后给部分怪物动态加字段，拖慢整批 AI 更新。
      recovery: undefined,
      contributions: new Map(),
      threat: new Map(), lastAttacked: new Map(), threatSwitchAt: 0, tauntUntil: 0, tauntBy: null,
      bossCast: null,
      nextBossSkillAt: 0,
      nextBossSkill: 'breath',
      moving: false,
      dead: false,
      targetId: 0,
      nextAttackAt: 0,
      attackStep: 0,
      respawnAt: 0,
      homeX: x,
      homeZ: z,
      ai: 'idle',
      inWorld: true,
      nextThinkAt: -1,
      nextPathAt: 0,
      chaseX: x,
      chaseZ: z,
      hideAt: 0,
    };
    this.monsters.push(monster);
    this.monstersById.set(id, monster);
    this.entities.set(id, monster);
    this.monsterHomes.add(id, x, z);
    this.view.addToView(monster);
    if (rareSpawn) this.rareById.set(id, rareSpawn);
    return id;
  }

  private spawnRelicGuard(at: Point): number {
    const old = this.relicGuard;
    if (old) {
      if (old.inWorld) this.removeFromView(old, false);
      this.monsterHomes.remove(old.id);
      this.entities.delete(old.id);
      this.monstersById.delete(old.id);
      this.monsters.splice(this.monsters.indexOf(old), 1);
    }
    const id = this.spawnMonster(at.x, at.z, 'skullGhost', RELIC.guardLevel, undefined, false, true);
    this.relicGuard = this.monstersById.get(id);
    return id;
  }

  /** 远古巨龙守在南三桥，不参与普通怪物配额。 */
  spawnWorldBoss(cycle: DragonCycle = { defeats: 0, defeatedAt: null }, now = this.clock,
    level = this.dragonLevelForSpawn()): number | undefined {
    if (this.boss) return this.boss.id;
    if (!bridgeById(this.map, this.map.expansion ? 'south3' : 'middle')) return undefined;
    this.dragon.restore(cycle);
    const wall = this.wallClock();
    // 本窗口已经被击败过就等到下一个钟点；否则（包括重启打断的战斗）直接开一场新的。
    const sleeping = cycle.defeatedAt !== null && cycle.defeatedAt >= dragonWindowStart(wall);
    this.dragon.awaken(level);
    if (sleeping) this.dragon.sleep(this.toWorldTime(nextDragonSpawnAt(wall)));
    return this.createDragon(now, level, sleeping);
  }

  /** 按墙钟推导下一个刷新钟点并开启调度。启动入口调用；测试不调用就不会触发刷新。 */
  scheduleDragonByClock(): number {
    this.dragonNextSpawnAt = this.toWorldTime(nextDragonSpawnAt(this.wallClock()));
    return this.dragonNextSpawnAt;
  }

  /** 世界难度：在线玩家等级前几名的平均；没有玩家在线时沿用上一场的等级。 */
  private dragonLevelForSpawn(): number {
    const levels = [...this.players.values()].map((p) => p.level);
    return levels.length ? dragonLevelFor(levels) : this.dragon.status.level;
  }

  /** 墙钟时间换算成世界时间，两边都以毫秒计。 */
  private toWorldTime(wall: number): number {
    return wall - this.wallClock() + this.clock;
  }

  private createDragon(now: number, level: number, sleeping: boolean): number {
    const bridge = bridgeById(this.map, this.map.expansion ? 'south3' : 'middle')!;
    const stats = dragonStats(level);
    const id = this.nextId++;
    const x = bridge.x + bridge.w / 2;
    const z = bridge.z + bridge.d / 2;
    const monster: Monster = {
      kind: 'monster', id, name: ANCIENT_DRAGON.name, monsterKind: 'ancientDragon', level,
      x, z, homeX: x, homeZ: z, path: null, pathIndex: 0,
      maxHp: stats.maxHp, hp: sleeping ? 0 : stats.maxHp,
      attackDamage: stats.damage, attackIntervalMs: ANCIENT_DRAGON.attackIntervalMs,
      moveSpeed: 0, aggroRadius: ANCIENT_DRAGON.aggroRadius, stopDistance: ATTACK_RANGE + ANCIENT_DRAGON.combatRadius,
      combatRadius: ANCIENT_DRAGON.combatRadius, separationRadius: 1.4, habitat: null,
      contributions: new Map(), rewards: this.dragon.contributions, bossCast: null,
      threat: new Map(), lastAttacked: new Map(), threatSwitchAt: 0, tauntUntil: 0, tauntBy: null,
      nextBossSkillAt: now + ANCIENT_DRAGON.skillIntervalMs, nextBossSkill: 'breath',
      moving: false, dead: sleeping, targetId: 0, nextAttackAt: 0, attackStep: 0, respawnAt: 0,
      ai: 'idle', inWorld: !sleeping, nextThinkAt: Infinity, nextPathAt: Infinity,
      chaseX: x, chaseZ: z, hideAt: 0,
    };
    this.boss = monster;
    this.monsters.push(monster);
    this.monstersById.set(id, monster);
    this.entities.set(id, monster);
    this.monsterHomes.add(id, x, z);
    if (!sleeping) this.view.addToView(monster);
    return id;
  }

  /** 到点刷新：移除旧龙（包括没打完的那场），按当前世界难度生成新的一只并全图公告。 */
  private updateDragonSchedule(now: number): void {
    if (!(this.dragonNextSpawnAt > 0) || !bridgeById(this.map, this.map.expansion ? 'south3' : 'middle')) return;
    if (now < this.dragonNextSpawnAt) {
      if (!this.dragonWarned && now >= this.dragonNextSpawnAt - ANCIENT_DRAGON.warnMs) {
        this.dragonWarned = true;
        this.messages.broadcastAll(this.chat.systemNotice(`${ANCIENT_DRAGON.name}将在 5 分钟后刷新。`));
      }
      return;
    }
    // 旧场次还在等数据库确认时不能覆盖状态或贡献；确认后再补开当前窗口。
    if (this.dragon.status.phase === 'settling') return;
    this.dragonWarned = false;
    this.dragonNextSpawnAt = this.toWorldTime(nextDragonSpawnAt(this.wallClock()));
    this.removeDragon();
    const level = this.dragonLevelForSpawn();
    this.dragon.awaken(level);
    this.createDragon(now, level, false);
    const status = this.dragon.status;
    this.messages.broadcastAll({ t: 'bossStatus', status, notice: this.chat.systemNotice(`${ANCIENT_DRAGON.name}已在南三桥刷新（${level} 级）。`) });
  }

  private removeDragon(): void {
    const boss = this.boss;
    if (!boss) return;
    if (boss.bossCast) this.messages.broadcastNear(boss.id, { t: 'bossCast', id: boss.id, cast: null });
    if (boss.inWorld) this.removeFromView(boss, false);
    this.monsterHomes.remove(boss.id);
    this.entities.delete(boss.id);
    this.monstersById.delete(boss.id);
    this.monsters.splice(this.monsters.indexOf(boss), 1);
    this.boss = undefined;
    this.dragon.reset();
    this.dragonLastEngagedAt = null;
  }

  /** 脱战回满血：本场贡献和仇恨作废，狂暴计时重新开始。 */
  private resetDragonFight(boss: Monster): void {
    const amount = boss.maxHp - boss.hp;
    boss.hp = boss.maxHp;
    boss.targetId = 0;
    boss.phase = 1;
    boss.staggerUntil = undefined;
    boss.staggerDamageMult = undefined;
    boss.bossCast = null;
    boss.nextBossSkill = 'breath';
    boss.nextBossSkillAt = 0;
    this.messages.broadcastNear(boss.id, { t: 'bossCast', id: boss.id, cast: null });
    clearThreat(boss);
    this.dragonLastEngagedAt = null;
    if (this.dragon.reset()) this.messages.broadcastAll({ t: 'bossStatus', status: this.dragon.status });
    if (amount > 0) this.messages.broadcastNear(boss.id, { t: 'heal', id: boss.id, amount });
  }

  restoreDragonRewards(rewards: readonly DragonReward[]): void {
    this.dragon.remember(rewards);
  }

  /** 按墙钟推导下一次涌动钟点并开启调度；只有启动入口调用，测试不调用就不会触发。 */
  scheduleRiftSurge(): number {
    this.riftSurgeNextAt = this.toWorldTime(nextRiftSurgeAt(this.wallClock()));
    return this.riftSurgeNextAt;
  }

  /** 按墙钟安排裂隙前线；只有正式入口调用，测试可按需调用或传入自定义热点。 */
  scheduleFrontline(sites?: readonly FrontlineSite[]): number {
    return this.frontline.schedule(this.wallClock(), this.clock, sites);
  }

  /** 返回下一次裂隙前线的开启时刻（世界时钟）。 */
  get frontlineNextAt(): number { return this.frontline.nextStartsAt; }

  /** 裂隙涌动：到点在裂隙石阵刷出一批临时恶魔，持续一段时间后全部移除。 */
  private updateRiftSurge(now: number): void {
    if (!(this.riftSurgeNextAt > 0)) return;
    if (this.riftSurgeIds.length && now >= this.riftSurgeUntil) this.endRiftSurge();
    if (now >= this.riftSurgeNextAt) {
      this.startRiftSurge(now);
      this.riftSurgeNextAt = this.toWorldTime(nextRiftSurgeAt(this.wallClock()));
      this.riftSurgeWarned = false;
      return;
    }
    if (!this.riftSurgeWarned && now >= this.riftSurgeNextAt - RIFT_SURGE.warnMs) {
      this.riftSurgeWarned = true;
      this.announceSystem(`${RIFT_SURGE.name}将在 ${Math.round(RIFT_SURGE.warnMs / 60_000)} 分钟后出现在${RIFT_SURGE.site}。`);
    }
  }

  private startRiftSurge(now: number): void {
    const site = this.map.expansion?.discoveries.find(entry => entry.name === RIFT_SURGE.site);
    if (!site) return;
    const random = mulberry32(this.map.seed ^ Math.imul(++this.riftSurgeRounds, 0x9e3779b1));
    const candidates: Point[] = [];
    for (let z = Math.max(0, Math.floor(site.z - RIFT_SURGE.radius)); z <= Math.min(this.map.size - 1, site.z + RIFT_SURGE.radius); z++) {
      for (let x = Math.max(0, Math.floor(site.x - RIFT_SURGE.radius)); x <= Math.min(this.map.size - 1, site.x + RIFT_SURGE.radius); x++) {
        const point = { x: x + .5, z: z + .5 };
        if (Math.hypot(point.x - site.x, point.z - site.z) > RIFT_SURGE.radius
          || !isWalkable(this.map, point.x, point.z) || this.inSafeZone(point.x, point.z)) continue;
        candidates.push(point);
      }
    }
    // 用地图种子推导的随机源打乱，位置可复现，也不占用掉落随机序列。
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
    }
    const taken: Point[] = [];
    for (const point of candidates) {
      if (taken.length >= RIFT_SURGE.count) break;
      if (taken.some(p => Math.hypot(p.x - point.x, p.z - point.z) < 4)) continue;
      taken.push(point);
      const level = RIFT_SURGE.minLevel + Math.floor(random() * (RIFT_SURGE.maxLevel - RIFT_SURGE.minLevel + 1));
      this.riftSurgeIds.push(this.spawnMonster(point.x, point.z, 'demon', level, null, false, false, { surge: true }));
    }
    if (!this.riftSurgeIds.length) return;
    this.riftSurgeUntil = now + RIFT_SURGE.durationMs;
    this.announceSystem(`${RIFT_SURGE.name}：${taken.length} 只裂隙恶魔出现在${RIFT_SURGE.site}（${RIFT_SURGE.minLevel}–${RIFT_SURGE.maxLevel} 级）。`);
  }

  private endRiftSurge(): void {
    for (const id of this.riftSurgeIds) {
      const monster = this.monstersById.get(id);
      if (!monster) continue;
      if (monster.inWorld) this.removeFromView(monster, false);
      this.monsterHomes.remove(id);
      this.entities.delete(id);
      this.monstersById.delete(id);
      const index = this.monsters.indexOf(monster);
      if (index >= 0) this.monsters.splice(index, 1);
      monster.inWorld = false;
    }
    const count = this.riftSurgeIds.length;
    this.riftSurgeIds = [];
    this.riftSurgeUntil = 0;
    if (count) this.announceSystem(`${RIFT_SURGE.name}已经平息。`);
  }

  /** 开启挂机猎手调度；只有启动入口调用，测试和单世界对局不调用就不会触发。 */
  scheduleAfkHunter(idleMs: number = AFK_HUNTER.idleMs): void {
    this.afkHunterEnabled = true;
    this.afkHunterIdleMs = idleMs;
  }

  /** 记录一次玩家操作。挂机猎手只按服务器时钟判断，不信客户端上报的活跃状态。 */
  noteInput(playerId: number, now: number = this.clock): void {
    const p = this.players.get(playerId);
    if (p) p.lastInputAt = now;
  }

  /** 挂机猎手：玩家连续没有操作时，在他附近刷一只主动索敌的怪，直到它被击败或到点消散。 */
  private updateAfkHunter(now: number): void {
    if (!this.afkHunterEnabled) return;
    for (const [id, state] of this.afkHunters) {
      const monster = this.monstersById.get(id);
      const target = this.players.get(state.playerId);
      const stale = !monster || now >= state.until || !target || target.dead || target.disconnectedUntil !== null
        // 玩家跑到别处就别再跟着，避免猎手跟着一路追进村庄或过河。
        || Math.hypot(target.x - monster.x, target.z - monster.z) > MONSTER_LEASH_RADIUS
        || (monster.dead && now >= monster.hideAt);
      if (stale) this.removeAfkHunter(id);
    }
    if (now < this.afkHunterScanAt) return;
    this.afkHunterScanAt = now + 2000;
    if (this.afkHunters.size >= AFK_HUNTER.maxActive) return;
    const hunted = new Set([...this.afkHunters.values()].map(state => state.playerId));
    for (const p of this.players.values()) {
      if (p.dead || p.disconnectedUntil !== null || hunted.has(p.id)) continue;
      if (now - p.lastInputAt < this.afkHunterIdleMs) continue;
      if ((this.afkHunterCooldowns.get(p.id) ?? 0) > now) continue;
      // 安全区里的玩家不受影响：本村休息是正常玩法，不算挂机。
      if (this.inSafeZone(p.x, p.z)) continue;
      const point = this.afkHunterPoint(p);
      if (!point) continue;
      const id = this.spawnMonster(point.x, point.z, 'wolf', p.level, null, false, false, { hunter: true });
      this.afkHunters.set(id, { playerId: p.id, until: now + AFK_HUNTER.durationMs });
      this.afkHunterCooldowns.set(p.id, now + AFK_HUNTER.cooldownMs);
      p.conn.send(this.chat.systemNotice(`${AFK_HUNTER.name}出现了：长时间没有操作。`));
      if (this.afkHunters.size >= AFK_HUNTER.maxActive) break;
    }
  }

  /** 刷出点必须可走、能直视玩家且不在安全区，否则玩家会被卡在墙后的怪身上。 */
  private afkHunterPoint(p: Player): Point | undefined {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + (p.id % 7) * .37;
      const radius = AFK_HUNTER.minRadius + (i % 3) * (AFK_HUNTER.maxRadius - AFK_HUNTER.minRadius) / 2;
      const x = p.x + Math.cos(angle) * radius, z = p.z + Math.sin(angle) * radius;
      if (x < 1 || z < 1 || x >= this.map.size - 1 || z >= this.map.size - 1) continue;
      if (!isWalkable(this.map, x, z) || this.inSafeZone(x, z)) continue;
      if (!this.pathfinder.lineOfSight(x, z, p.x, p.z)) continue;
      if (this.monsters.some(m => !m.dead && Math.hypot(m.x - x, m.z - z) < 2)) continue;
      return { x, z };
    }
    return undefined;
  }

  /** 梗怪台词只发给能看到它的连接，不让整张地图刷屏。 */
  private tellNear(m: Monster, text: string): void {
    for (const p of this.playersNear(m)) p.conn.send(this.chat.systemNotice(text));
  }

  /** 梗怪的特殊出手喊一句；同一只怪 6 秒内只喊一次，连击不会刷屏。 */
  private memeStrike(m: Monster, text: string): void {
    if ((m.memeLineAt ?? 0) > this.clock) return;
    m.memeLineAt = this.clock + 6000;
    this.tellNear(m, text);
  }

  /**
   * 梗怪刷新位随机抽一只：同象限同物种里优先抽当前不在场的，全部在场时才允许重复。
   * 物种由刷新位固定，换的只是名字、机制和等级，模型和位置不受影响。
   */
  private drawMemeSlot(quadrant: MonsterQuadrantId, kind: RegularMonsterKind, exclude?: Monster): MemeMonsterSpawn {
    const pool = memeMonsterPool(quadrant, kind);
    const alive = new Set<string>();
    for (const m of this.monsters) {
      if (m === exclude || m.dead || !m.memeId || m.memeSlot !== quadrant) continue;
      alive.add(m.memeId);
    }
    const free = pool.filter(entry => !alive.has(entry.id));
    const list = free.length ? free : pool;
    return list[Math.min(list.length - 1, Math.floor(this.memeRandom() * list.length))]!;
  }

  /** 梗怪的数值：生命和伤害按稀有精英加成，射程、索敌和停步距离随机制变化。 */
  private memeStats(kind: RegularMonsterKind, entry: MemeMonsterSpawn):
    { maxHp: number; damage: number; baseDamage: number; reach: number; aggroRadius: number; stopDistance: number } {
    const tuning = MEME_MONSTER_TUNING;
    const reach = Math.max(MEME_MONSTER_ATTACKS[entry.meme].reach ?? 0, entry.meme === 'ranged' ? tuning.ranged.reach : 0);
    const boast = entry.meme === 'boast' ? tuning.boast.damageMultiplier : 1;
    const damage = Math.round(monsterDamage(kind, entry.level) * 1.25 *
      (entry.meme === 'ranged' ? tuning.ranged.damageMultiplier : 1) * boast);
    return {
      maxHp: Math.round(monsterMaxHp(kind, entry.level) * 1.6),
      damage,
      baseDamage: Math.round(damage / boast),
      reach,
      aggroRadius: entry.meme === 'ambush' ? tuning.ambush.aggroRadius : MONSTER_AGGRO_RADIUS,
      stopDistance: MONSTER_STOP_DISTANCE + MONSTERS[kind].combatRadius + reach,
    };
  }

  /** 梗怪重生时换一只：名字、机制、等级和数值按新抽到的名册重算，位置由栖息地随机点给出。 */
  private dressMemeSlot(m: Monster): void {
    const slot = m.memeSlot;
    // 巨龙没有刷新位；梗怪位只会是普通物种。
    if (!slot || m.monsterKind === 'ancientDragon') return;
    const entry = this.drawMemeSlot(slot, m.monsterKind, m);
    const stats = this.memeStats(m.monsterKind, entry);
    m.memeId = entry.id;
    m.name = `梗怪·${entry.name}`;
    m.meme = entry.meme;
    m.memeTaunt = entry.taunt;
    m.level = entry.level;
    m.maxHp = stats.maxHp;
    m.hp = stats.maxHp;
    m.attackDamage = stats.damage;
    m.baseDamage = stats.baseDamage;
    m.aggroRadius = stats.aggroRadius;
    m.stopDistance = stats.stopDistance;
    m.reach = stats.reach || undefined;
    m.ambushReady = entry.meme === 'ambush';
    m.boasting = entry.meme === 'boast';
    m.laststood = false;
    m.laststandUntil = undefined;
    m.lazyAt = 0;
    m.lazyUntil = undefined;
    m.woken = false;
    m.clumsyStrikes = 0;
    m.nightowlAt = undefined;
    this.rareById.set(m.id, entry);
  }

  /** 受击后的梗怪反应：显眼包挨打就萜，电子木鱼敲四下回一点血。 */
  private memeOnDamaged(m: Monster): void {
    if (m.clone || m.dead || m.hp <= 0) return;
    if (m.meme === 'boast' && m.boasting) {
      m.boasting = false;
      m.attackDamage = m.baseDamage ?? m.attackDamage;
      this.memeStrike(m, `「${m.name}」挨了一下就不吹了。`);
    } else if (m.meme === 'bounce') {
      const tuning = MEME_MONSTER_TUNING.bounce;
      m.taps = (m.taps ?? 0) + 1;
      if (m.taps % tuning.everyHits !== 0) return;
      const before = m.hp;
      m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * tuning.healRatio));
      if (m.hp <= before) return;
      this.messages.broadcastNear(m.id, { t: 'heal', id: m.id, amount: m.hp - before });
      this.memeStrike(m, `「${m.name}」敲了一下木鱼：功德+1，生命回复。`);
    }
  }

  /**
   * 复读机和芭比Q的死亡效果。分身只出现在可走、能直视且不在安全区的位置；
   * 爆炸走普通伤害结算，安全区里的玩家不会被炸到。
   */
  private memeDeath(m: Monster, now: number): void {
    if (m.clone || m.monsterKind === 'ancientDragon') return;
    if (m.meme === 'split') {
      const tuning = MEME_MONSTER_TUNING.split;
      for (let i = 0; i < tuning.count; i++) {
        const angle = (i / tuning.count) * Math.PI * 2 + (m.id % 7) * .37;
        const x = m.x + Math.cos(angle) * tuning.radius, z = m.z + Math.sin(angle) * tuning.radius;
        if (!isWalkable(this.map, x, z) || this.inSafeZone(x, z)) continue;
        if (!this.pathfinder.lineOfSight(m.x, m.z, x, z)) continue;
        if (this.monsters.some(other => !other.dead && Math.hypot(other.x - x, other.z - z) < 1)) continue;
        const id = this.spawnMonster(x, z, m.monsterKind, m.level, null, false, false, { clone: true, cloneOf: m.name });
        this.memeClones.add(id);
      }
    } else if (m.meme === 'explode') {
      const tuning = MEME_MONSTER_TUNING.explode;
      const damage = Math.max(1, Math.round(m.maxHp * tuning.damageRatio));
      for (const p of this.playersNear(m)) {
        if (p.dead || p.disconnectedUntil !== null) continue;
        if (Math.hypot(p.x - m.x, p.z - m.z) > tuning.radius) continue;
        if (!this.pathfinder.lineOfSight(m.x, m.z, p.x, p.z)) continue;
        this.dealDamage(m, p, damage, now, undefined, {}, 'ground');
      }
    }
  }

  /**
   * 梗怪的生命阈值事件：破防、真香干饭、难受想哭、躺平。每次刷新只触发一次，
   * 只改这只怪自己的普攻和周围玩家，不改变伤害计算本身。
   */
  private memeThreshold(m: Monster, now: number): void {
    if (m.clone || m.dead || m.hp <= 0) return;
    const ratio = m.hp / m.maxHp;
    if (m.meme === 'enrage' && !m.enraged && ratio <= MEME_MONSTER_TUNING.enrage.hpRatio) {
      m.enraged = true;
      m.attackDamage = Math.max(1, Math.round((m.baseDamage ?? m.attackDamage) * MEME_MONSTER_TUNING.enrage.damageMultiplier));
      this.tellNear(m, `「${m.name}」破防了：普攻更痛，别再站桩。`);
    } else if (m.meme === 'feast' && !m.feasted && ratio <= MEME_MONSTER_TUNING.feast.hpRatio) {
      const tuning = MEME_MONSTER_TUNING.feast;
      m.feasted = true;
      const before = m.hp;
      m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * tuning.healRatio));
      this.messages.broadcastNear(m.id, { t: 'heal', id: m.id, amount: m.hp - before });
      m.attackDamage = Math.max(1, Math.round((m.baseDamage ?? m.attackDamage) * tuning.damageMultiplier));
      this.tellNear(m, `「${m.name}」真香：当场干了一碗饭，生命回复、普攻更痛。`);
    } else if (m.meme === 'wail' && !m.wailed && ratio <= MEME_MONSTER_TUNING.wail.hpRatio) {
      const tuning = MEME_MONSTER_TUNING.wail;
      m.wailed = true;
      this.tellNear(m, `「${m.name}」哭了出来：附近的你蓝瘦香菇，走不动道。`);
      for (const p of this.playersNear(m)) {
        if (p.dead || p.disconnectedUntil !== null) continue;
        if (Math.hypot(p.x - m.x, p.z - m.z) > tuning.radius) continue;
        p.frostUntil = Math.max(p.frostUntil ?? 0, now + tuning.slowMs);
        p.conn.send(this.chat.systemNotice(`你被「${m.name}」哭得难受想哭：移动减速 ${Math.round(tuning.slowMs / 1000)} 秒。`));
      }
    } else if (m.meme === 'slack' && !m.slacked && ratio <= MEME_MONSTER_TUNING.slack.hpRatio) {
      const tuning = MEME_MONSTER_TUNING.slack;
      m.slacked = true;
      m.slackUntil = now + tuning.durationMs;
      this.tellNear(m, `「${m.name}」就地躺平：${Math.round(tuning.durationMs / 1000)} 秒不还手，但打它更痛。`);
    } else if (m.meme === 'laststand' && !m.laststood && ratio <= MEME_MONSTER_TUNING.laststand.hpRatio) {
      const tuning = MEME_MONSTER_TUNING.laststand;
      m.laststood = true;
      m.laststandUntil = now + tuning.durationMs;
      this.tellNear(m, `「${m.name}」硬气了：${(tuning.durationMs / 1000).toFixed(1)} 秒内不吃伤害。`);
    }
  }

  /** 杠精反伤：按减伤前的近战伤害计算，封顶攻击者最大生命的 5%，不递归触发反甲。 */
  private reflectMemeThorns(m: Monster, attacker: Player, raw: number, now: number): void {
    const damage = thornsDamage(raw, MEME_MONSTER_TUNING.thorns.rate, attacker.maxHp, false, false);
    // 挨了近战就安排一次抬杠反击，冷却期间不重复安排。
    const riposte = MEME_MONSTER_TUNING.thorns.riposte;
    if ((m.nextRiposteAt ?? 0) <= now) {
      m.riposteAt = now + riposte.delayMs;
      m.nextRiposteAt = now + riposte.cooldownMs;
    }
    if (damage <= 0 || attacker.dead || this.inSafeZone(attacker.x, attacker.z)) return;
    attacker.hp = Math.max(0, attacker.hp - damage);
    attacker.lastAttacker = m.id;
    attacker.attackedAt = attacker.lastCombatAt = now;
    this.stats.hits++;
    this.messages.broadcastNear(attacker.id, { t: 'hit', from: m.id, to: attacker.id, damage, skillFx: { thorns: true } });
    if (attacker.hp === 0) this.kill(attacker, m, now);
  }

  /** 复读机分身不复活，尸体消失后直接移除，避免长局里不断堆积。 */
  private updateMemeClones(now: number): void {
    if (!this.memeClones.size) return;
    for (const id of this.memeClones) {
      const monster = this.monstersById.get(id);
      if (monster && (!monster.dead || now < monster.hideAt)) continue;
      if (monster) {
        if (monster.inWorld) this.removeFromView(monster, false);
        this.monsterHomes.remove(id);
        this.entities.delete(id);
        this.monstersById.delete(id);
        const index = this.monsters.indexOf(monster);
        if (index >= 0) this.monsters.splice(index, 1);
        monster.inWorld = false;
      }
      this.memeClones.delete(id);
    }
  }

  private removeAfkHunter(id: number): void {
    const monster = this.monstersById.get(id);
    if (monster) {
      if (monster.inWorld) this.removeFromView(monster, false);
      this.monsterHomes.remove(id);
      this.entities.delete(id);
      this.monstersById.delete(id);
      const index = this.monsters.indexOf(monster);
      if (index >= 0) this.monsters.splice(index, 1);
      monster.inWorld = false;
    }
    this.afkHunters.delete(id);
  }

  /** 位置规划只在初始化执行；返回实际生成数量，由启动入口报告缺额。 */
  spawnMonsters(count: number, seed: number = this.map.seed): number {
    const { spawns, habitats } = (this.habitatPlanner ??= new MonsterHabitatPlanner(this.map)).plan(count, seed);
    this.spawnHints = spawns.map(({ kind, x, z, level, elite }) => ({ kind, x, z, level, ...(elite ? { elite: true as const } : {}) }));
    for (const point of spawns) this.spawnMonster(point.x, point.z, point.kind, point.level,
      point.habitatId ? habitats.get(point.habitatId) : undefined, point.elite === true, false,
      point.rare ? { rare: true, rareId: point.rareId, memeSlot: point.memeSlot } : undefined);
    return spawns.length;
  }

  /** 同一栖息地存活数降到一半以下时，普通怪的死亡冷却缩短，避免清场后长时间无怪可打。 */
  private respawnDelayScale(m: Monster): number {
    if (m.rare || m.memeId || !m.habitat) return 1;
    let alive = 0, total = 0;
    for (const other of this.monsters) {
      if (other.habitat !== m.habitat || other.clone || other.minion || other.hunter || other.surge || other.relicGuard) continue;
      total++;
      if (!other.dead) alive++;
    }
    return total >= 3 && alive / total <= MONSTER_RESPAWN_PRESSURE_RATIO ? MONSTER_RESPAWN_PRESSURE_SCALE : 1;
  }

  /** 打开或关闭地图时登记；打开时立即回一份怪物标记，关闭后不再推送。 */
  setMapMonstersOpen(id: number, open: boolean, now = this.clock): void {
    const p = this.players.get(id);
    if (!p) return;
    if (!open) {
      this.mapMonsterViewers.delete(id);
      if (!this.mapMonsterViewers.size) this.nextMapMonstersAt = 0;
      return;
    }
    this.mapMonsterViewers.add(id);
    const last = this.mapMonsterRequestAt.get(p) ?? -Infinity;
    if (now - last < 250) {
      // 刚关闭又立刻打开时不允许刷包，但要在节流窗口结束时补发一次，避免地图一直空白。
      const at = last + 250;
      this.nextMapMonstersAt = this.nextMapMonstersAt ? Math.min(this.nextMapMonstersAt, at) : at;
      return;
    }
    this.nextMapMonstersAt = now + MAP_MONSTER_REFRESH_MS;
    this.mapMonsterRequestAt.set(p, now);
    p.conn.send({ t: 'mapMonsters', now, marks: this.mapMonsterMarks() });
  }

  private sendMapMonsters(now: number): void {
    if (!this.mapMonsterViewers.size) return;
    if (now < this.nextMapMonstersAt) return;
    this.nextMapMonstersAt = now + MAP_MONSTER_REFRESH_MS;
    const marks = this.mapMonsterMarks();
    for (const id of this.mapMonsterViewers) {
      const p = this.players.get(id);
      if (!p) { this.mapMonsterViewers.delete(id); continue; }
      if (p.disconnectedUntil !== null) continue;
      p.conn.send({ t: 'mapMonsters', now, marks });
    }
  }

  /** 常驻怪物全量标记 + 稀有/梗怪的死亡倒计时；分身、召唤、猎手、首领等临时实体不进地图。 */
  private mapMonsterMarks(): MapMonsterMark[] {
    const marks: MapMonsterMark[] = [];
    for (const m of this.monsters) {
      if (m.eventKind || !m.habitat || m.monsterKind === 'ancientDragon' || m.clone || m.minion || m.hunter || m.relicGuard ||
        m.surge || m.trialId !== undefined || m.allianceBoss !== undefined) continue;
      if (m.dead && !m.rare) continue;
      const kind = REGULAR_MONSTER_KINDS.indexOf(m.monsterKind);
      if (kind < 0) continue;
      let flags = 0;
      if (m.elite) flags |= MAP_MONSTER_ELITE;
      if (m.rare) flags |= MAP_MONSTER_RARE;
      const base: MapMonsterMark = [m.id, kind, Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10, m.level, flags];
      if (m.dead) {
        if (!Number.isFinite(m.respawnAt)) continue;
        marks.push([base[0], base[1], base[2], base[3], base[4], base[5], Math.round(m.respawnAt)]);
      } else marks.push(base);
    }
    return marks;
  }

  private canRespawnMonster(monster: Monster, point: Point): boolean {
    const close = (x: number, z: number, margin: number) => (x - point.x) ** 2 + (z - point.z) ** 2 < margin ** 2;
    const spacing = (other: Monster) => (monster.habitat?.starterVillage && other.level >= 7)
      || (other.habitat?.starterVillage && monster.level >= 7) ? STARTER_HIGH_LEVEL_MARGIN : MONSTER_SPAWN_SPACING;
    // 从候选点查完整 AOI，死亡位置与新位置可能相距很远，也不能漏掉第 97 名玩家。
    for (const cell of this.aoi.neighbors(this.aoi.cellAt(point.x, point.z))) for (const id of this.aoi.idsIn(cell)) {
      const entity = this.entities.get(id);
      if (!entity || entity.kind === 'drop' || entity.dead || id === monster.id) continue;
      if (close(entity.x, entity.z, entity.kind === 'player' ? MONSTER_RESPAWN_PLAYER_MARGIN : spacing(entity))) return false;
    }
    for (const cell of this.monsterHomes.neighbors(this.monsterHomes.cellAt(point.x, point.z))) for (const id of this.monsterHomes.idsIn(cell)) {
      const other = this.monstersById.get(id)!;
      if (id === monster.id) continue;
      const margin = spacing(other);
      // 死亡期间也保留驻点间距，避免先刷新的怪占满后来者的栖息地，造成永久缺额。
      if (close(other.homeX, other.homeZ, margin)) return false;
    }
    return true;
  }

  /** 推进一个固定步长（1 / TICK_RATE 秒）。now 是这个 tick 对应的服务器时间。 */
  tick(now: number): void {
    this.simulate(now);
    this.publisher.publish(now, this.tickCount);
  }

  private simulate(now: number): void {
    const start = performance.now();
    if (now - this.clock > TICK_MS + .001) this.skipKeyboardTime(now - TICK_MS);
    this.clock = now;
    if (this.skillHistory.size || this.skillCursor) this.expireCooldowns(now);
    this.tickCount++;
    if (this.tickCount % 20 === 1) this.military.roll(now);
    this.duels.tick(now);
    this.parties.tick(now);
    if (this.tickCount % 100 === 1) this.platforms.tick(now);
    for (const m of this.monsters) {
      if (!m.dead) this.updateCombatMotion(m, now);
      if (!m.dead) this.tickBleed(m, now);
      if (!m.dead) this.tickMonsterBurn(m, now);
      if (m.frostUntil && m.frostUntil <= now) { m.frostUntil = undefined; this.broadcastEffects(m, now); }
      if (m.brokenArmorUntil && m.brokenArmorUntil <= now) { m.brokenArmorUntil = undefined; this.broadcastEffects(m, now); }
    }
    for (const p of this.players.values()) if (!p.dead) this.updateCombatMotion(p, now);
    this.processPathQueue(now);
    const pathsDone = performance.now();
    this.updateDragonSchedule(now);
    this.updateRiftSurge(now);
    this.frontline.update(now);
    this.arena.update(now);
    this.updateAfkHunter(now);
    this.updateMemeClones(now);
    this.updateBosses(now);
    this.tickSpringEvent(now);
    this.ai.update(this.monsters, now);
    this.sendMapMonsters(now);
    this.tickMonsterZones(now);
    if (this.tickCount % 10 === 0) { this.pruneThreat(); this.sendThreatStates(now); }
    const monstersDone = performance.now();
    this.dropGrid.publishDue(now);
    this.planPickUps(now);
    const pickupsDone = performance.now();

    const profile = this.profile;
    for (const p of this.players.values()) {
      const stateAt = profile?.playerState.start() ?? -1;
      if (p.disconnectedUntil === null && this.tickCount % TICK_RATE === p.id % TICK_RATE)
        this.growth.sample(p, !p.dead && (!!p.path || !!p.motion || p.moving || now - p.lastCombatAt < 5000));
      this.expireEffects(p, now);
      if (!p.dead) { this.tickBleed(p, now); this.tickPlayerMonsterStatuses(p, now); }
      this.tickMage(p, now);
      this.tickProfession(p, now);
      if (!p.dead) this.tickReviveCast(p, now);
      this.updatePvpHeat(p, now);
      this.frontline.tickPlayer(p, now, DT);
      if (p.dead) {
        if (now >= p.respawnAt && p.lootWrites === 0) this.respawn(p, now);
        profile?.playerState.finish(stateAt);
        continue;
      }
      this.tickReturnCast(p, now);
      if (!this.players.has(p.id) || p.dead) { profile?.playerState.finish(stateAt); continue; }
      const sets = this.effectsFor(p);
      if (sets[4]) this.updateSetShield(p, now);
      if (sets[6]) this.updateDragonBlood(p, now);
      if (p.setRuntime.oathShieldUntil > 0 && p.setRuntime.oathShieldUntil <= now) {
        p.setRuntime.oathShield = 0;
        p.setRuntime.oathShieldUntil = 0;
        this.sendSetState(p, now);
      }
      if (p.setRuntime.dragonBloodUntil > 0 && p.setRuntime.dragonBloodUntil <= now) {
        p.setRuntime.dragonBloodUntil = 0;
        this.sendSetState(p, now);
      }
      if (p.setRuntime.sundrakeUntil > 0 && p.setRuntime.sundrakeUntil <= now) {
        p.setRuntime.sundrakeUntil = 0;
        this.sendSetState(p, now);
      }
      profile?.playerState.finish(stateAt);
      if (p.disconnectedUntil !== null || p.motion) continue;
      if (p.rationsUntil && now >= (p.nextRationAt ?? Infinity)) {
        if (now <= p.rationsUntil) {
          const amount = Math.min(Math.round(3 * (1 + (p.stats.healingReceived ?? 0))), p.maxHp - p.hp);
          if (amount > 0) { p.hp += amount; this.messages.broadcastNear(p.id, { t: 'heal', id: p.id, amount }); }
        }
        p.nextRationAt = now + 1000;
        if (now >= p.rationsUntil || p.hp >= p.maxHp) p.rationsUntil = p.nextRationAt = undefined;
      }
      if (p.path && (!this.keyboardSteps.size || !this.keyboardSteps.has(p))) {
        const movedAt = profile?.movement.start() ?? -1;
        // 落地可能发生在两个 tick 之间，空中的那部分时间已经算进了跳跃。
        const speed = this.playerSpeedFactor(p, now);
        if (p.keyboardAt !== undefined) {
          const until = Math.min(now, p.keyboardAt + (p.keyboardRemainingMs ?? TICK_MS));
          p.moving = stepMover(p, keyboardDistance(p.keyboardAt, until, speed));
          p.keyboardAt = until;
          p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, until);
        } else {
          const dt = p.jumpLandedAt === undefined ? DT : Math.min(DT, (now - p.jumpLandedAt) / 1000);
          p.moving = stepMover(p, MOVE_SPEED * speed * dt);
        }
        profile?.movement.finish(movedAt);
        this.view.afterMove(p);
      }
      if (p.keyboardRemainingMs !== undefined) p.keyboardRemainingMs = undefined;
      if (p.jumpLandedAt !== undefined) p.jumpLandedAt = undefined;
      // 本步只有计划中的胜者能捡到；仍按移动后的真实位置重新核对距离与视线。
      if (this.plannedPickers.size && p.lootWrites === 0 && this.plannedPickers.has(p)) this.pickUpNearby(p, now);
      const combatAt = profile?.combat.start() ?? -1;
      if (p.firearm.reloadUntil !== null || p.firearm.charge || isPistol(p.publishedEquipment)) this.updateFirearm(p, now);
      if (p.targetId !== 0 && (!p.manualAttack || p.manualAttackUntil > now)) this.playerAttack(p, now);
      else if (p.targetId === 0 && p.manualAttackUntil > now) this.playerMissAttack(p, now);
      profile?.combat.finish(combatAt);
      if (this.tickCount % 10 === p.id % 10) this.checkPatrols(p, now);
    }

    const playersDone = performance.now();
    // 本帧的所有攻击结算后再检查到期，避免恰好第六秒命中时先松手再握紧。
    for (const p of this.players.values()) {
      if (p.combatStanceUntil !== undefined && p.combatStanceUntil <= now) this.setCombatStance(p, undefined);
      this.interactions.tickVillageRest(p, now, this.villages);
    }
    this.duels.tick(now);
    this.relics.tick(now);
    this.interactions.tick(now);
    this.expireDrops(now);
    if (this.pvpDirty || this.tickCount % TICK_RATE === 0) {
      this.pvpDirty = false;
      this.broadcastPvpStates();
    }
    if (this.tickCount % 60 === 0) {
      const wallNow = Date.now();
      for (const p of this.players.values()) {
        if (!refreshWeeklyState(p.quests.weekly, p.level, wallNow)) continue;
        if (p.lootWrites > 0) {
          p.questUpdatePending = true;
          p.questCheckpointPending = true;
        } else {
          this.sendQuests(p);
          this.checkpoint(p);
        }
      }
    }
    this.phases.tickPaths.add(pathsDone - start);
    this.phases.tickMonsters.add(monstersDone - pathsDone);
    this.phases.tickPickupPlan.add(pickupsDone - monstersDone);
    this.phases.tickPlayers.add(playersDone - pickupsDone);
    this.phases.tickEvents.add(performance.now() - playersDone);
  }

  private setCombatStance(p: Player, until: number | undefined): void {
    // 反甲可能先击倒攻击者。同一击的套装追加结算不能重新激活死者的姿势，倒地清理仍须广播。
    if (p.classId !== 'adventurer' || (p.dead && until !== undefined)) return;
    const changed = (p.combatStanceUntil === undefined) !== (until === undefined);
    p.combatStanceUntil = until;
    if (changed && carriesTwoHandedMelee(p))
      this.messages.broadcastNear(p.id, { t: 'combatStance', id: p.id, active: until !== undefined });
  }

  private expireEffects(p: Player, now: number): void {
    let changed = false;
    if (p.repelUntil && p.repelUntil <= now) { p.repelUntil = undefined; changed = true; }
    if (p.brokenArmorUntil && p.brokenArmorUntil <= now) { p.brokenArmorUntil = undefined; changed = true; }
    if (p.armorBreakUntil && p.armorBreakUntil <= now) { p.armorBreakUntil = undefined; changed = true; }
    if (p.chargedStrikeUntil && p.chargedStrikeUntil <= now) { p.chargedStrikeUntil = 0; changed = true; }
    if (p.guardUntil && p.guardUntil <= now) { p.guardUntil = 0; changed = true; }
    if (p.battleFuryUntil && p.battleFuryUntil <= now) { p.battleFuryUntil = 0; changed = true; }
    if (p.battleShoutUntil && p.battleShoutUntil <= now) { p.battleShoutUntil = 0; changed = true; }
    if (p.blockUntil && p.blockUntil <= now) { p.blockUntil = 0; changed = true; }
    if (p.counterReadyUntil && p.counterReadyUntil <= now) { p.counterReadyUntil = 0; changed = true; }
    if (p.counterEmpoweredUntil && p.counterEmpoweredUntil <= now) { p.counterEmpoweredUntil = 0; changed = true; }
    if (p.profession.chargeFollowUntil && p.profession.chargeFollowUntil <= now) { p.profession.chargeFollowUntil = undefined; changed = true; }
    if (p.profession.blessing && p.profession.blessing.until <= now) { p.profession.blessing = undefined; changed = true; }
    if (p.profession.hasteUntil && p.profession.hasteUntil <= now) { p.profession.hasteUntil = undefined; changed = true; }
    if (p.bloodlustUntil && p.bloodlustUntil <= now) { p.bloodlustUntil = 0; changed = true; }
    if (p.arcaneEmpowerUntil && p.arcaneEmpowerUntil <= now) { p.arcaneEmpowerUntil = 0; changed = true; }
    if (p.windwalkUntil && p.windwalkUntil <= now) { p.windwalkUntil = 0; changed = true; }
    if (p.reviveInvulnerableUntil && p.reviveInvulnerableUntil <= now) { p.reviveInvulnerableUntil = undefined; changed = true; }
    if (changed) {
      this.sendSkillState(p, now);
      this.broadcastEffects(p, now);
    }
  }

  private checkPatrols(p: Player, now: number): void {
    let changed = false;
    for (const [site, point] of this.patrolPoints) {
      if (Math.hypot(point.x - p.x, point.z - p.z) > QUEST_INTERACTION_RANGE) continue;
      if (this.creditPatrolSite(p, site)) changed = true;
      if (this.creditWeekly(p, 'patrol', { site })) changed = true;
      for (const mate of this.parties.members(p.characterId)) {
        if (mate === p || mate.dead || mate.trialId !== undefined) continue;
        if (Math.hypot(point.x - mate.x, point.z - mate.z) > PARTY_SHARE_RADIUS) continue;
        if (!this.parties.shareReady(p.characterId, mate.characterId, now)) continue;
        const contractChanged = this.creditPatrolSite(mate, site);
        const weeklyChanged = this.creditWeekly(mate, 'patrol', { site });
        if (!contractChanged && !weeklyChanged) continue;
        this.sendQuests(mate);
        this.checkpoint(mate);
      }
    }
    if (changed) {
      this.sendQuests(p);
      this.checkpoint(p);
    }
  }

  /** 只对这名玩家当前可接的巡查委托记一次；周悬赏进度由 creditWeekly 单独处理。 */
  private creditPatrolSite(p: Player, site: PatrolSiteId): boolean {
    const offers = questSnapshot(p.quests, p.characterId, p.level).offers;
    let changed = false;
    for (const progress of p.quests.active) {
      const offer = offers[progress.slot];
      if (offer?.kind !== 'patrol' || !offer.sites?.includes(site)) continue;
      progress.visited ??= [];
      if (progress.visited.includes(site)) continue;
      progress.visited.push(site);
      progress.count = progress.visited.length;
      changed = true;
    }
    return changed;
  }

  /** 坐骑只乘在移速倍率上，不改变任何战斗属性、伤害、回复、掉落或经验。 */
  private playerSpeedFactor(p: Player, now: number): number {
    if ((p.rootUntil ?? 0) > now || (p.stunnedUntil ?? 0) > now) return 0;
    return (p.relicId ? RELIC.speed : 1) * this.frontline.carrySpeedFactor(p.id)
      * (p.mount ? MOUNT_SPEED_FACTOR : 1) * (p.windwalkUntil > now ? 1.3 : 1) * frostSpeedFactor(true, p.frostUntil, now) * playerSpeed(p, now);
  }

  /** 离场只写本人。按角色号轮转，始终以当前记录的截止时间为准。 */
  private expireCooldowns(now: number): void {
    const cursor = this.skillCursor ??= this.skillHistory.keys();
    for (let i = 0; i < 64; i++) {
      const next = cursor.next();
      if (next.done) { this.skillCursor = undefined; break; }
      if (this.skillHistory.get(next.value)!.expiresAt <= now) this.skillHistory.delete(next.value);
    }
  }

  /** 主循环放弃追赶时，只扣掉与跳过区间重叠的时间，保留之前已排队的按键时长。 */
  private skipKeyboardTime(resume: number): void {
    const skip = (from: number, until = resume) =>
      from + Math.max(0, Math.min(resume, until) - Math.max(this.clock, from));
    for (const p of this.players.values()) {
      // 已入队的路段在下方单独扣除重叠时间，尚在网关的输入也不能补走跳过的区间。
      p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, resume);
      if (p.keyboardAt !== undefined) p.keyboardAt = skip(p.keyboardAt);
      if (p.jumpMoveTarget?.keyboardAt !== undefined) p.jumpMoveTarget.keyboardAt = skip(p.jumpMoveTarget.keyboardAt);
    }
    for (const step of this.keyboardSteps.values()) {
      for (const segment of step.segments) segment.from = skip(segment.from, segment.until);
      step.segments = step.segments.filter(segment => segment.from < segment.until);
    }
  }

  /** 换向或松键前记下还没走完的时间。不能把不到一个 tick 的轻点随 pendingTarget 一起丢掉。 */
  private closeKeyboardSegment(p: Player, now: number, stopSeq?: number): void {
    // 收包时跳跃可能已经结束，但主循环还没推进到落地的那一步。
    const start = p.jumpMoveTarget?.keyboardAt ?? p.keyboardAt;
    if (start === undefined || (p.motion && now < p.motion.until)) return;
    let step = this.keyboardSteps.get(p);
    if (!step) {
      step = { segments: [], until: now };
      this.keyboardSteps.set(p, step);
    }
    const goal = p.jumpMoveTarget ?? p.pendingTarget ?? p.path?.[p.pathIndex];
    if (goal && now > start) step.segments.push({ from: start, until: now, goal });
    step.until = now;
    step.stopSeq = stopSeq;
  }

  /** 每次换向都从上一段的实际终点检查直达，保留墙角转折，不追加 A*。 */
  private applyKeyboardSteps(now: number): number {
    let budget = MAX_DIRECT_MOVES_PER_TICK;
    for (const [p, step] of this.keyboardSteps) {
      if (p.dead || p.disconnectedUntil !== null) {
        this.keyboardSteps.delete(p);
        continue;
      }
      if (p.motion) continue; // 跳跃续行只在落地后结算。新技能和断线均已由 stopPlayer 清理。
      const { segments, stopSeq } = step;
      let remaining = TICK_MS;
      if (segments.length && segments[0].from < now) {
        if (!budget) break;
        const probe = { x: p.x, z: p.z, path: null as Point[] | null, pathIndex: 1 };
        const speed = this.playerSpeedFactor(p, now);
        let done = 0;
        for (const segment of segments) {
          const { from, until, goal } = segment;
          if (!budget || remaining <= 0 || from >= now) break;
          const end = Math.min(now, until, from + remaining);
          budget--;
          if (Math.hypot(goal.x - probe.x, goal.z - probe.z) <= SHORT_DIRECT_MOVE_RANGE &&
              this.pathfinder.lineOfSight(probe.x, probe.z, goal.x, goal.z)) {
            setPath(probe, [p, goal]);
            stepMover(probe, keyboardDistance(from, end, speed));
          }
          remaining -= end - from;
          p.keyboardSettledThrough = Math.max(p.keyboardSettledThrough, end);
          if (end < until) {
            segment.from = end;
            break;
          }
          done++;
        }
        segments.splice(0, done);
        if (p.x !== probe.x || p.z !== probe.z) {
          p.x = probe.x; p.z = probe.z;
          this.view.afterMove(p);
        }
      }
      // 等待检查的时间不计入移动，未结算的片段也不能提前确认。
      if (segments.length || step.until > now) continue;
      this.keyboardSteps.delete(p);
      if (p.keyboardAt !== undefined) p.keyboardRemainingMs = remaining;
      else if (stopSeq !== undefined) {
        p.conn.send({ t: 'moveStopped', seq: stopSeq, time: now, x: p.x, z: p.z });
      }
    }
    return budget;
  }

  private processPathQueue(now: number): void {
    let directBudget = this.applyKeyboardSteps(now);
    for (const batch of this.completedPaths) {
      this.pathApply.add(performance.now() - batch.receivedAt);
      for (const result of batch.paths) {
        const p = this.pathOwner(result);
        if (!p) continue;
        const next = result.path?.[1];
        if (next && (p.x !== result.from.x || p.z !== result.from.z) && !this.pathfinder.lineOfSight(p.x, p.z, next.x, next.z)) {
          // 原路线已把角色带到墙另一侧。从当前位置重算，保持原命令的等待计时。
          this.retryPath(result);
        } else {
          p.pathJobSeq = null;
          if (result.path) { setPath(p, result.path); p.moving = p.path !== null; }
          this.moveWait.add(Math.max(0, now - p.requestedAt));
        }
      }
    }
    this.completedPaths.length = 0;
    const queue = this.pathQueue;
    if (queue.length === 0) return;
    this.pathQueue = [];
    let budget = MAX_PATHFINDS_PER_TICK;
    const threaded = this.compute?.hasPaths;
    let capacity = this.compute?.pathCapacity ?? 0;
    const jobs: PathJob[] = [];
    for (const p of queue) {
      // 已经离线的玩家直接丢掉。
      if (this.players.get(p.id) !== p) continue;
      const target = p.pendingTarget;
      if (!target) {
        p.queued = false;
        continue;
      }
      if (p.keyboardAt !== undefined) {
        // 旧路线的有效时间已经记入上一段方向输入，不能在等待新路线时再次推进。
        p.path = null;
        p.moving = false;
        if (p.keyboardAt > now || this.keyboardSteps.has(p) || !directBudget) {
          this.pathQueue.push(p);
          continue;
        }
      }
      const due = now - p.lastPathAt >= MOVE_MIN_INTERVAL_MS;
      // 按键改向可以在下一个模拟步替换直线路径。同一玩家只检查最后一个落点，
      // 隔墙、超距或检查额度用尽时仍按原间隔排队，不能借此增加 A* 次数。
      const short = !due && Math.hypot(target.x - p.x, target.z - p.z) <= SHORT_DIRECT_MOVE_RANGE;
      // 同一掉落旁有许多人重复点脚下时，这些停步不占其他人的直线或绕墙额度。
      let direct = target.x === p.x && target.z === p.z;
      if (!direct && directBudget > 0 && ((threaded && due) || short)) {
        directBudget--;
        direct = this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z);
      }
      if ((!due && !direct) || (threaded ? !direct && capacity === 0 : budget === 0)) {
        this.stats.deferredPathfinds++;
        this.pathQueue.push(p);
        continue;
      }
      p.queued = false;
      p.pendingTarget = null;
      p.lastPathAt = now;
      this.stats.pathfinds++;
      if (threaded && !direct) {
        capacity--;
        this.pathDispatch.add(now - p.requestedAt);
        p.pathJobSeq = p.moveSeq;
        jobs.push({ id: p.id, seq: p.moveSeq, from: { x: p.x, z: p.z }, to: target });
        continue;
      }
      if (!threaded) budget--;
      const path = direct ? [{ x: p.x, z: p.z }, target] : this.pathfinder.findPath(p.x, p.z, target.x, target.z);
      this.moveWait.add(Math.max(0, now - p.requestedAt));
      // 找不到路时保持原来的移动。客户端预测用的是同一套规则。
      if (path) {
        setPath(p, path);
        p.moving = p.path !== null;
      }
    }
    if (jobs.length) this.compute!.submit(jobs, (batch, result) => {
      if (result) this.completedPaths.push({ paths: result, receivedAt: performance.now() });
      else for (const job of batch) this.retryPath(job);
    }, job => !!this.pathOwner(job));
  }

  private pathOwner(job: PathJob): Player | undefined {
    const p = this.players.get(job.id);
    return p && p.moveSeq === job.seq && p.pathJobSeq === job.seq && !p.dead && p.disconnectedUntil === null ? p : undefined;
  }

  private retryPath(job: PathJob): void {
    const p = this.players.get(job.id);
    if (!p || p.moveSeq !== job.seq || p.queued || p.dead || p.disconnectedUntil !== null) return;
    p.pathJobSeq = null;
    p.pendingTarget = job.to;
    p.queued = true;
    this.pathQueue.push(p);
  }

  // ---- 战斗 ----

  /** 巨龙阶段：按生命比例 70% / 40% 切换，等级越高解锁越多技能。 */
  private dragonPhase(boss: Monster): 1 | 2 | 3 {
    const ratio = boss.hp / boss.maxHp;
    return ratio <= .4 ? 3 : ratio <= .7 ? 2 : 1;
  }

  private dragonSkillRotation(boss: Monster, phase: number): import('@mmo/shared').BossSkill[] {
    const skills: import('@mmo/shared').BossSkill[] = ['breath', 'slam'];
    if (boss.level >= 24 && phase >= 2) skills.push('lava');
    if (boss.level >= 27 && phase >= 2) skills.push('tail');
    if (boss.level >= 30 && phase >= 3) skills.push('roar');
    return skills;
  }

  private updateBosses(now: number): void {
    const boss = this.boss;
    if (!boss || boss.dead || !boss.inWorld) return;
    const phase = this.dragonPhase(boss);
    if ((boss.phase ?? 1) !== phase) {
      boss.phase = phase;
      // 转阶段给近战与远程 1 秒破绽窗口，同时推迟下一次技能。
      boss.staggerUntil = Math.max(boss.staggerUntil ?? 0, now + 1000);
      boss.staggerDamageMult = 1.2;
      boss.nextBossSkillAt = Math.max(boss.nextBossSkillAt, now + 1500);
      this.messages.broadcastNear(boss.id, { t: 'monsterState', id: boss.id, phase, staggerUntil: boss.staggerUntil });
    }
    const scale = this.dragonEnraged(now) ? ANCIENT_DRAGON.enrageMultiplier : 1;
    if (boss.bossCast && now >= boss.bossCast.resolvesAt) {
      this.resolveBossCast(boss, boss.bossCast, now, scale);
      boss.bossCast = null;
      boss.nextBossSkillAt = now + ANCIENT_DRAGON.skillIntervalMs;
      this.messages.broadcastNear(boss.id, { t: 'bossCast', id: boss.id, cast: null });
    }
    const rotation = this.dragonSkillRotation(boss, phase);
    if (!rotation.includes(boss.nextBossSkill)) boss.nextBossSkill = rotation[0]!;
    const ready = !boss.bossCast && now >= boss.nextBossSkillAt;
    const aimingBreath = ready && boss.nextBossSkill === 'breath';
    const { engaged, melee: target, breath } = this.bossTargets(boss, now, aimingBreath);
    if ((target?.id ?? 0) !== boss.targetId) {
      const previous = boss.targetId;
      boss.targetId = target?.id ?? 0;
      boss.threatSwitchAt = now;
      this.monsterTargetChanged(boss, previous);
    }
    if (!engaged) {
      if (this.dragonLastEngagedAt !== null && now - this.dragonLastEngagedAt >= ANCIENT_DRAGON.resetMs) {
        this.resetDragonFight(boss);
      }
      return;
    }
    this.dragonLastEngagedAt = now;
    if ((boss.staggerUntil ?? 0) > now) return;
    if (ready) {
      const skill = boss.nextBossSkill;
      let cast = true;
      let aim: Player | undefined = target;
      let x = boss.x, z = boss.z;
      if (skill === 'breath') aim = breath ?? target;
      else if (skill === 'lava') {
        // 熔岩落在当前目标脚下，预警期间目标可以走开。
        if (target) { x = target.x; z = target.z; } else cast = false;
      } else if (skill === 'roar') aim = target;
      if (cast && (aim || skill !== 'breath')) {
        const yaw = aim ? Math.atan2(aim.x - boss.x, aim.z - boss.z) : 0;
        const delay = skill === 'breath' ? ANCIENT_DRAGON.breath.warningMs
          : skill === 'slam' ? ANCIENT_DRAGON.slam.warningMs
          : skill === 'lava' ? ANCIENT_DRAGON.lava.warningMs
          : skill === 'tail' ? ANCIENT_DRAGON.tail.warningMs : ANCIENT_DRAGON.roar.warningMs;
        boss.bossCast = { skill, x: skill === 'lava' ? x : boss.x, z: skill === 'lava' ? z : boss.z,
          yaw, resolvesAt: now + delay };
        const index = rotation.indexOf(skill);
        boss.nextBossSkill = rotation[(index + 1) % rotation.length]!;
        this.messages.broadcastNear(boss.id, { t: 'bossCast', id: boss.id, cast: boss.bossCast });
        return;
      }
    }
    if (!target || boss.bossCast || now < boss.nextAttackAt) return;
    boss.nextAttackAt = now + boss.attackIntervalMs;
    this.dealDamage(boss, target, Math.round(boss.attackDamage * scale), now);
  }

  /** 开战超过狂暴时间后伤害翻倍。 */
  private dragonEnraged(now: number): boolean {
    const status = this.dragon.status;
    return status.phase === 'alive' && status.enrageAt !== undefined && now >= status.enrageAt;
  }

  /** 巨龙挨打或出手都算交战：第一次交战开始狂暴计时。 */
  private engageDragon(now: number): void {
    if (!this.boss || this.boss.hp <= 0) return;
    if (this.dragon.engage(now)) this.messages.broadcastAll({ t: 'bossStatus', status: this.dragon.status });
    this.dragonLastEngagedAt = now;
  }

  /** 是否维持交战、普攻击打谁、吐息朝哪里，分别按感知圈、近战范围和扇形射程判断。 */
  private bossTargets(boss: Monster, now: number, aimBreath: boolean) {
    const meleeIds: number[] = [];
    let nearest: Player | undefined, nearestMelee: Player | undefined, breath: Player | undefined;
    let nearestD = Infinity, meleeD = Infinity, breathD = Infinity, breathThreat = -1, hasThreat = false;
    for (const p of this.playersNear(boss)) {
      if (p.disconnectedUntil !== null || this.inSafeZone(p.x, p.z)) continue;
      const d = Math.hypot(p.x - boss.x, p.z - boss.z);
      if (d > boss.aggroRadius) continue;
      if (d < nearestD) { nearest = p; nearestD = d; }
      const entry = boss.threat.get(p.id);
      if (entry) hasThreat = true;
      if (d > boss.stopDistance && (!aimBreath || d > ANCIENT_DRAGON.breath.range)) continue;
      if (!this.pathfinder.lineOfSight(boss.x, boss.z, p.x, p.z)) continue;
      if (d <= boss.stopDistance) {
        if (d < meleeD) { nearestMelee = p; meleeD = d; }
        if (entry) meleeIds.push(p.id);
      }
      if (aimBreath) {
        const value = entry ? decayThreat(entry, now) : 0;
        // 有仇恨时平局按编号，所有人都没有仇恨时取最近者。
        if (!breath || value > breathThreat || (value === breathThreat &&
          (value > 0 ? p.id < breath.id : d < breathD))) {
          breath = p; breathThreat = value; breathD = d;
        }
      }
    }
    const meleeId = chooseThreatTarget(boss.threat, meleeIds, now, boss.targetId, boss.threatSwitchAt);
    const melee = meleeId ? this.players.get(meleeId) : nearestMelee;
    const initial = melee ?? (!hasThreat ? nearest : undefined);
    if (initial && !boss.threat.has(initial.id)) addThreat(boss.threat, initial.id, THREAT_INITIAL, now);
    return { engaged: !!nearest, melee, breath };
  }

  private resolveBossCast(boss: Monster, cast: NonNullable<Monster['bossCast']>, now: number, scale = 1): void {
    const statKey = cast.skill === 'lava' ? 'breath' : cast.skill === 'tail' || cast.skill === 'roar' ? 'slam' : cast.skill;
    const damage = Math.round(dragonStats(boss.level)[statKey] * scale);
    for (const p of this.playersNear(boss)) {
      if (p.disconnectedUntil !== null || this.inSafeZone(p.x, p.z)) continue;
      const dx = p.x - cast.x, dz = p.z - cast.z;
      const distance = Math.hypot(dx, dz);
      if (cast.skill === 'slam' || cast.skill === 'tail') {
        const radius = cast.skill === 'tail' ? ANCIENT_DRAGON.tail.radius : ANCIENT_DRAGON.slam.radius;
        if (distance <= radius) this.dealDamage(boss, p, damage, now, undefined, {}, 'ground');
        continue;
      }
      if (cast.skill === 'lava') {
        if (distance <= ANCIENT_DRAGON.lava.radius) this.dealDamage(boss, p, Math.round(damage * .6), now, undefined, {}, 'ground');
        continue;
      }
      if (cast.skill === 'roar') {
        if (distance <= ANCIENT_DRAGON.roar.radius) {
          const landed = this.dealDamage(boss, p, Math.round(damage * .5), now, undefined, {}, 'ground');
          if (landed !== false) {
            p.stunnedUntil = Math.max(p.stunnedUntil ?? 0, now + this.controlMs(p, 600));
            this.stopPlayer(p, 'input');
            this.broadcastEffects(p, now);
          }
        }
        continue;
      }
      if (distance > ANCIENT_DRAGON.breath.range) continue;
      const angle = Math.atan2(dx, dz);
      const delta = Math.atan2(Math.sin(angle - cast.yaw), Math.cos(angle - cast.yaw));
      if (Math.abs(delta) <= ANCIENT_DRAGON.breath.halfAngle &&
        this.pathfinder.lineOfSight(cast.x, cast.z, p.x, p.z)) {
        this.dealDamage(boss, p, damage, now, undefined, {}, 'breath');
      }
    }
    if (cast.skill === 'lava') {
      this.createMonsterZone(boss, { radius: ANCIENT_DRAGON.lava.radius, durationMs: 3000, tickMs: 1000,
        damageScale: 1.4, fx: 'lava', at: 'self' }, cast.x, cast.z, now);
    }
    if (cast.skill === 'roar' && boss.level >= 30 && (this.dragonPhase(boss) === 3)) {
      this.spawnMonsterMinions(boss, { kind: 'demon', count: 2, hpRatio: .22, damageRatio: .3, fx: 'summon' }, now);
    }
  }

  /** 只读已落库的装备快照，混穿的三个阈值分别缓存。 */
  private effectsFor(p: Player): SetEffects {
    let effects = this.setEffectCache.get(p.publishedEquipment);
    if (!effects) {
      const native: Equipment = {};
      for (const slot of EQUIP_SLOTS) {
        const id = p.publishedEquipment[slot];
        if (id && isNativeClassItem(p.classId, id)) native[slot] = id;
      }
      effects = setEffects(native);
      this.setEffectCache.set(p.publishedEquipment, effects);
    }
    return effects;
  }

  private setActive(p: Player, key: ArmorSeriesId, pieces: 2 | 4 | 6): boolean {
    return hasSetEffect(this.effectsFor(p), key, pieces);
  }

  /** 曜龙觉醒时的法力折扣；PvP 只减 25%，切磋不享受。 */
  private mageManaCost(p: Player, skill: MageSpell, now: number, pvpTarget = false, duel = false): number {
    const base = this.skillEff(p, skill).manaCost ?? 0;
    if (!this.setActive(p, 'sundrake', 6) || p.setRuntime.sundrakeUntil <= now) return base;
    const multiplier = duel ? 1 : pvpTarget ? SET_SUNDRAKE_PVP_COST_MULTIPLIER : SET_SUNDRAKE_COST_MULTIPLIER;
    return Math.max(1, Math.round(base * multiplier));
  }

  private sundrakeActive(p: Player, now: number): boolean {
    return this.setActive(p, 'sundrake', 6) && p.setRuntime.sundrakeUntil > now;
  }

  private spellCritChance(p: Player, now: number, pvpTarget: boolean, duel: boolean): number {
    const awakened = this.sundrakeActive(p, now) && !duel;
    const stats = pvpTarget ? p.pvpStats : p.stats;
    return Math.min(AFFIX_CAPS.critRate,
      stats.critRate + stats.mage.spellCritRate + (awakened ? (pvpTarget ? SET_SUNDRAKE_PVP_CRIT_RATE : SET_SUNDRAKE_CRIT_RATE) : 0));
  }

  private spellCritDamage(p: Player, pvpTarget = false): number {
    const stats = pvpTarget ? p.pvpStats : p.stats;
    return Math.min(AFFIX_CAPS.critDamage, stats.critDamage + stats.mage.spellCritDamage);
  }

  /** 法术增伤按加算汇总，再统一乘到主伤害上。 */
  private spellPower(p: Player, skill: MageSpell, now: number, pvpTarget: boolean, duel: boolean): number {
    const stats = pvpTarget ? p.pvpStats : p.stats;
    let power = stats.mage.spellPower;
    if (this.setActive(p, 'sundrake', 4) && p.hp > 0 && p.hp / p.maxHp < SET_SUNDRAKE_LOW_HP_THRESHOLD) {
      power += SET_SUNDRAKE_LOW_HP_BONUS;
    }
    if (this.sundrakeActive(p, now) && !duel) {
      power += pvpTarget ? SET_SUNDRAKE_PVP_SPELL_POWER : SET_SUNDRAKE_SPELL_POWER;
    }
    if (skill === 'arcaneBurst') power += stats.mage.burstPower;
    const staff = staffSpec(p.publishedEquipment);
    if (staff && now - p.staffStillSince >= staff.stillMs) {
      power += staff.stillSpellPower * (pvpTarget ? .6 : 1);
    }
    return Math.min(SET_SPELL_POWER_CAP, power);
  }

  /** 换装后清理已经不满足件数的临时状态，避免脱下一件后还保留护盾或龙血。 */
  private syncSetRuntime(p: Player, now: number): void {
    if (!this.setActive(p, 'oathkeeper', 4)) {
      p.setRuntime.oathShield = 0;
      p.setRuntime.oathShieldUntil = 0;
      p.setRuntime.nextOathShieldAt = Math.max(p.setRuntime.nextOathShieldAt, now + SET_OATH_SHIELD_INTERVAL_MS);
    }
    if (!this.setActive(p, 'oathkeeper', 6)) p.setRuntime.lastStandUntil = 0;
    if (!this.setActive(p, 'dragonspawn', 6)) p.setRuntime.dragonBloodUntil = 0;
    if (!this.setActive(p, 'sundrake', 6)) p.setRuntime.sundrakeUntil = 0;
    this.sendSetState(p, now);
  }

  private setFx(p: Player, pieces: 4 | 6, effect: SetFxKind, amount?: number, nearby = false): void {
    const source = this.effectsFor(p)[pieces];
    if (!source) return;
    const msg: Extract<ServerMsg, { t: 'setFx' }> = { t: 'setFx', id: p.id, set: source.id, effect,
      ...(amount === undefined ? {} : { amount }) };
    if (nearby) this.messages.broadcastNear(p.id, msg);
    else p.conn.send(msg);
  }

  /** 脱下最后一件也要发送空状态，及时移除护盾和觉醒提示。 */
  private sendSetState(p: Player, now: number): void {
    const runtime = p.setRuntime, five = this.effectsFor(p)[6];
    const effects: { set: SetId; effect: SetFxKind; until: number }[] = [];
    if (five) {
      if (runtime.lastStandUntil > now) effects.push({ set: five.id, effect: 'lastStand', until: runtime.lastStandUntil });
      if (runtime.dragonBloodUntil > now) effects.push({ set: five.id, effect: 'dragonBlood', until: runtime.dragonBloodUntil });
      if (runtime.sundrakeUntil > now) effects.push({ set: five.id, effect: 'sundrake', until: runtime.sundrakeUntil });
    }
    if (effects.length || runtime.oathShield > 0) this.sentSetState.add(p);
    else if (!this.sentSetState.delete(p)) return;
    p.conn.send({ t: 'setState', id: p.id, ...(runtime.oathShield > 0 ? { shield: runtime.oathShield } : {}), effects });
  }

  private dragonBloodActive(p: Player, now: number): boolean {
    return this.setActive(p, 'dragonspawn', 6) && p.setRuntime.dragonBloodUntil > now;
  }

  private updateDragonBlood(p: Player, now: number): void {
    if (!this.setActive(p, 'dragonspawn', 6) || p.dead) return;
    if (p.setRuntime.dragonBloodUntil > now) return;
    if (p.setRuntime.dragonBloodReadyAt > now || p.hp <= 0 || p.hp / p.maxHp >= SET_DRAGON_BLOOD_THRESHOLD) return;
    // 切磋中的临时伤势不能触发龙血，即使受击者尚未选中对手或已取消选敌。
    if (this.duels.opponentId(p.id)) return;
    p.setRuntime.dragonBloodUntil = now + SET_DRAGON_BLOOD_MS;
    p.setRuntime.dragonBloodReadyAt = now + SET_DRAGON_BLOOD_COOLDOWN_MS;
    this.setFx(p, 6, 'dragonBlood', undefined, true);
    this.sendSetState(p, now);
  }

  /** 曜龙 6 件：受伤后仍存活且低于 35% 生命时进入觉醒；切磋不触发。 */
  private updateSundrake(p: Player, now: number): void {
    if (!this.setActive(p, 'sundrake', 6) || p.dead) return;
    if (p.setRuntime.sundrakeUntil > now) return;
    if (p.setRuntime.sundrakeReadyAt > now || p.hp <= 0 || p.hp / p.maxHp >= SET_SUNDRAKE_THRESHOLD) return;
    if (this.duels.pair(p.id, p.targetId, now) || this.duels.opponentId(p.id) !== 0) return;
    p.setRuntime.sundrakeUntil = now + SET_SUNDRAKE_MS;
    p.setRuntime.sundrakeReadyAt = now + SET_SUNDRAKE_COOLDOWN_MS;
    this.setFx(p, 6, 'sundrake', undefined, true);
    this.sendSetState(p, now);
  }

  /** 誓约护盾每 12 秒补充一次；已有护盾时不叠加，等它自然到期。 */
  private updateSetShield(p: Player, now: number): void {
    if (!this.setActive(p, 'oathkeeper', 4) || p.dead) return;
    const expired = p.setRuntime.oathShield > 0 && p.setRuntime.oathShieldUntil <= now;
    if (expired) {
      p.setRuntime.oathShield = 0;
      this.sendSetState(p, now);
    }
    if (now < p.setRuntime.nextOathShieldAt || p.setRuntime.oathShield > 0) return;
    p.setRuntime.oathShield = Math.max(1, Math.round(p.maxHp * SET_OATH_SHIELD_FRACTION));
    p.setRuntime.oathShieldUntil = now + SET_OATH_SHIELD_MS;
    p.setRuntime.nextOathShieldAt = now + SET_OATH_SHIELD_INTERVAL_MS;
    this.setFx(p, 4, 'oathShield', p.setRuntime.oathShield);
    this.sendSetState(p, now);
  }

  /** 套装护盾先吸收伤害，再走护甲和免死；返回剩余伤害。 */
  private absorbSetShield(target: Player, amount: number, now: number): number {
    const runtime = target.setRuntime;
    if (runtime.oathShieldUntil <= now) {
      runtime.oathShield = 0;
      return amount;
    }
    if (runtime.oathShield <= 0) return amount;
    const absorbed = Math.min(runtime.oathShield, amount);
    runtime.oathShield -= absorbed;
    if (absorbed > 0) this.sendSetState(target, now);
    return amount - absorbed;
  }

  /**
   * 玩家对目标的一次攻击判定。客户端负责把角色走到目标旁边，
   * 移动不阻断普通攻击；目标、距离、视线、冷却和技能硬直仍由服务器判定。
   */
  private playerAttack(p: Player, now: number): void {
    // 爆破已锁定地点，普通攻击清理失效目标不能取消读条；主动操作仍走各自的取消入口。
    if (p.mageCast) return;
    const target = this.attackTarget(p, p.targetId, now);
    if (!target) {
      this.rejectTarget(p, p.targetId);
      return;
    }
    if (this.evadingMonster(target)) {
      this.rejectTarget(p, target.id, 'evading');
      return;
    }
    if (p.motion || now < p.nextAttackAt) return;
    const pistol = isPistol(p.publishedEquipment);
    const staff = isStaff(p.publishedEquipment);
    if ((pistol || isPistol(p.equipment)) && (p.lootWrites || !this.canHandleFirearm(p, now)
      || p.firearm.rounds === 0 || p.firearm.reloadUntil !== null ||
      (target.kind === 'monster' && this.inSafeZone(p.x, p.z)))) return;
    const bow = isBow(p.publishedEquipment);
    if ((staff || bow) && p.lootWrites) return;
    if ((pistol || staff || bow) && target.kind === 'monster' && this.inSafeZone(p.x, p.z)) return;
    const reach = attackProfile(p.publishedEquipment, p.level, p.classId).range + (target.kind === 'monster' ? target.combatRadius : 0);
    if (Math.hypot(target.x - p.x, target.z - p.z) > reach) return;
    if (!this.pathfinder.lineOfSight(p.x, p.z, target.x, target.z)) return;
    // 通过射程、视线与冷却校验才算出手，起身通知要先于命中或落空。
    this.interactions.endVillageRest(p);
    // 第三方出手先结束切磋，再施加本次破甲；结束时清理旧破甲不能吞掉外来攻击的效果。
    this.duels.beforeDamage(p, target, now);
    const pvpTarget = target.kind === 'player';
    const attackStats = pvpTarget ? p.pvpStats : p.stats;
    const dragonBlood = this.dragonBloodActive(p, now);
    p.nextAttackAt = now + p.stats.interval *
      (p.battleFuryUntil > now ? BATTLE_FURY_INTERVAL_MULTIPLIER : 1) *
      ((p.profession.hasteUntil ?? 0) > now ? RANGER_HASTE_INTERVAL_MULTIPLIER : 1) *
      (dragonBlood ? (pvpTarget ? 0.95 : SET_DRAGON_BLOOD_INTERVAL_MULTIPLIER) : 1);
    if (target.kind === 'monster') {
      const accuracy = attributeAccuracy(p.classId, p.activePoints);
      const chance = monsterHitPercent(accuracy, target.level,
        target.monsterKind === 'ancientDragon' ? 'dragon' : target.elite ? 'elite' : 'regular');
      // 出手消耗时间和弹药。重击、破甲及命中收益留到真正命中时才结算。
      if (chance < 100 && this.accuracyRandom() >= chance / 100) {
        p.lastCombatAt = now;
        this.setCombatStance(p, now + REGEN_DELAY_MS);
        if (pistol) this.spendRound(p, now);
        const dx = target.x - p.x, dz = target.z - p.z, distance = Math.hypot(dx, dz);
        this.broadcastMiss(p, p.nextAttackAt - now,
          distance ? { x: dx / distance, z: dz / distance } : { x: 0, z: 1 }, target.id);
        return;
      }
    }
    let damage = levelDamage(attackStats.damage, p.level);
    // 重击先消耗并广播状态，再发送 hit；必须把本次强化带到命中，不能让客户端猜。
    const skillFx: NonNullable<Extract<ServerMsg, { t: 'hit' }>['skillFx']> = {};
    if (p.battleFuryUntil > now) {
      skillFx.battleFury = true;
      damage = Math.max(1, Math.round(damage * BATTLE_FURY_DAMAGE_MULTIPLIER));
    }
    if (p.chargedStrikeUntil > now) {
      skillFx.chargedStrike = true;
      damage = Math.max(1, Math.round(damage * CHARGED_STRIKE_DAMAGE_MULTIPLIER));
      p.chargedStrikeUntil = 0;
      this.sendSkillState(p, now);
      this.broadcastEffects(p, now);
    }
    if ((p.armorBreakUntil ?? 0) > now && !pistol && !staff && !(target.kind === 'player' && (target.dodgeUntil ?? 0) > now) &&
      !this.jumpAvoids(target, now, 'melee')) {
      p.armorBreakUntil = undefined;
      target.brokenArmorUntil = now + ARMOR_BREAK_MS + (this.setActive(p, 'breaker', 4) ? 2_000 : 0);
      skillFx.armorBreak = true;
      this.sendSkillState(p, now); this.broadcastEffects(p, now); this.broadcastEffects(target, now);
    }
    const weapon = p.publishedEquipment.mainHand && ITEMS[p.publishedEquipment.mainHand].weapon;
    if (target.kind === 'monster' && (target.brokenArmorUntil ?? 0) > now && weapon?.brokenMonsterBonus) {
      damage = Math.max(1, Math.round(damage * (1 + weapon.brokenMonsterBonus)));
    }
    if ((target.brokenArmorUntil ?? 0) > now && this.setActive(p, 'breaker', 2)) {
      damage = Math.max(1, Math.round(damage * 1.08));
    }
    if (staff && p.moving) damage = Math.max(1, Math.round(damage * MOVING_STAFF_DAMAGE_MULTIPLIER));
    if (bow || pistol) damage = Math.max(1, Math.round(damage * rangerMultiplier(p, target, now, this.effectsFor(p))));
    // 暴击在所有加成之后结算，所以蓄力重击、战意爆发和破甲都能被暴击放大。
    const crit = this.critRandom() < attackStats.critRate;
    if (crit) {
      damage = Math.max(1, Math.round(damage * attackStats.critDamage));
      skillFx.crit = true;
    }
    if (pistol) this.spendRound(p, now);
    const hpBefore = target.hp;
    const landed = this.dealDamage(p, target, damage, now, (pistol || staff || bow) ? {
      origin: { x: p.x, z: p.z }, target: { x: target.x, z: target.z }, interval: p.nextAttackAt - now,
      ...(bow ? { bow: true as const } : staff ? { staff: true as const } : {}),
    } : undefined, skillFx, (pistol || staff || bow) ? 'ranged' : 'melee');
    if (landed === false) return;
    const pvpSplash = pvpTarget ? p.pvpStats.bonus?.hitSplash ?? 0 : p.stats.bonus?.hitSplash ?? 0;
    if (pvpSplash > 0 && now >= (p.bonusSplashReadyAt ?? 0) && this.critRandom() < BONUS_MECHANIC_RULES.hitSplash.trigger) {
      p.bonusSplashReadyAt = now + bonusMechanicCooldown(BONUS_MECHANIC_RULES.hitSplash.cooldownMs, pvpTarget);
      const splashStats = pvpTarget ? p.pvpStats : p.stats;
      const amount = Math.max(1, Math.round(levelDamage(splashStats.damage, p.level) * pvpSplash));
      const extra = pvpTarget
        ? this.nearbyTargets(p, { x: target.x, z: target.z }, BONUS_MECHANIC_RULES.hitSplash.radius, now)
          .filter(other => other.id !== target.id)
        : this.monsters.filter(m => m !== target && !m.dead && m.inWorld &&
          Math.hypot(m.x - target.x, m.z - target.z) <= BONUS_MECHANIC_RULES.hitSplash.radius);
      for (const other of extra) this.dealDamage(p, other, amount, now, undefined, {}, 'melee');
    }
    if (p.classId === 'adventurer') this.addRage(p, RAGE_GAIN_ATTACK + (p.bloodlustUntil > now ? 4 : 0));
    else if (p.classId === 'knight') this.addHoly(p, HOLY_GAIN_ATTACK);
    if (target.hp < hpBefore) this.spreadBreakerArmor(p, target, now);
  }

  /** 只在远程普攻实际扣血时调用。切磋制胜一击也要在恢复双方血量前结算。 */
  private rewardRangerHit(p: Player, now: number): void {
    setFocus(p, p.focus + (this.setActive(p, 'dragonfang', 4) ? 8 : 6));
    const hand = p.publishedEquipment.mainHand;
    if (!hand || !ITEMS[hand].sparkBonus) return;
    p.firearm.charge = Math.min(SPARK_MAX_STACKS, (p.firearm.charge ?? 0) + 1);
    p.firearm.chargeUntil = now + SPARK_LIFETIME_MS;
    this.sendFirearmState(p);
  }

  /** 空挥与命中共用冷却，手枪空射同样消耗弹药，但没有伤害或命中消息。 */
  private playerMissAttack(p: Player, now: number): void {
    if (p.motion || p.mageCast || now < p.nextAttackAt) return;
    const pistol = isPistol(p.publishedEquipment);
    const staff = isStaff(p.publishedEquipment);
    const dry = pistol && this.inSafeZone(p.x, p.z);
    if ((pistol || isPistol(p.equipment)) && (p.lootWrites || !this.canHandleFirearm(p, now)
      || (!dry && p.firearm.rounds === 0) || p.firearm.reloadUntil !== null)) return;
    const bow = isBow(p.publishedEquipment);
    if ((staff || bow) && p.lootWrites) return;
    const interval = p.stats.interval * (p.battleFuryUntil > now ? BATTLE_FURY_INTERVAL_MULTIPLIER : 1) *
      ((p.profession.hasteUntil ?? 0) > now ? RANGER_HASTE_INTERVAL_MULTIPLIER : 1) *
      (this.dragonBloodActive(p, now) ? SET_DRAGON_BLOOD_INTERVAL_MULTIPLIER : 1);
    this.interactions.endVillageRest(p);
    p.nextAttackAt = now + interval;
    if (pistol && !dry) this.spendRound(p, now);
    this.broadcastMiss(p, interval, { ...p.attackDirection }, undefined, dry);
  }

  private broadcastMiss(p: Player, interval: number, direction: Point, targetId?: number, dry = false): void {
    const bow = isBow(p.publishedEquipment), staff = isStaff(p.publishedEquipment);
    this.messages.broadcastNear(p.id, { t: 'attackMiss', id: p.id, direction, ...(targetId !== undefined && { targetId }),
      ...(bow || staff || isPistol(p.publishedEquipment) ? { shot: { interval,
        ...(bow ? { bow: true as const } : staff ? { staff: true as const } : {}), ...(dry ? { dry: true as const } : {}) } } : {}) });
  }

  private attackTarget(p: Player, targetId: number, now = this.clock): Character | undefined {
    const target = this.entities.get(targetId);
    if (!target || target.kind === 'drop' || target.dead) return undefined;
    if (target.kind === 'monster') return target.inWorld ? target : undefined;
    return this.canFightPlayer(p, target, now) ? target : undefined;
  }

  private canFightPlayer(attacker: Player, target: Player, now: number): boolean {
    if (attacker === target) return false;
    if (this.inSpringTruce(attacker.x, attacker.z) || this.inSpringTruce(target.x, target.z)) return false;
    const arenaOpponent = this.duels.arenaOf(attacker.id);
    if (arenaOpponent) return arenaOpponent === target.id;
    if (this.duels.arenaOf(target.id)) return false;
    if (!attacker.faction || !target.faction) return false;
    if (this.platforms.sameAlliance(attacker.characterId, target.characterId)) return false;
    const outsideSafe = !this.inSafeZone(attacker.x, attacker.z) && !this.inSafeZone(target.x, target.z);
    if (this.platforms.atWar(attacker.characterId, target.characterId, now)) return outsideSafe;
    if (attacker.faction === target.faction) return !!this.duels.pair(attacker.id, target.id, now) && outsideSafe;
    return villagePvpProblem(this.villages, attacker, target) === null;
  }

  /** 平台类消息（交易行、悬赏、联盟）的统一入口。 */
  platformAction(id: number, msg: PlatformClientMsg): boolean {
    const player = this.players.get(id);
    return player ? this.platforms.handle(player, msg) : false;
  }

  /** 越过硬边界的怪物继续回家；边界内的返家怪可以受击并重新追敌。 */
  private evadingMonster(e: Entity | undefined): boolean {
    return e?.kind === 'monster' && e.ai === 'return' &&
      Math.hypot(e.x - e.homeX, e.z - e.homeZ) > MONSTER_LEASH_RADIUS;
  }

  // ---- 仇恨 ----

  /** 怪物的攻击目标变了：统计切换次数，并可靠通知能看到它的连接。 */
  private monsterTargetChanged(m: Monster, previousId: number): void {
    if (THREAT_ENABLED && previousId && m.targetId) this.stats.threatSwitches++;
    this.messages.broadcastNear(m.id, { t: 'monsterTarget', id: m.id, targetId: m.targetId || null });
  }

  /** 给怪记一笔仇恨；玩家自己的仇恨符文乘在它产生的全部仇恨上。 */
  private addThreat(m: Monster, p: Player, amount: number, now: number): void {
    if (!THREAT_ENABLED || m.dead || !(amount > 0)) return;
    addThreat(m.threat, p.id, amount * CLASS_INFO[p.classId].threat * (1 + threatRuneBonus(p.equipmentAffixes)), now);
    this.stats.threatEntries++;
  }

  /** 职业和装备倍率只调整仇恨，不影响奖励贡献。 */
  private addDamageThreat(m: Monster, p: Player, damage: number, now: number,
    fx: { technique?: ActionSkillId; repel?: true; spell?: MageSpell; counter?: true } = {}): void {
    const multiplier = fx.technique === 'holyShock' ? 1.5 : fx.spell === 'arcaneBurst' ? THREAT_MULTIPLIER_BLAST : fx.counter ? 1.5 : 1;
    this.addThreat(m, p, damage * THREAT_PER_DAMAGE * multiplier * (this.setActive(p,'templar',4) ? 1.15 : 1), now);
  }

  /** 普攻、法术、反甲和套装追加命中共用一次实际扣血。经验与任务保留原有实体口径。 */
  private recordMonsterHit(m: Monster, p: Player, amount: number, now: number,
    fx: { technique?: ActionSkillId; repel?: true; spell?: MageSpell; counter?: true } = {}): void {
    if (amount <= 0) return;
    // 濒死反甲在倒地清理之后结算，保留真实贡献，但不能让怪物重新锁定已倒地的人。
    const canProvoke = !p.dead && p.disconnectedUntil === null;
    if (canProvoke) this.addDamageThreat(m, p, amount, now, fx);
    if (m === this.boss) {
      this.engageDragon(now);
      this.dragon.hit(p.characterId, amount, now, onDragonChapter(p));
      return;
    }
    const previous = m.contributions.get(p.id);
    m.contributions.set(p.id, { damage: (previous?.damage ?? 0) + amount, lastAt: now });
    m.rewards?.hit(p.characterId, amount, now, { classId: p.classId });
    if (canProvoke && !m.eventKind) this.ai.onDamaged(m, p, now);
  }

  /** 有效治疗给正在交战的怪记仇恨：被治疗者正被这只怪攻击时高一档，其他低一档。 */
  private addHealThreat(healer: Player, healed: Player, amount: number, now: number): void {
    if (!THREAT_ENABLED || !(amount > 0) || healed.dead || healed.disconnectedUntil !== null ||
      this.inSafeZone(healed.x, healed.z)) return;
    // 治疗都是自己给自己用，只看视野内的怪；远处的怪够不着，也不会因为一口药换目标。
    const cell = this.aoi.cellOf(healed.id);
    if (cell === undefined) return;
    for (const c of this.aoi.neighbors(cell)) for (const id of this.aoi.idsIn(c)) {
      const m = this.monstersById.get(id);
      if (!m || m.dead || !m.inWorld) continue;
      if (m === this.boss ? this.dragonLastEngagedAt === null : m.ai !== 'chase') continue;
      const attacked = isAttackedBy(m, healed.id, now);
      if (!attacked && !m.threat.has(healed.id)) continue;
      if (Math.hypot(healed.x - m.x, healed.z - m.z) > (m === this.boss ? m.aggroRadius : MONSTER_LOSE_RADIUS)) continue;
      this.addThreat(m, healer, amount * (attacked ? HEAL_THREAT_RATIO_ATTACKED : HEAL_THREAT_RATIO_OTHER), now);
    }
  }

  /** 玩家死亡、离场或断线：把他从所有怪物的仇恨表里删掉。 */
  private forgetThreat(playerId: number): void {
    for (const m of this.monsters) if (m.threat.size || m.lastAttacked.size) forgetThreat(m, playerId);
  }

  /** 定期清掉已经失效的条目：玩家进安全区后，旧仇恨不能在他出来时重新生效。 */
  private pruneThreat(): void {
    const valid = (id: number): boolean => {
      const p = this.players.get(id);
      return !!p && !p.dead && p.disconnectedUntil === null && !this.inSafeZone(p.x, p.z);
    };
    for (const m of this.monsters) {
      if (!m.threat.size && !m.lastAttacked.size) continue;
      for (const id of m.threat.keys()) if (!valid(id)) forgetThreat(m, id);
      for (const id of m.lastAttacked.keys()) if (!valid(id)) m.lastAttacked.delete(id);
    }
  }

  /** 2 Hz。每轮按选中的怪物复用计算，巨龙危险度只针对它的普攻目标。 */
  private sendThreatStates(now: number): void {
    const start = performance.now();
    const summaries = new Map<number, ReturnType<typeof threatSummary>>();
    for (const p of this.players.values()) {
      if (p.dead || p.disconnectedUntil !== null || !p.targetId) continue;
      const m = this.monstersById.get(p.targetId);
      if (!m || m.dead || !m.inWorld || !m.threat.size || !m.targetId || !this.view.near(p, m)) continue;
      let summary = summaries.get(m.id);
      if (!summary) {
        summary = threatSummary(m, now, id => {
          const other = this.players.get(id);
          if (!other || other.dead || other.disconnectedUntil !== null || this.inSafeZone(other.x, other.z)) return false;
          const distance = Math.hypot(other.x - m.x, other.z - m.z);
          if (m !== this.boss) return distance <= MONSTER_LOSE_RADIUS;
          return distance <= m.stopDistance && this.pathfinder.lineOfSight(m.x, m.z, other.x, other.z);
        });
        summaries.set(m.id, summary);
      }
      p.conn.send({ t: 'threatState', id: m.id, targetId: m.targetId,
        top: summary.top, tauntUntil: summary.tauntUntil, you: summary.own(p.id) });
      this.stats.threatSyncRecipients++;
    }
    this.stats.threatSyncRounds++;
    this.stats.threatSyncMonsters += summaries.size;
    this.stats.threatSyncMs = performance.now() - start;
    this.stats.threatSyncMaxMs = Math.max(this.stats.threatSyncMs, this.stats.threatSyncMaxMs);
  }

  /** 怪物技能命中后的状态与持续伤害。 */
  private applyMonsterSkillEffects(m: Monster, p: Player, skill: MonsterSkillDef, now: number): void {
    let changed = false;
    if (skill.slowMs) {
      const until = now + skill.slowMs;
      const resistedUntil = now + this.controlMs(p, until - now);
      if (resistedUntil > (p.frostUntil ?? 0)) { p.frostUntil = resistedUntil; changed = true; }
    }
    if (skill.rootMs) {
      p.rootUntil = Math.max(p.rootUntil ?? 0, now + this.controlMs(p, skill.rootMs));
      this.stopPlayer(p, 'input');
      changed = true;
    }
    if (skill.stunMs) {
      p.stunnedUntil = Math.max(p.stunnedUntil ?? 0, now + this.controlMs(p, skill.stunMs));
      this.stopPlayer(p, 'input');
      changed = true;
    }
    if (skill.armorBreakMs) {
      p.brokenArmorUntil = Math.max(p.brokenArmorUntil ?? 0, now + skill.armorBreakMs);
      changed = true;
    }
    if (skill.debuff?.kind === 'curse') {
      p.curseUntil = Math.max(p.curseUntil ?? 0, now + skill.debuff.durationMs); changed = true;
    } else if (skill.debuff?.kind === 'vulnerable') {
      p.vulnerableUntil = Math.max(p.vulnerableUntil ?? 0, now + skill.debuff.durationMs); changed = true;
    }
    if (skill.dot) this.applyMonsterDot(m, p, skill.dot, now);
    if (changed) this.broadcastEffects(p, now);
  }

  private applyMonsterDot(m: Monster, p: Player, dot: import('@mmo/shared').MonsterDotSpec, now: number): void {
    const damage = Math.max(1, Math.round(m.attackDamage * dot.tickScale));
    if (dot.kind === 'bleed') {
      const existing = p.bleed;
      const active = existing && existing.until > now;
      p.bleed = { from: m.id, until: Math.max(active ? existing!.until : 0, now + dot.durationMs),
        nextAt: active ? existing!.nextAt : now + 1000, damage: Math.max(active ? existing!.damage : 0, damage) };
    } else if (dot.kind === 'burn') {
      const existing = p.burn;
      const active = existing && existing.until > now;
      p.burn = { fromId: m.id, until: Math.max(active ? existing!.until : 0, now + dot.durationMs),
        nextAt: active ? existing!.nextAt : now + 1000, damage: Math.max(active ? existing!.damage : 0, damage) };
    } else {
      const existing = p.spore;
      const active = existing && existing.until > now;
      const maxStacks = dot.maxStacks ?? 1;
      const stacks = Math.min(maxStacks, (active ? existing!.stacks : 0) + 1);
      p.spore = { fromId: m.id, until: Math.max(active ? existing!.until : 0, now + dot.durationMs),
        nextAt: active ? existing!.nextAt : now + 1000, damage: Math.max(active ? existing!.damage : 0, damage),
        stacks, maxStacks };
    }
    this.broadcastEffects(p, now);
  }

  private tickPlayerMonsterStatuses(p: Player, now: number): void {
    if (p.dead) return;
    const clearIf = (until: number | undefined, clear: () => void): boolean => {
      if (until !== undefined && until > 0 && until <= now) { clear(); return true; }
      return false;
    };
    let changed = false;
    if (clearIf(p.burn?.until, () => { p.burn = undefined; })) changed = true;
    if (clearIf(p.spore?.until, () => { p.spore = undefined; })) changed = true;
    if (clearIf(p.rootUntil, () => { p.rootUntil = undefined; })) changed = true;
    if (clearIf(p.vulnerableUntil, () => { p.vulnerableUntil = undefined; })) changed = true;
    if (clearIf(p.curseUntil, () => { p.curseUntil = undefined; })) changed = true;
    if (p.burn && now >= p.burn.nextAt) {
      const source = this.monstersById.get(p.burn.fromId);
      p.burn.nextAt += 1000;
      if (source) this.dealDamage(source, p, p.burn.damage, now, undefined, { monsterDot: 'burn' }, 'ground');
    }
    if (p.spore && now >= p.spore.nextAt && !p.dead) {
      const source = this.monstersById.get(p.spore.fromId);
      p.spore.nextAt += 1000;
      if (source) this.dealDamage(source, p, Math.max(1, p.spore.damage * p.spore.stacks), now, undefined, { monsterDot: 'spore' }, 'ground');
    }
    if (changed) this.broadcastEffects(p, now);
  }

  private createMonsterZone(m: Monster, spec: MonsterZoneSpec, x: number, z: number, now: number): void {
    if (this.monsterZones.size >= 128) this.monsterZones.delete(this.monsterZones.keys().next().value!);
    const id = this.nextZoneId++;
    const damage = Math.max(1, Math.round(m.attackDamage * spec.damageScale));
    this.monsterZones.set(id, {
      id, ownerId: m.id, fx: spec.fx, x, z, radius: spec.radius, until: now + spec.durationMs,
      nextTick: now + Math.max(200, spec.tickMs), tickMs: Math.max(200, spec.tickMs), damage,
      slowMs: spec.slowMs ?? 0, dot: spec.dot,
    });
    const info: MonsterZoneInfo = { id, fx: spec.fx, x, z, radius: spec.radius, until: now + spec.durationMs };
    this.messages.broadcastNear(m.id, { t: 'monsterZone', zone: info });
  }

  private tickMonsterZones(now: number): void {
    if (!this.monsterZones.size) return;
    for (const [id, zone] of [...this.monsterZones]) {
      if (now >= zone.until) {
        this.monsterZones.delete(id);
        this.messages.broadcastNear(zone.ownerId, { t: 'monsterZone', zone: null });
        continue;
      }
      if (now < zone.nextTick) continue;
      zone.nextTick += zone.tickMs;
      const owner = this.monstersById.get(zone.ownerId);
      if (!owner) continue;
      for (const p of this.players.values()) {
        if (p.dead || p.disconnectedUntil !== null || this.inSafeZone(p.x, p.z)) continue;
        if (Math.hypot(p.x - zone.x, p.z - zone.z) > zone.radius) continue;
        if (!this.monsterPathfinder.lineOfSight(zone.x, zone.z, p.x, p.z)) continue;
        const dealt = this.dealDamage(owner, p, zone.damage, now, undefined, { monsterSkill: 'zone' }, 'ground');
        if (dealt === false || p.dead) continue;
        let changed = false;
        if (zone.slowMs > 0) {
          p.frostUntil = Math.max(p.frostUntil ?? 0, now + zone.slowMs); changed = true;
        }
        if (zone.dot) this.applyMonsterDot(owner, p, zone.dot, now);
        if (changed) this.broadcastEffects(p, now);
      }
    }
  }

  private spawnMonsterMinions(m: Monster, spec: MonsterSummonSpec, now: number): void {
    void now;
    const owned = this.monsters.filter(other => other.ownerId === m.id && !other.dead).length;
    const room = Math.max(0, 4 - owned);
    const total = Math.min(spec.count, room);
    for (let i = 0; i < total; i++) {
      const angle = (i / Math.max(1, total)) * Math.PI * 2 + (m.id % 7) * .37;
      const radius = spec.radius ?? 1.6;
      const x = m.x + Math.cos(angle) * radius, z = m.z + Math.sin(angle) * radius;
      if (!isWalkable(this.map, x, z) || this.inSafeZone(x, z)) continue;
      if (!this.pathfinder.lineOfSight(m.x, m.z, x, z)) continue;
      if (this.monsters.some(other => !other.dead && Math.hypot(other.x - x, other.z - z) < 1)) continue;
      const id = this.spawnMonster(x, z, spec.kind, m.level, null, false, false,
        { clone: true, cloneOf: m.name, ownerId: m.id, cloneHpRatio: spec.hpRatio, cloneDamageRatio: spec.damageRatio });
      this.memeClones.add(id);
      this.messages.broadcastNear(m.id, { t: 'monsterCast', id: m.id, cast: null });
    }
  }

  private buffNearbyMonsters(m: Monster, buff: import('@mmo/shared').MonsterBuffSpec, now: number): void {
    const radius = buff.auraRadius ?? 0;
    if (radius <= 0) return;
    for (const other of this.monsters) {
      if (other === m || other.dead || other.kind !== 'monster') continue;
      if (buff.auraKinds && !buff.auraKinds.includes(other.monsterKind as RegularMonsterKind)) continue;
      if (Math.hypot(other.x - m.x, other.z - m.z) > radius) continue;
      this.ai.applyBuff(other, buff, now);
    }
  }

  private reflectAffixThorns(m: Monster, attacker: Player, raw: number, now: number): void {
    const damage = thornsDamage(raw, .15, attacker.maxHp, false, false);
    if (damage <= 0 || attacker.dead || this.inSafeZone(attacker.x, attacker.z)) return;
    attacker.hp = Math.max(0, attacker.hp - damage);
    attacker.lastAttacker = m.id;
    attacker.attackedAt = attacker.lastCombatAt = now;
    this.stats.hits++;
    this.messages.broadcastNear(attacker.id, { t: 'hit', from: m.id, to: attacker.id, damage, skillFx: { thorns: true } });
    if (attacker.hp === 0) this.kill(attacker, m, now);
  }

  private dismissMinions(ownerId: number, now: number): void {
    for (const child of this.monsters) {
      if (child.ownerId !== ownerId || child.dead) continue;
      child.hp = 0;
      child.dead = true;
      child.hideAt = Math.min(child.hideAt || now + 1000, now + 1000);
      child.action = undefined;
      child.castInfo = undefined;
      child.path = null;
      child.moving = false;
    }
  }

  private controlMs(target: Character, ms: number, pvp = false): number {
    if (target.kind !== 'player') return ms;
    const stats = pvp ? target.pvpStats : target.stats;
    const resist = stats.bonus?.controlResistance ?? 0;
    return Math.max(0, Math.round(ms * (1 - resist)));
  }

  /** 未命中返回 false，命中返回本次实际扣血量（含 0），在切磋恢复血量前结算。 */
  private dealDamage(attacker: Character, target: Character, amount: number, now: number,
    shot?: Extract<ServerMsg, { t: 'hit' }>['shot'],
    skillFx: NonNullable<Extract<ServerMsg, { t: 'hit' }>['skillFx']> = {},
    damageKind: 'melee' | 'ranged' | 'ground' | 'breath' = 'melee'): number | false {
    if (target.dead) return false;
    if (target.kind === 'player' && (target.reviveInvulnerableUntil ?? 0) > now) return false;
    if (attacker.kind === 'monster' && target.kind === 'player' && this.duels.arenaOf(target.id)) return false;
    if (target.kind === 'monster' && target.allianceBoss !== undefined && attacker.kind === 'player' &&
      this.platforms.allianceIdOf(attacker.characterId) !== target.allianceBoss) return false;
    // 在扣盾、挂负面状态和打断交互之前复查，范围伤害也不能绕过本村庇护。
    if (attacker.kind === 'player' && target.kind === 'player' && !this.canFightPlayer(attacker, target, now)) return false;
    const duel = this.duels.beforeDamage(attacker, target, now);
    // 失效的友方攻击不能在取消单挑后继续结算。
    if (!duel && attacker.kind === 'player' && target.kind === 'player' && attacker.faction === target.faction &&
      !this.platforms.atWar(attacker.characterId, target.characterId, now)) return false;
    const pvp = attacker.kind === 'player' && target.kind === 'player';
    const attackerStats = attacker.kind === 'player' ? (pvp ? attacker.pvpStats : attacker.stats) : undefined;
    const targetPlayerStats = target.kind === 'player' ? (pvp ? target.pvpStats : target.stats) : undefined;
    if (attacker.kind === 'player') this.setCombatStance(attacker, now + REGEN_DELAY_MS);
    if (attacker.kind === 'player' && attacker.profession.blessing && attacker.profession.blessing.until > now) {
      amount = Math.max(1, Math.round(amount * attacker.profession.blessing.damage));
      skillFx.blessing = true;
    }
    if (attacker.kind === 'player' && attacker.bloodlustUntil > now) amount = Math.max(1, Math.round(amount * 1.18));
    if (attacker.kind === 'player' && target.kind === 'monster' && attacker.springBuffActive) {
      amount = Math.max(1, Math.round(amount * (1 + SPRING_BUFF.monsterDamagePct)));
    }
    if (attacker.kind === 'player') {
      const talentDamage = talentEffects(attacker.classId, attacker.talents).damagePct;
      if (talentDamage) amount = Math.max(1, Math.round(amount * (1 + talentDamage)));
    }
    /** 减伤前的伤害，反甲按它结算。 */
    const raw = amount;
    /** 坚守状态要在击杀重置之前读出来，否则濒死一击的反甲会丢掉翻倍。 */
    const guarded = target.kind === 'player' && target.guardUntil > now;
    const shouted = target.kind === 'player' && target.battleShoutUntil > now;
    const blocking = target.kind === 'player' && target.blockUntil > now && attacker !== target &&
      (damageKind === 'melee' || damageKind === 'ranged');
    if (this.jumpAvoids(target, now, damageKind)) {
      if (!duel && attacker.kind === 'player' && target.kind === 'player') attacker.lastPvpAt = target.lastPvpAt = now;
      return false;
    }
    if (target.kind === 'player' && (target.dodgeUntil ?? 0) > now) {
      if (!duel && attacker.kind === 'player') attacker.lastPvpAt = target.lastPvpAt = now;
      return false;
    }
    if (target.kind === 'monster' && (target.brokenArmorUntil ?? 0) > now) amount = Math.round(amount * ARMOR_BREAK_MONSTER_MULTIPLIER);
    // 怪物抗性与易伤、正面/背后、破绽和技能减伤。
    if (target.kind === 'monster') {
      if (attacker.kind === 'player' && target.hp > 0 && target.hp <= target.maxHp * .35 && (attackerStats?.executeDamage ?? 0) > 0)
        amount = Math.max(1, Math.round(amount * (1 + attackerStats!.executeDamage!)));
      if (attacker.kind === 'player' && target.monsterKind !== 'ancientDragon' && !target.eventKind) {
        let tag: DamageTag = 'melee';
        if (skillFx.bleed || skillFx.monsterDot) tag = 'dot';
        else if (skillFx.spell === 'fireBolt') tag = 'fire';
        else if (skillFx.spell === 'frostBolt' || skillFx.spell === 'frostStorm') tag = 'frost';
        else if (skillFx.spell === 'arcaneBurst' || skillFx.spell === 'starfall' || skillFx.technique === 'holyShock') tag = 'arcane';
        else if (damageKind === 'ranged') tag = 'ranged';
        const extra = target.affixes?.map(id => MONSTER_AFFIXES[id]);
        const resist = monsterResistances(target.monsterKind as RegularMonsterKind, target.level, extra)[tag] ?? 0;
        if (resist) amount = Math.max(1, Math.round(amount * (1 + resist)));
        const def = MONSTERS[target.monsterKind as RegularMonsterKind];
        if (def.frontArmor && attacker.id === target.targetId) amount = Math.max(1, Math.round(amount * (1 - def.frontArmor)));
        if (def.backWeakness && target.targetId && attacker.id !== target.targetId) amount = Math.max(1, Math.round(amount * (1 + def.backWeakness)));
      }
      if (target.eventKind === 'nian') {
        const nian = this.spring && this.springNianMonster();
        if (nian && nian.id === target.id && this.spring && attacker.kind === 'player') {
          const dark = this.spring.lanterns.filter((lit) => !lit).length;
          if (this.spring.shield > 0) amount = Math.max(1, Math.round(amount * SPRING_NIAN.shieldDamageFactor * Math.max(0.6, 1 - dark * 0.1)));
          else if (now < this.spring.staggerUntil) amount = Math.max(1, Math.round(amount * SPRING_NIAN.staggerDamageFactor));
          else if (dark) amount = Math.max(1, Math.round(amount * Math.max(0.6, 1 - dark * 0.1)));
          amount = this.springNianIncomingDamage(nian, amount, now);
          if (amount <= 0) return false;
        }
      } else {
        const takenMult = monsterDamageTakenMultiplier(target, now);
        if (takenMult !== 1) amount = Math.max(1, Math.round(amount * takenMult));
      }
    }
    if (target.kind === 'player') {
      if ((target.curseUntil ?? 0) > now) amount = Math.max(1, Math.round(amount * 1.1));
      if ((target.vulnerableUntil ?? 0) > now) amount = Math.max(1, Math.round(amount * 1.2));
      const lowGuard = targetPlayerStats?.bonus?.lowHealthReduction ?? 0;
      if (lowGuard > 0 && target.hp > 0 && target.hp <= target.maxHp * .4) {
        amount = Math.max(1, Math.round(amount * (1 - lowGuard)));
      }
      const runeGuard = targetPlayerStats?.damageReduction ?? 0;
      if (runeGuard > 0) {
        const factor = attacker.kind === 'player' ? .5 : 1;
        amount = Math.max(1, Math.round(amount * (1 - runeGuard * factor)));
      }
      if (attacker.kind === 'player') {
        const execute = attackerStats?.executeDamage ?? 0;
        if (execute > 0 && target.hp > 0 && target.hp <= target.maxHp * .35) {
          amount = Math.max(1, Math.round(amount * (1 + execute)));
        }
      }
    }
    // 绝绝子：濒死硬气的 1.5 秒内完全不吃伤害。
    if (target.kind === 'monster' && (target.laststandUntil ?? 0) > now) return 0;
    if (target.kind === 'player') {
      this.setCombatStance(target, now + REGEN_DELAY_MS);
      this.interactions.cancel(target);
      this.relics.cancel(target, '受到攻击，物资读条已中断。');
      this.cancelReturnCast(target, '受到攻击，回城卷引导已中断。');
      target.rationsUntil = target.nextRationAt = undefined;
      // 已排除闪避、跳跃，按减伤前的定向普攻记录。护甲、护盾和免死不会惩罚前排。
      if (attacker.kind === 'monster' && damageKind === 'melee' && attacker.targetId === target.id) {
        attacker.rewards?.take(target.characterId, raw, now);
      }
      // 守桥誓约只挡首领/精锐的伤害，普通怪不触发。
      if (this.setActive(target, 'oathkeeper', 2) && attacker.kind === 'monster' &&
        (attacker === this.boss || attacker.elite)) amount = Math.max(1, Math.round(amount * .92));
      if (target.setRuntime.lastStandUntil > now) amount = Math.max(1, Math.round(amount * SET_LAST_STAND_DAMAGE_MULTIPLIER));
      if (attacker.kind === 'monster' && attacker.monsterKind === 'demon' && attacker.level >= 26 &&
          (target.fireResistUntil ?? 0) > now) amount = Math.max(1, Math.round(amount * .7));
      if (target.guardUntil > now) {
        amount = Math.max(1, Math.round(amount * GUARD_DAMAGE_MULTIPLIER));
        skillFx.guarded = true;
      }
      const s = target.profession;
      if ((s.guard ?? 0) > now) {
        amount = Math.max(1, Math.round(amount * .55));
        skillFx.guarded = true;
      }
      if ((s.wardUntil ?? 0) > now) {
        amount = Math.max(1, Math.round(amount * .92));
        skillFx.guarded = true;
      }
      if ((s.survival ?? 0) > now) amount = Math.max(1, Math.round(amount * .5));
      if (s.blessing && s.blessing.until > now) {
        amount = Math.max(1, Math.round(amount * s.blessing.reduction));
        skillFx.blessing = true;
      }
      if (shouted) {
        amount = Math.max(1, Math.round(amount * BATTLE_SHOUT_DAMAGE_MULTIPLIER));
        skillFx.shouted = true;
      }
      if (blocking) {
        amount = Math.max(1, Math.round(amount * BLOCK_DAMAGE_MULTIPLIER));
        skillFx.blocked = true;
        if (target.classId === 'knight') this.addHoly(target, HOLY_GAIN_BLOCK);
        target.counterReadyUntil = Math.max(target.counterReadyUntil, now + BLOCK_COUNTER_WINDOW_MS);
        target.counterEmpoweredUntil = Math.max(target.counterEmpoweredUntil, now + BLOCK_COUNTER_WINDOW_MS);
        this.broadcastEffects(target, now);
      }
      if (attacker === this.boss && this.setActive(target,'dragonvow',2)) amount = Math.round(amount * .92);
      const aura = (target.classId === 'knight' && target.level >= 20) ||
        this.allies(target).some(m => m.classId === 'knight' && m.level >= 20);
      amount = armoredDamage(amount, targetPlayerStats!.armor * (shouted ? BATTLE_SHOUT_ARMOR_MULTIPLIER : 1) * (aura ? 1.08 : 1) * ((target.brokenArmorUntil ?? 0) > now ? ARMOR_BREAK_MULTIPLIER : 1) * (1 - (attacker.kind === 'player' ? (attackerStats?.pierce ?? 0) : 0)));
      amount = this.protect(target, this.absorbSetShield(target, amount, now), attacker.kind === 'player', now);
    }
    if (target.kind === 'player') {
      const shieldBonus = targetPlayerStats?.bonus?.hitShield ?? 0;
      if (shieldBonus > 0 && now >= (target.bonusShieldReadyAt ?? 0) && this.critRandom() < BONUS_MECHANIC_RULES.hitShield.trigger) {
        const value = Math.round(target.maxHp * shieldBonus);
        target.shieldAmount = Math.max(target.shieldAmount, 0) + value;
        target.shieldUntil = now + BONUS_MECHANIC_RULES.hitShield.durationMs;
        target.bonusShieldReadyAt = now + bonusMechanicCooldown(BONUS_MECHANIC_RULES.hitShield.cooldownMs, attacker.kind === 'player');
        this.broadcastEffects(target, now);
      }
    }
    if (target.kind === 'player' && target.shieldUntil > now && target.shieldAmount > 0) {
      const absorbed = Math.min(amount, target.shieldAmount);
      target.shieldAmount -= absorbed; amount -= absorbed; skillFx.absorbed = absorbed;
      this.stats.shieldAbsorbed += absorbed;
      this.broadcastEffects(target, now);
    }
    if (target.kind === 'player' && target.classId === 'knight' && target.level >= 25 && !duel &&
        !this.duels.opponentId(target.id) && attacker.kind === 'monster' && amount >= target.hp && now >= (target.profession.survivalReady ?? 0)) {
      target.profession.survivalReady = now + 90000;
      target.profession.survival = now + 2000;
      amount = target.hp - 1;
    }
    // 怪物技能护盾先吸收伤害，破盾时通知附近玩家。
    if (target.kind === 'monster' && (target.shield ?? 0) > 0 && amount > 0) {
      const absorbed = Math.min(target.shield!, amount);
      target.shield! -= absorbed;
      amount -= absorbed;
      if (target.shield === 0) {
        target.shieldUntil = undefined;
        this.messages.broadcastNear(target.id, { t: 'monsterState', id: target.id, phase: target.phase, staggerUntil: target.staggerUntil });
      }
    }
    // 两种护盾都先吸收，余下仍致命时才触发不屈誓约或月幕回生。
    if (target.kind === 'player' && this.setActive(target, 'moonveil', 6) && !duel &&
      this.duels.opponentId(target.id) === 0 && attacker.kind === 'monster' && amount >= target.hp &&
      target.mana >= SET_MOON_REVIVE_MANA && now >= target.setRuntime.moonReviveReadyAt) {
      const before = target.hp;
      target.hp = Math.max(1, Math.round(target.maxHp * SET_MOON_REVIVE_HEAL_FRACTION));
      target.mana -= SET_MOON_REVIVE_MANA;
      target.setRuntime.moonReviveReadyAt = now + SET_MOON_REVIVE_COOLDOWN_MS;
      target.lastCombatAt = now;
      this.sendMana(target);
      this.messages.broadcastNear(target.id, { t: 'heal', id: target.id, amount: target.hp - before });
      this.setFx(target, 6, 'moonRevive', target.hp - before, true);
      this.sendSetState(target, now);
      return 0;
    }
    if (target.kind === 'player' && this.setActive(target, 'oathkeeper', 6) && !duel &&
      attacker.kind === 'monster' && amount >= target.hp && now >= target.setRuntime.lastStandReadyAt) {
      const before = target.hp;
      target.hp = Math.max(1, Math.round(target.maxHp * SET_LAST_STAND_HEAL_FRACTION));
      target.setRuntime.lastStandUntil = now + SET_LAST_STAND_DURATION_MS;
      target.setRuntime.lastStandReadyAt = now + SET_LAST_STAND_COOLDOWN_MS;
      target.lastCombatAt = now;
      this.messages.broadcastNear(target.id, { t: 'heal', id: target.id, amount: target.hp - before });
      this.setFx(target, 6, 'lastStand', target.hp - before, true);
      this.sendSetState(target, now);
      return 0;
    }
    const defeated = duel && amount >= target.hp - 1;
    // 摸鱼佬：摸鱼期间挨打更疼，鼓励趁它停手时打完。
    if (target.kind === 'monster' && (target.lazyUntil ?? 0) > now)
      amount = Math.max(1, Math.round(amount * MEME_MONSTER_TUNING.lazy.damageTakenMultiplier));
    // 躺平：摆烂期间受到更多伤害，鼓励趁它躺下时打完。
    if (target.kind === 'monster' && (target.slackUntil ?? 0) > now)
      amount = Math.max(1, Math.round(amount * MEME_MONSTER_TUNING.slack.damageTakenMultiplier));
    // 尊嘟假嘟：每第 3 次受击装傻，只吃一半伤害。
    if (target.kind === 'monster' && target.meme === 'dodge' && amount > 0) {
      const tuning = MEME_MONSTER_TUNING.dodge;
      target.dodges = (target.dodges ?? 0) + 1;
      if (target.dodges % tuning.everyHits === 0) {
        amount = Math.max(1, Math.round(amount * tuning.damageMultiplier));
        this.memeStrike(target, `「${target.name}」装傻：尊嘟假嘟，这一下没完全打到。`);
      }
    }
    // 打断：可打断技能在预警期内受到足量伤害或硬控会中止并进入破绽。
    if (target.kind === 'monster' && attacker.kind === 'player' && amount > 0 && target.hp > 0) {
      this.ai.interruptCast(target, now, (target.stunnedUntil ?? 0) > now, amount, skillFx.crit ? { crit: true } : undefined);
      if (target === this.boss && target.bossCast?.skill === 'roar' && amount >= target.maxHp * .01) {
        target.bossCast = null;
        target.nextBossSkillAt = now + ANCIENT_DRAGON.skillIntervalMs;
        target.staggerUntil = Math.max(target.staggerUntil ?? 0, now + 1500);
        target.staggerDamageMult = 1.2;
        this.messages.broadcastNear(target.id, { t: 'bossCast', id: target.id, cast: null });
        this.messages.broadcastNear(target.id, { t: 'monsterState', id: target.id, phase: target.phase, staggerUntil: target.staggerUntil });
      }
    }
    amount = Math.min(duel ? Math.max(0, target.hp - 1) : target.hp, amount);
    target.hp = Math.max(0, target.hp - amount);
    if (target.kind === 'monster' && target.eventKind === 'nian' && target.hp > 0) {
      const nian = this.springNianMonster();
      if (nian && nian.id === target.id) this.afterSpringNianDamage(nian, now);
    }
    if (target.kind === 'monster') {
      this.memeThreshold(target, now);
      if (amount > 0) this.memeOnDamaged(target);
    }
    if (amount > 0 && shot && attacker.kind === 'player' && attacker.classId === 'archer') {
      this.rewardRangerHit(attacker, now);
    }
    if (target.kind === 'player' && amount > 0 && !duel) this.updateSundrake(target, now);
    this.stats.hits++;
    if (attacker.kind === 'player') attacker.lastCombatAt = now;
    if (attacker === this.boss) this.engageDragon(now);
    if (target.kind === 'player') target.lastCombatAt = now;
    if (attacker.kind === 'player' && target.kind === 'player') {
      if (!duel) {
        attacker.lastPvpAt = target.lastPvpAt = now;
        this.military.hit(attacker, target, amount, now);
        if (amount > 0) this.frontline.onDamage(attacker, target, amount, now);
      }
      target.lastAttacker = attacker.id;
      target.attackedAt = now;
      this.view.pinPlayer(target, attacker);
    }

    this.messages.broadcastNear(target.id, { t: 'hit', from: attacker.id, to: target.id, damage: amount,
      ...(shot ? { shot } : {}), ...(Object.keys(skillFx).length ? { skillFx } : {}) });
    if (amount > 0) {
      if (attacker.kind === 'player') {
        const ultimateHit = typeof skillFx.technique === 'string' && isUltimateId(skillFx.technique);
        const skillHit = !!(skillFx.spell || skillFx.technique);
        if (!ultimateHit) this.addUltimateCharge(attacker, skillHit ? ULTIMATE_GAIN_SKILL : ULTIMATE_GAIN_HIT);
        if (skillHit && attacker.classId === 'adventurer') this.addRage(attacker, RAGE_GAIN_SKILL);
        else if (skillHit && attacker.classId === 'knight') this.addHoly(attacker, HOLY_GAIN_SKILL);
      }
      if (target.kind === 'player') {
        this.addUltimateCharge(target, ULTIMATE_GAIN_DAMAGE_TAKEN);
        if (target.classId === 'adventurer') this.addRage(target, RAGE_GAIN_HIT_TAKEN);
        else if (target.classId === 'knight') this.addHoly(target, HOLY_GAIN_HIT_TAKEN);
      }
    }

    // hit 会在拥堵时丢弃，选敌不能依赖它。这里只提示本人，不代替客户端选敌或追击。
    if (attacker.kind === 'monster' && target.kind === 'player' && amount > 0 && target.hp > 0 &&
      target.disconnectedUntil === null && !target.targetId && !target.moving && !target.path &&
      !target.pendingTarget && target.pathJobSeq === null && !this.inSafeZone(target.x, target.z)) {
      target.conn.send({ t: 'retaliationHint', from: attacker.id, time: now, targetSeq: target.targetSeq ?? 0 });
    }

    if (target.kind === 'monster' && attacker.kind === 'player') {
      this.recordMonsterHit(target, attacker, amount, now, skillFx);
      if (target.allianceBoss !== undefined && amount > 0) this.platforms.onAllianceBossDamage(attacker.characterId, amount, now);
      // 杠精：近战反伤，走独立的 hit，不再递归触发反甲。
      if (target.meme === 'thorns' && amount > 0 && damageKind === 'melee' && target.hp > 0)
        this.reflectMemeThorns(target, attacker, raw, now);
      if (target.affixes?.includes('thorns') && amount > 0 && damageKind === 'melee' && target.hp > 0)
        this.reflectAffixThorns(target, attacker, raw, now);
    } else if (attacker.kind === 'monster' && target.kind === 'player') {
      // 命中就记时刻，治疗仇恨靠它判断「正被这只怪攻击」。
      attacker.lastAttacked.set(target.id, now);
    }
    // 吸血：按实际造成的伤害回血，PvP 减半，单次不超过最大生命的 4%。
    if (attacker.kind === 'player' && amount > 0) {
      const s = attacker.profession;
      if (attacker.classId === 'adventurer' && attacker.level >= 20 && (target.brokenArmorUntil ?? 0) > now && (s.pursuitReady ?? 0) <= now) {
        s.pursuit = now + 3000;
        s.pursuitReady = now + 8000;
        this.broadcastEffects(attacker, now);
      }
      const blood = attacker.classId === 'adventurer' && attacker.level >= 25 && attacker.hp < attacker.maxHp * .4 ? .05 : 0;
      const rate = Math.min(AFFIX_CAPS.lifesteal, attacker.stats.lifesteal + blood + (attacker.bloodlustUntil > now ? .05 : 0)) + (this.dragonBloodActive(attacker, now) ? SET_DRAGON_BLOOD_LIFESTEAL : 0);
      let heal = lifestealHeal(amount, rate, attacker.maxHp, target.kind === 'player');
      if (attacker.spellLifestealBudget !== undefined) {
        heal = Math.min(heal, attacker.spellLifestealBudget); attacker.spellLifestealBudget -= heal;
      }
      if (heal > 0) {
        const before = attacker.hp;
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        if (target.kind === 'monster') this.addHealThreat(attacker, attacker, attacker.hp - before, now);
        this.messages.broadcastNear(attacker.id, { t: 'heal', id: attacker.id, amount: heal, source: 'lifesteal' });
      }
    }
    if (!duel && target.hp === 0) this.kill(target, attacker, now);
    // 反甲只对可交战的近战目标生效；反弹伤害不会递归触发吸血和反甲。
    if (target.kind === 'player' && damageKind === 'melee' && attacker !== target &&
      (attacker.kind !== 'player' || this.canFightPlayer(target, attacker, now))) {
      let thornsRate = target.stats.thorns;
      if (this.dragonBloodActive(target, now)) thornsRate *= attacker.kind === 'player' ? 1.5 : SET_DRAGON_BLOOD_THORNS_MULTIPLIER;
      const reflect = thornsDamage(raw, thornsRate, target.maxHp, guarded, attacker.kind === 'player');
      if (reflect > 0) {
        attacker.brokenArmorUntil = now + THORNS_ARMOR_BREAK_MS + (this.setActive(target, 'dragonspawn', 4) ? 1_000 : 0);
        this.broadcastEffects(attacker, now);
        this.applyReflectedDamage(attacker, reflect, now, target);
      }
    }
    // 反甲仍属于这次切磋：先结算反弹，再结束单挑，避免获胜一击把反伤变成真实 PvP 伤害。
    if (duel && defeated && attacker.kind === 'player' && target.kind === 'player' &&
        this.duels.pair(attacker.id, target.id, now)) this.duels.defeated(attacker, target, now);
    return amount;
  }

  /** 反甲反弹：直接扣血并广播，不走 dealDamage，因此不递归，也不会触发吸血与反甲。 */
  private applyReflectedDamage(attacker: Character, amount: number, now: number, source: Player): void {
    if (attacker.dead || amount <= 0) return;
    if (attacker.kind === 'player' && !this.canFightPlayer(source, attacker, now)) return;
    // 切磋中同样只打到剩 1 点血，由单挑判定胜负而不是真的击杀。
    const duel = attacker.kind === 'player' && this.duels.pair(attacker.id, source.id, now);
    let absorbed = 0;
    if (attacker.kind === 'player') amount = this.absorbSetShield(attacker, amount, now);
    if (attacker.kind === 'player' && attacker.shieldUntil > now && attacker.shieldAmount > 0) {
      absorbed = Math.min(amount, attacker.shieldAmount); attacker.shieldAmount -= absorbed; amount -= absorbed;
      this.stats.shieldAbsorbed += absorbed; this.broadcastEffects(attacker, now);
    }
    const defeated = duel && amount >= attacker.hp - 1;
    const dealt = Math.min(duel ? Math.max(0, attacker.hp - 1) : attacker.hp, amount);
    attacker.hp = Math.max(0, attacker.hp - dealt);
    if (attacker.kind === 'player' && dealt > 0 && !duel) this.updateSundrake(attacker, now);
    this.stats.hits++;
    if (attacker.kind === 'player') attacker.lastCombatAt = now;
    if (source.kind === 'player') source.lastCombatAt = now;
    if (attacker.kind === 'player' && source.kind === 'player') {
      if (!duel) {
        attacker.lastPvpAt = source.lastPvpAt = now;
        this.military.hit(source, attacker, dealt, now);
      }
      attacker.lastAttacker = source.id;
      attacker.attackedAt = now;
      this.view.pinPlayer(attacker, source);
    }
    this.messages.broadcastNear(attacker.id, { t: 'hit', from: source.id, to: attacker.id, damage: dealt, skillFx: { thorns: true, ...(absorbed ? { absorbed } : {}) } });
    if (attacker.kind === 'monster') {
      this.recordMonsterHit(attacker, source, dealt, now);
    }
    if (duel && attacker.kind === 'player') {
      if (defeated) this.duels.defeated(source, attacker, now);
    } else if (attacker.hp === 0) this.kill(attacker, source, now);
  }

  /** 套装追加伤害：不走 dealDamage，避免再次触发吸血、反甲、词条和套装本身。 */
  private applySetDamage(attacker: Player, target: Character, amount: number, now: number, effect: SetFxKind): number {
    if (target.dead || amount <= 0) return 0;
    if (target.kind === 'player' && !this.canFightPlayer(attacker, target, now)) return 0;
    const duel = this.duels.pair(attacker.id, target.id, now);
    if (!duel && target.kind === 'player' && attacker.faction === target.faction &&
      !this.platforms.atWar(attacker.characterId, target.characterId, now)) return 0;
    this.setCombatStance(attacker, now + REGEN_DELAY_MS);
    if (target.kind === 'player') {
      this.setCombatStance(target, now + REGEN_DELAY_MS);
      amount = this.protect(target, this.absorbSetShield(target, amount, now), attacker.kind === 'player', now);
      if (target.shieldUntil > now && target.shieldAmount > 0) {
        const absorbed = Math.min(amount, target.shieldAmount);
        target.shieldAmount -= absorbed;
        amount -= absorbed;
        this.stats.shieldAbsorbed += absorbed;
        this.broadcastEffects(target, now);
      }
    }
    const defeated = Boolean(duel) && amount >= target.hp - 1;
    let dealt = Math.min(duel ? Math.max(0, target.hp - 1) : target.hp, amount);
    if (target.kind === 'monster' && target.eventKind === 'nian') {
      const nian = this.springNianMonster();
      if (nian && nian.id === target.id) dealt = this.springNianIncomingDamage(nian, dealt, now);
    }
    if (dealt <= 0) return 0;
    target.hp = Math.max(0, target.hp - dealt);
    const targetChar = target as Character;
    const attackerChar = attacker as Character;
    if (targetChar.kind === 'monster' && targetChar.eventKind === 'nian') {
      if (attackerChar.kind === 'player') this.addSpringContribution(attackerChar.id, 'damage', dealt, now);
      if (target.hp > 0) {
        const nian = this.springNianMonster();
        if (nian && nian.id === target.id) this.afterSpringNianDamage(nian, now);
      }
    }
    if (targetChar.kind === 'player' && attackerChar.kind === 'monster' && attackerChar.eventKind === 'nian' && dealt > 0) {
      this.addSpringContribution(targetChar.id, 'taken', dealt, now);
    }
    if (target.kind === 'player' && !duel) this.updateSundrake(target, now);
    this.stats.hits++;
    attacker.lastCombatAt = now;
    if (target.kind === 'player') {
      target.lastCombatAt = now;
      if (!duel) {
        attacker.lastPvpAt = target.lastPvpAt = now;
        this.military.hit(attacker, target, dealt, now);
      }
      target.lastAttacker = attacker.id;
      target.attackedAt = now;
      this.view.pinPlayer(target, attacker);
    }
    this.messages.broadcastNear(target.id, { t: 'hit', from: attacker.id, to: target.id, damage: dealt,
      skillFx: { set: effect } });
    if (target.kind === 'monster') {
      this.recordMonsterHit(target, attacker, dealt, now);
    }
    if (duel && defeated && attacker.kind === 'player' && target.kind === 'player') this.duels.defeated(attacker, target, now);
    else if (target.hp === 0) this.kill(target, attacker, now);
    return dealt;
  }

  /** 碎甲连锁把破甲扩散给 4 米内另一个敌人；切磋中不扩散。 */
  private spreadBreakerArmor(p: Player, target: Character, now: number): void {
    if (!this.setActive(p, 'breaker', 6) || this.duels.pair(p.id, target.id, now)) return;
    if ((target.brokenArmorUntil ?? 0) <= now || now < p.setRuntime.breakerSpreadReadyAt) return;
    if (this.setRandom() >= SET_BREAKER_SPREAD_CHANCE) return;
    let other: Monster | undefined;
    let nearest = SET_BREAKER_SPREAD_RADIUS;
    for (const entity of this.entities.values()) {
      if (entity.kind !== 'monster' || entity === target || entity.dead || !entity.inWorld) continue;
      const distance = Math.hypot(entity.x - target.x, entity.z - target.z);
      if (distance > nearest || !this.pathfinder.lineOfSight(target.x, target.z, entity.x, entity.z)) continue;
      other = entity;
      nearest = distance;
    }
    if (!other) return;
    other.brokenArmorUntil = now + SET_BREAKER_SPREAD_MS;
    p.setRuntime.breakerSpreadReadyAt = now + SET_BREAKER_SPREAD_COOLDOWN_MS;
    this.broadcastEffects(other, now);
    this.setFx(p, 6, 'breakerSpread', undefined, true);
  }


  private jumpAvoids(target: Character, now: number, damageKind: 'melee' | 'ranged' | 'ground' | 'breath'): boolean {
    return target.kind === 'player' && target.motion?.skill === 'jump' &&
      now >= target.motion.start + JUMP_AIRBORNE_FROM_MS && now < target.motion.start + JUMP_AIRBORNE_UNTIL_MS &&
      (damageKind === 'melee' || damageKind === 'ground');
  }

  private kill(e: Character, attacker: Character, now: number): void {
    this.duels.interrupt(e.id, 'interrupted', now);
    e.hp = 0;
    e.motion = undefined; e.brokenArmorUntil = undefined;
    e.dead = true;
    e.path = null;
    e.moving = false;
    e.frostUntil = e.stunnedUntil = undefined;
    e.bleed = undefined; e.burn = undefined; e.spore = undefined;
    e.rootUntil = undefined; e.vulnerableUntil = undefined; e.curseUntil = undefined;
    if (e.kind === 'player') {
      this.cancelReturnCast(e);
      this.cancelCast(e.id, now);
      this.cancelReviveCast(e, now);
      // 清除持续效果与未完成的攻击，倒地不能重置被动技能的冷却。
      const { survivalReady, pursuitReady } = e.profession;
      e.profession = { survivalReady, pursuitReady };
      e.shieldUntil = e.shieldAmount = 0;
      e.bloodlustUntil = 0; e.arcaneEmpowerUntil = 0; e.windwalkUntil = 0;
      e.reviveInvulnerableUntil = undefined;
      e.ultimateCharge = 0;
    }
    if (e.kind === 'player') {
      this.setCombatStance(e, undefined);
      if (e.mount) {
        delete e.mount;
        e.quests.meta.mount = null;
        this.broadcastMount(e);
      }
      this.setPlayerTarget(e, 0);
      e.repelUntil = e.armorBreakUntil = e.dodgeUntil = undefined;
      e.rationsUntil = e.nextRationAt = e.fireResistUntil = undefined;
      e.firearm.rounds = 0;
      e.firearm.charge = 0;
      e.firearm.chargeUntil = null;
      e.staffStillSince = now;
      this.cancelReload(e);
      this.sendFirearmState(e);
      this.stopPlayer(e);
      const pvpDeath = this.frontline.onDeath(e, attacker.kind === 'player', now);
      const canRevive = this.partyCanRevive(e);
      e.respawnAt = now + Math.max(pvpDeath?.ms ?? PLAYER_RESPAWN_MS, canRevive ? REVIVE_WINDOW_MS : 0);
      e.pvpRespawn = pvpDeath?.point;
      this.sendUltimate(e);
      e.chargedStrikeUntil = e.guardUntil = e.battleFuryUntil = 0;
      e.battleShoutUntil = e.blockUntil = e.counterReadyUntil = e.counterEmpoweredUntil = 0;
      e.setRuntime = {
        breakerSpreadReadyAt: 0, oathShield: 0, oathShieldUntil: 0, nextOathShieldAt: now + SET_OATH_SHIELD_INTERVAL_MS,
        lastStandUntil: 0, lastStandReadyAt: 0, dragonBloodUntil: 0, dragonBloodReadyAt: 0,
        moonReviveReadyAt: 0, sundrakeUntil: 0, sundrakeReadyAt: 0,
      };
      this.sendSetState(e, now);
      this.broadcastEffects(e, now);
      this.relics.lose(e);
      e.diedInPvp = attacker.kind === 'player';
      if (e.disconnectedUntil !== null) {
        e.disconnectedUntil = this.relics.hasOrAcquiring(e) ? Math.max(e.disconnectedUntil, e.respawnAt) : e.respawnAt;
      }
      const victimHeat = e.pvpHeat;
      if (victimHeat > 0) {
        e.pvpHeat = 0;
        e.pvpHeatAt = 0;
        this.pvpDirty = true;
      }
      if (attacker.kind === 'player') {
        if (canRevive) e.pendingPvpDeath = { attackerId: attacker.id, attackerCharacterId: attacker.characterId,
          victimHeat, settleAt: e.respawnAt };
        else {
          this.dropPlayerLoot(e, attacker.characterId, now);
          this.platforms.onPvpKill(attacker, e, now);
          this.creditPvpKill(attacker, e, victimHeat, now);
        }
      }
      this.forgetThreat(e.id);
    } else {
      // 春节活动怪物由活动状态机单独结算，不进入普通怪物经验、掉落和复活流程。
      if (e.eventKind) {
        this.onSpringMonsterDeath(e, attacker, now);
        return;
      }
      // 死亡立即清除战斗仇恨，结算只读独立的奖励贡献。
      if (attacker.kind === 'player') this.addUltimateCharge(attacker, ULTIMATE_GAIN_KILL);
      this.ai.onDeath(e, now);
      if (e.bossCast) this.messages.broadcastNear(e.id, { t: 'bossCast', id: e.id, cast: null });
      e.bossCast = null;
      if (this.relics.guardDied(e.id)) { e.contributions.clear(); return; }
      if (e.allianceBoss !== undefined) {
        e.rewards?.clear();
        e.contributions.clear();
      } else if (e.monsterKind === 'ancientDragon') {
        this.settleDragon(e, now);
      } else {
        this.memeDeath(e, now);
        this.ai.triggerDeathSkills(e, now);
        if (e.clone) {
          // 召唤物与分身没有经验与掉落；母菇的召唤物死亡时为主人回血。
          if (e.ownerId !== undefined) {
            const owner = this.monstersById.get(e.ownerId);
            if (owner && !owner.dead && owner.monsterKind !== 'ancientDragon' &&
              unlockedMonsterSkills(owner.monsterKind as RegularMonsterKind, owner.level).some(skill => skill.passive === 'motherMushroom')) {
              const heal = Math.min(owner.maxHp - owner.hp, Math.round(owner.maxHp * .08));
              if (heal > 0) { owner.hp += heal; this.messages.broadcastNear(owner.id, { t: 'heal', id: owner.id, amount: heal }); }
            }
          }
        } else {
          this.dismissMinions(e.id, now);
          this.rewardRegularMonster(e, now);
          this.dropLoot(e, now);
        }
        e.rewards?.clear();
        e.contributions.clear();
      }
    }
  }

  /**
   * 玩家在出生点满血复活。
   * 用“离开再进入”实现：周围的人和玩家自己都按普通的 leave、enter 处理，不需要专门的传送消息。
   */
  private respawn(p: Player, now: number): void {
    if (p.pendingPvpDeath) this.finalizePendingPvpDeath(p, now);
    this.military.respawn(p, now);
    p.focus = 100;
    p.rage = RAGE_MAX; p.holy = HOLY_MAX; p.arcaneCharge = 0; p.magicElement = undefined;
    p.mana = maxMana(p.classId, p.level, p.activePoints); this.sendMana(p);
    this.sendResources(p);
    this.removeFromView(p, true);
    const pvpPoint = p.pvpRespawn;
    p.pvpRespawn = undefined;
    const pos = pvpPoint && isWalkable(this.map, pvpPoint.x, pvpPoint.z) && !this.inSafeZone(pvpPoint.x, pvpPoint.z)
      ? pvpPoint : this.randomSpawn(p.faction);
    p.x = pos.x;
    p.z = pos.z;
    p.hp = p.maxHp;
    p.dead = false;
    p.diedInPvp = false;
    p.pendingPvpDeath = undefined;
    p.pvpHeat = 0;
    p.pvpHeatAt = 0;
    p.lastCombatAt = now;
    p.lastPvpAt = -Infinity;
    p.lastAttacker = 0;
    p.enteredWorldAt = now;
    p.reviveCast = undefined; p.reviveInvulnerableUntil = undefined;
    p.bloodlustUntil = 0; p.arcaneEmpowerUntil = 0; p.windwalkUntil = 0;
    p.setRuntime.nextOathShieldAt = now + SET_OATH_SHIELD_INTERVAL_MS;
    this.view.addToView(p);
    this.sendSetState(p, now);
  }

  private updatePvpHeat(p: Player, now: number): void {
    if (p.pvpHeat <= 0) {
      if (p.pvpHeatAt !== 0) p.pvpHeatAt = 0;
      return;
    }
    const next = decayedHeat(p.pvpHeat, p.pvpHeatAt, now);
    if (next.heat !== p.pvpHeat || next.heatAt !== p.pvpHeatAt) {
      p.pvpHeat = next.heat;
      p.pvpHeatAt = next.heatAt;
      this.pvpDirty = true;
    }
  }

  private sendPvpState(p: Player, now: number, frontline = this.frontline.view()): void {
    const wanted: PvpWantedMark[] = [];
    if (p.faction) {
      for (const q of this.players.values()) {
        if (q === p || !q.faction || q.faction === p.faction || q.dead || q.disconnectedUntil !== null) continue;
        if (q.pvpHeat < PVP_HEAT.wantedAt || this.inSafeZone(q.x, q.z)) continue;
        wanted.push({ id: q.id, name: q.name, faction: q.faction, heat: q.pvpHeat, x: round2(q.x), z: round2(q.z) });
      }
    }
    p.conn.send({
      t: 'pvpState',
      state: {
        heat: p.pvpHeat, wanted, frontline: frontline ?? null,
        nextFrontlineAt: this.frontline.nextStartsAt, nextSite: { ...this.frontline.nextSite },
        nextModifier: this.frontline.nextModifierAt,
        weekly: this.platforms.pvpWeekStatus(p.characterId, this.wallClock()),
        arena: this.arena.view(p, now),
        arenaRecord: this.platforms.arenaRecord(p.characterId),
      },
    });
  }

  private broadcastPvpStates(): void {
    const frontline = this.frontline.view();
    for (const p of this.players.values()) {
      if (p.disconnectedUntil === null) this.sendPvpState(p, this.clock, frontline);
    }
  }

  /** 只有安全区外敌对阵营且等级差在保护范围内的实际击杀才累积热度、触发悬赏和前线击杀贡献。 */
  private creditPvpKill(attacker: Player, victim: Player, victimHeat: number, now: number): void {
    if (this.inSpringTruce(victim.x, victim.z)) return;
    if (!attacker.faction || !victim.faction || attacker.faction === victim.faction) return;
    if (this.inSafeZone(attacker.x, attacker.z) || this.inSafeZone(victim.x, victim.z)) return;
    this.frontline.onKill(attacker, victim, now);
    if (victim.level < attacker.level - PVP_HEAT.levelGap) return;
    const before = attacker.pvpHeat;
    attacker.pvpHeat = Math.min(PVP_HEAT.max, before + PVP_HEAT.killGain);
    attacker.pvpHeatAt = now;
    if (attacker.pvpHeat !== before) this.pvpDirty = true;
    if (!isWantedHeat(before) && isWantedHeat(attacker.pvpHeat)) {
      this.announceSystem(`「${attacker.name}」在野外连续击败敌人，成为悬赏目标（热度 ${attacker.pvpHeat}）！`);
    }
    const wallNow = this.wallClock();
    const pairFresh = this.frontline.claimDailyPair(attacker.characterId, victim.characterId, wallNow);
    if (isWantedHeat(victimHeat)) {
      const gold = wantedBountyGold(victimHeat);
      if (gold > 0 && pairFresh) {
        this.platforms.systemMail(attacker.characterId, attacker.name,
          `你击败了悬赏目标「${victim.name}」（热度 ${victimHeat}），悬赏已发放。`,
          gold, [{ item: 'battle_sigil', count: PVP_HEAT.bountySigil }]);
        this.announceSystem(`悬赏目标「${victim.name}」被「${attacker.name}」击败，${gold} 金币悬赏已通过邮箱发放。`);
      }
    }
    if (pairFresh) {
      this.platforms.addPvpPoints(attacker.characterId, attacker.name,
        isWantedHeat(victimHeat) ? PVP_WEEKLY.wantedKillPoints : PVP_WEEKLY.killPoints, wallNow);
    }
  }

  /**
   * 回城卷开始原地引导：先停步、取消读条和交互，再广播持续 3 秒的离场法阵。
   * 引导期间角色保持原地，到期由 tickReturnCast 传送到归桥城初火台传送阵旁。
   */
  private startReturnCast(p: Player, now: number): void {
    this.stopPlayer(p);
    const until = now + RETURN_SCROLL_CAST_MS;
    p.returnCast = { until };
    this.messages.broadcastNear(p.id, { t: 'returnFx', id: p.id, phase: 'depart', x: p.x, z: p.z, until });
  }

  private tickReturnCast(p: Player, now: number): void {
    const cast = p.returnCast;
    if (!cast) return;
    if (p.disconnectedUntil !== null) { this.cancelReturnCast(p); return; }
    if (p.motion || p.moving || p.path || p.pendingTarget || p.pathJobSeq !== null) {
      this.cancelReturnCast(p, '移动打断了回城卷引导。');
      return;
    }
    if (now >= cast.until) this.finishReturnCast(p, now);
  }

  private cancelReturnCast(p: Player, text?: string): void {
    const cast = p.returnCast;
    if (!cast) return;
    p.returnCast = undefined;
    this.messages.broadcastNear(p.id, { t: 'returnFx', id: p.id, phase: 'cancel', x: p.x, z: p.z, ...(text ? { text } : {}) });
  }

  /** 引导完成：按“离开再进入”把玩家放到归桥城初火台传送阵旁，再在到达点广播绽放法阵。 */
  private finishReturnCast(p: Player, now: number): void {
    p.returnCast = undefined;
    this.stopPlayer(p);
    this.forgetThreat(p.id);
    this.interactions.cancel(p);
    this.relics.cancel(p);
    this.cancelReload(p);
    this.removeFromView(p, true);
    const portal = portalById(this.map, CAPITAL_PORTAL_ID);
    const pos = portal ? portal.at : (() => {
      const home = villagePosition(this.map.size, 'stonewatch');
      return { x: home.x + 0.5, z: home.z + 0.5 };
    })();
    p.x = pos.x;
    p.z = pos.z;
    p.enteredWorldAt = now;
    this.view.addToView(p);
    this.messages.broadcastNear(p.id, { t: 'returnFx', id: p.id, phase: 'arrive', x: p.x, z: p.z });
  }

  private rewardRegularMonster(monster: Monster, now: number): void {
    let killer: Player | undefined, killerDamage = 0;
    const credited = new Set<number>();
    // 途中恢复的血量可能被再次打掉。按全场实际伤害分摊同一份经验，保留超时者的分母份额。
    let totalDamage = 0;
    for (const contribution of monster.contributions.values()) totalDamage += contribution.damage;
    const xpBasis = Math.max(monster.maxHp, totalDamage);
    for (const [id, contribution] of monster.contributions) {
      if (now - contribution.lastAt > MONSTER_CONTRIBUTION_WINDOW_MS) continue;
      const p = this.players.get(id);
      if (!p) continue;
      this.platforms.onMonsterKill(p, now);
      if (contribution.damage > killerDamage) { killerDamage = contribution.damage; killer = p; }
      const base = monsterXpMilli(monster.level, !!monster.elite, p.level,
        contribution.damage / xpBasis, this.partyXpBonus(p));
      const expBonus = 1 + (p.stats.bonus?.experienceGain ?? 0);
      const milli = Math.round((monster.surge ? base * RIFT_SURGE.xpMultiplier
        : monster.hunter ? base * AFK_HUNTER.xpMultiplier : base) * expBonus);
      if (milli > 0 && p.xp < MAX_TOTAL_XP) {
        this.growth.xp(p, monster.elite ? 'elite' : 'monster',
          Math.min(milli, (MAX_TOTAL_XP - p.xp) * XP_SCALE - p.quests.xpRemainder));
        const sum = p.quests.xpRemainder + milli;
        p.quests.xpRemainder = sum % XP_SCALE;
        if (sum >= XP_SCALE) this.awardXp(p, Math.floor(sum / XP_SCALE), undefined, true);
        else this.checkpoint(p);
      }
      if (contribution.damage >= monster.maxHp * MONSTER_QUEST_CREDIT_RATIO) {
        this.creditMonsterQuest(p, monster.monsterKind as RegularMonsterKind, monster.level, { elite: monster.elite === true });
        credited.add(p.characterId);
      }
    }
    // 击杀者的队伍共享周悬赏击杀；委托击杀要求队友至少造成过 1 点伤害。
    if (killer) for (const mate of this.parties.members(killer.characterId)) {
      if (mate === killer || credited.has(mate.characterId) || mate.dead || mate.trialId !== undefined) continue;
      if (Math.hypot(mate.x - monster.x, mate.z - monster.z) > PARTY_SHARE_RADIUS) continue;
      if (!this.parties.shareReady(killer.characterId, mate.characterId, now)) continue;
      const damage = monster.contributions.get(mate.id)?.damage ?? 0;
      this.creditMonsterQuest(mate, monster.monsterKind as RegularMonsterKind, monster.level,
        damage >= 1 ? { contract: true, story: false, elite: monster.elite === true } : { contract: false, story: false, elite: monster.elite === true });
    }
  }

  /** 附近每名队友 +5%，最多 +15%；只给实际造成伤害的人。 */
  private partyXpBonus(p: Player): number {
    let count = 0;
    for (const mate of this.parties.members(p.characterId)) {
      if (mate === p || mate.dead || mate.trialId !== undefined) continue;
      if (Math.hypot(mate.x - p.x, mate.z - p.z) <= PARTY_SHARE_RADIUS) count++;
    }
    return Math.min(PARTY_XP_BONUS_MAX, count * PARTY_XP_BONUS);
  }

  private settleDragon(boss: Monster, now: number): void {
    const defeatedAt = this.wallClock();
    const battle = this.dragon.finish(now, this.lootRandom, characterId => {
      const p = this.characters.get(characterId);
      return p && onDragonChapter(p);
    }, defeatedAt, (id, departed) => {
      const actor = this.characters.get(id) ?? departed;
      return actor ? this.military.ledger.reserve(actor, 'dragon', defeatedAt) : [];
    });
    battle.ownerCharacterId = this.lootOwner(this.lootCandidates(battle.candidates, [battle.equipment]),
      this.ownerPartyMode(battle.contributors));
    battle.drop = this.dragonEquipmentStack(boss, battle);
    battle.mageDrop = this.dragonMageWeaponStack(boss, battle);
    for (const drop of [battle.drop, battle.mageDrop]) {
      const owner = drop && this.characters.get(drop.ownerId);
      if (owner && drop) this.growth.produced(owner, 'dragon', drop.item, drop.count);
    }
    this.messages.broadcastAll({ t: 'bossStatus', status: this.dragon.status });
    this.dragon.remember(battle.rewards);
    // 固定钟点刷新：击败后不再单独计时，等下一个刷新钟点。
    boss.respawnAt = Infinity;
    let settled = false;
    const confirm = (settledAt: number | null): void => {
      if (settled) return;
      settled = true;
      const nextSpawnAt = this.dragonNextSpawnAt > 0
        ? this.dragonNextSpawnAt : this.toWorldTime(nextDragonSpawnAt(this.wallClock()));
      this.dragon.confirm(battle.encounter, nextSpawnAt);
      if (battle.military) this.military.confirm(battle.military);
      this.messages.broadcastAll({ t: 'bossStatus', status: this.dragon.status });
      this.dropDragonEquipment(battle, settledAt);
      this.dropDragonMageWeapon(battle, settledAt);
    };
    if (this.persistence) {
      if (!this.persistence.settleDragon) throw new Error('存档缺少巨龙结算接口');
      this.persistence.settleDragon(battle, confirm);
    } else confirm(now);

    // 整场记录已在队首。随后的 PvP 死亡从更新后的背包扣除，发送与存档都遵循同一顺序。
    for (const reward of battle.rewards) {
      const p = this.characters.get(reward.characterId);
      if (p) this.grantDragonReward(p, reward, now);
    }
  }

  private topDamage(battle: DragonBattle): { characterId: number; damage: number } {
    return battle.candidates.reduce((best, entry) => entry.damage > best.damage ? entry : best);
  }

  /** 巨龙装备与场次共用一笔事务；同一份冻结数据用于落库和内存发布。 */
  private dragonEquipmentStack(boss: Monster, battle: DragonBattle): LootStack {
    const owner = battle.ownerCharacterId;
    return {
      // 全员拾取用候选中伤害最高者的编号落库，落地即对名单内的人公开。
      ownerId: owner ?? this.topDamage(battle).characterId,
      item: battle.equipment, count: 1, x: boss.x, z: boss.z,
      ...(battle.equipmentAffixes.length ? { affixes: [...battle.equipmentAffixes] } : {}),
      ...(this.bonusRandom ? { bonus: rollBonusList(battle.equipment, this.bonusRandom) } : {}),
      exclusiveMs: owner === null ? 0 : LOOT_RESERVE_MS,
      lifetimeMs: DROP_LIFETIME_MS,
      party: {
        eligibleIds: battle.candidates.map(entry => entry.characterId), publicMs: PARTY_LOOT_PRIORITY_MS,
        ...(owner === null ? {} : { reserved: { characterId: owner, reservedMs: LOOT_RESERVE_MS } }),
      },
    };
  }

  private dropDragonEquipment(battle: DragonBattle, settledAt: number | null): void {
    if (settledAt === null || !battle.drop || settledAt + DROP_LIFETIME_MS <= this.clock) return;
    const stack = battle.drop;
    this.restoreLoot({ ...stack, key: dragonDropKey(battle), settledAt,
      publicAt: settledAt + (stack.exclusiveMs ?? 0), expiresAt: settledAt + DROP_LIFETIME_MS });
  }

  /** 2% 单独判定；没有在线法师参与时不消耗随机数。结果必须在场次提交前冻结。 */
  private dragonMageWeaponStack(boss: Monster, battle: DragonBattle): LootStack | null {
    let mage: Player | undefined;
    let top = -1;
    for (const candidate of battle.contributors) {
      const p = this.characters.get(candidate.characterId);
      if (!p || p.dead || p.disconnectedUntil !== null || p.classId !== 'mage' || candidate.damage <= 0) continue;
      if (candidate.damage > top) { mage = p; top = candidate.damage; }
    }
    if (!mage) return null;
    const weapon = rollMageWeaponDrop(30, this.mageRandom, false, true);
    if (!weapon) return null;
    return { ownerId: mage.characterId, item: weapon, count: 1, x: boss.x, z: boss.z,
      ...(this.bonusRandom ? { bonus: rollBonusList(weapon, this.bonusRandom) } : {}),
      exclusiveMs: 10_000, lifetimeMs: DROP_LIFETIME_MS,
      party: { eligibleIds: [mage.characterId], publicMs: 10_000,
        reserved: { characterId: mage.characterId, reservedMs: 10_000 } } };
  }

  private dropDragonMageWeapon(battle: DragonBattle, settledAt: number | null): void {
    if (settledAt === null || !battle.mageDrop || settledAt + DROP_LIFETIME_MS <= this.clock) return;
    const stack = battle.mageDrop;
    this.restoreLoot({ ...stack, key: dragonMageDropKey(battle), settledAt,
      publicAt: settledAt + 10_000, expiresAt: settledAt + DROP_LIFETIME_MS });
  }

  private grantPendingDragonRewards(p: Player, now: number): void {
    for (const reward of this.dragon.pending(p.characterId)) this.grantDragonReward(p, reward, now);
  }

  private grantDragonReward(p: Player, reward: DragonReward, now: number): void {
    // 断线滞留期间保留领奖凭据，原角色重连时可能仍在等上一次领取的回执。
    if (p.disconnectedUntil !== null || p.dragonClaims.has(reward)) return;
    p.dragonClaims.add(reward);
    const overflow: LootStack[] = [];
    const give = (item: ItemId, count: number, affixes?: readonly Affix[]): void => {
      if (count <= 0) return;
      this.growth.produced(p, 'dragon', item, count);
      const remaining = count - putInBag(p.bag, item, count, affixes);
      if (remaining > 0) overflow.push({ ownerId: p.characterId, item, count: remaining, x: p.x, z: p.z,
        ...(affixes?.length ? { affixes: [...affixes] } : {}),
        exclusiveMs: ANCIENT_DRAGON.reward.privateDropMs, lifetimeMs: ANCIENT_DRAGON.reward.privateDropMs });
    };
    this.addXp(p, reward.xp, 'dragon');
    give('gold', reward.gold);
    give('battle_sigil', reward.sigils);
    give('dragon_ember', reward.embers);
    if (reward.xp > 0 && this.bonusRandom) give('dragon_soul_crystal', 1);
    for (const { item, count } of reward.items) give(item, count);
    if (reward.story && onDragonChapter(p)) p.quests.storyCount++;
    if (reward.equipment) give(reward.equipment, 1, reward.equipmentAffixes);
    // 军功已随击败场次结算。补领只处理个人奖励，旧版装备凭据不推进悬赏。
    const hasPersonalReward = reward.xp > 0 || reward.gold > 0 || reward.sigils > 0 ||
      reward.embers > 0 || reward.items.length > 0;
    this.transferLoot(p, { kind: 'dragon', worldKey: reward.worldKey, encounter: reward.encounter, stacks: overflow },
      now, (id, settledAt) => {
        overflow.forEach((stack, index) => this.restoreLoot({
          ...stack, key: lootKey(id, stack.item, index), settledAt, publicAt: settledAt + ANCIENT_DRAGON.reward.privateDropMs,
          expiresAt: settledAt + ANCIENT_DRAGON.reward.privateDropMs,
        }));
        this.dragon.claimed(reward);
        p.dragonClaims.delete(reward);
        if (hasPersonalReward && this.creditWeekly(p, 'dragon')) p.questUpdatePending = true;
        if (!p.dragonClaims.size) {
          this.publishLevel(p);
          this.sendProgression(p);
          this.sendQuests(p);
        }
      });
  }

  private creditMonsterQuest(p: Player, kind: RegularMonsterKind | 'ancientDragon', level = 0,
    options: { contract?: boolean; story?: boolean; elite?: boolean } = {}): void {
    let changed = false;
    if (options.story !== false) {
      const story = STORY_CHAPTERS[p.quests.storyChapter];
      if (story?.target === kind && p.quests.storyCount < story.count) {
        p.quests.storyCount++;
        changed = true;
      }
    }
    if (options.contract !== false) {
      const offers = questSnapshot(p.quests, p.characterId, p.level).offers;
      for (const progress of p.quests.active) {
        const offer = offers[progress.slot];
        if (offer?.kind === 'hunt' && offer.target === kind && level >= (offer.minLevel ?? 0) && progress.count < offer.required) {
          progress.count++;
          changed = true;
        }
      }
    }
    // 巨龙不计入普通讨伐；猎首进度在贡献奖励确认后才记。
    const weeklyChanged = kind === 'ancientDragon' ? false
      : this.creditWeekly(p, options.elite ? 'elite' : 'hunt', { target: kind });
    if (changed || weeklyChanged || p.questUpdatePending) {
      this.sendQuests(p);
      this.checkpoint(p);
    }
  }

  private addXp(p: Player, amount: number, source?: 'weekly' | 'dragon' | 'story' | 'contract', bonusApplied = false): boolean {
    if (amount <= 0 || p.xp >= MAX_TOTAL_XP) return false;
    const allianceBonus = this.platforms.allianceXpBonus(p.characterId);
    const equipBonus = bonusApplied ? 0 : p.stats.bonus?.experienceGain ?? 0;
    if (allianceBonus > 0 || equipBonus > 0) amount = Math.round(amount * (1 + allianceBonus) * (1 + equipBonus));
    if (source) this.growth.xp(p, source, Math.min(amount * XP_SCALE, (MAX_TOTAL_XP - p.xp) * XP_SCALE - p.quests.xpRemainder));
    const oldLevel = p.level;
    p.xp = Math.min(MAX_TOTAL_XP, p.xp + amount);
    if (p.xp === MAX_TOTAL_XP) p.quests.xpRemainder = 0;
    p.level = levelForXp(p.xp);
    if (p.level !== oldLevel) {
      const oldMax = p.maxHp;
      const life = 1 + bonusSummary(p.publishedBonus, p.publishedEquipment, p.classId, p.publishedAwaken).lifePct;
      p.maxHp = Math.round(playerMaxHp(p.level, p.classId, p.activePoints) * life) + (p.springBuffActive ? SPRING_BUFF.maxHp : 0);
      p.learnedSkills = new Set(learnedSkills(p.classId, p.level));
      p.stats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.level, talentEffects(p.classId, p.talents).armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken);
      p.pvpStats = combatStats(p.publishedEquipment, p.publishedAffixes, p.publishedEnhance, p.classId, p.level, talentEffects(p.classId, p.talents).armorPct, p.publishedBonus, p.publishedGems, p.publishedAwaken, true);
      if (!p.dead) p.hp = Math.min(p.maxHp, p.hp + p.maxHp - oldMax);
      const activeSlots = new Set(p.quests.active.map((entry) => entry.slot));
      const refreshed: number[] = [];
      for (let slot = 0; slot < p.quests.contractLevels.length; slot++) {
        if (activeSlots.has(slot)) continue;
        refreshed.push(slot);
        p.quests.contractLevels[slot] = p.level;
        p.quests.contractRevisions[slot] = Math.min(
          MAX_CONTRACT_REVISION,
          p.quests.contractRevisions[slot] + 1,
        );
      }
      refreshContractBoard(p.quests, p.characterId, refreshed);
      refreshWeeklyBoard(p.quests.weekly, p.characterId, p.level);
    }
    return true;
  }

  private publishLevel(p: Player): void {
    if (p.level === p.publishedLevel || p.dragonClaims.size) return;
    p.publishedLevel = p.level;
    this.messages.broadcastNear(p.id, { t: 'level', id: p.id, level: p.level, maxHp: p.maxHp });
    this.sendAttributes(p);
    this.sendTalents(p);
    this.sendSkillLevels(p);
    this.sendResources(p);
  }

  private awardXp(p: Player, amount: number, source?: 'story' | 'contract', bonusApplied = false): void {
    if (!this.addXp(p, amount, source, bonusApplied)) return;
    if (p.level !== p.publishedLevel) {
      this.publishLevel(p);
      this.sendQuests(p);
    }
    this.sendProgression(p);
    this.checkpoint(p);
  }

  // ---- 掉落和拾取 ----

  /** 同职业队友中有人缺这件就保留。普通怪只考虑附近队友，试炼和精锐沿用冻结名单。 */
  private keepEquipment(item: ItemId, killer: Player, monster: Monster, eligibleIds?: number[]): boolean {
    const chance = duplicateSeriesChance(item);
    if (chance === 1) return true;
    const owns = (p: Player) => p.equipment[ITEMS[item].slot!] === item ||
      p.bag.slots.some(s => s?.item === item) || p.assets.bank.slots.some(s => s?.item === item);
    if (!owns(killer)) return true;
    for (const mate of this.parties.members(killer.characterId)) {
      if (mate === killer || mate.classId !== killer.classId || mate.dead || mate.disconnectedUntil !== null) continue;
      if (eligibleIds ? !eligibleIds.includes(mate.characterId) :
        mate.trialId !== undefined || Math.hypot(mate.x - monster.x, mate.z - monster.z) > PARTY_SHARE_RADIUS) continue;
      if (!owns(mate)) return true;
    }
    return this.duplicateRandom() < chance;
  }

  /** 怪物死后掉东西：金币必掉，药水和剑看运气。普通怪的掉落谁都能捡，先到先得。 */
  private dropLoot(m: Monster, now: number): void {
    let killerId = 0, killerDamage = 0;
    for (const [id, contribution] of m.contributions) {
      if (contribution.damage > killerDamage) { killerDamage = contribution.damage; killerId = id; }
    }
    let killer = this.players.get(killerId);
    let lootClass = killer?.classId;
    let eligibleIds: number[] | undefined;
    let contributors: { characterId: number; damage: number; score: number }[] = [];
    if (m.trialId !== undefined && killer) {
      eligibleIds = [killer.characterId];
      contributors = [{ characterId: killer.characterId, damage: killerDamage, score: killerDamage }];
    } else if (m.trialId === undefined && m.rewards && m.elite) {
      // 永久角色编号合并断线前后的贡献；最高伤害者的队友仍享有原有资格。
      const { active, total } = m.rewards.freeze(m.maxHp, now);
      let lead: Contribution | undefined;
      for (const c of active.values()) {
        contributors.push(c);
        if (!lead || c.damage > lead.damage) lead = c;
      }
      if (lead) {
        killer = this.characters.get(lead.characterId);
        lootClass = lead.classId ?? killer?.classId;
        eligibleIds = [...new Set([lead.characterId, ...this.parties.memberCharacterIds(lead.characterId),
          ...contributors.filter(c => c.score >= total * CONTRIBUTION_ELIGIBLE_RATIO).map(c => c.characterId)])];
      }
    }
    // 先按原有顺序把整批掉落定下来，再抽归属人：归属人必须和整批掉落一起确定。
    const batch: { item: ItemId; count: number; x: number; z: number }[] = [];
    const add = (item: ItemId, count: number, angle: number): void => {
      batch.push({ item, count, ...this.scatterPoint(m, angle) });
    };
    const gold = GOLD_DROP_MIN + Math.floor(this.lootRandom() * (GOLD_DROP_MAX - GOLD_DROP_MIN + 1));
    // 稀有精英、涌动怪与挂机猎手给更多金币；直接放大已抽好的数量，不额外消耗随机数。
    const goldCount = m.rare ? gold * MONSTER_RARE_GOLD_MULTIPLIER
      : m.surge ? gold * RIFT_SURGE.goldMultiplier
      : m.hunter ? gold * AFK_HUNTER.goldMultiplier : gold;
    // 几样东西落在尸体周围不同的方向上，不会叠在一起。
    const angle = this.lootRandom() * Math.PI * 2;
    add('gold', goldCount, angle);
    if (this.lootRandom() < POTION_DROP_CHANCE) add('potion', 1, angle + Math.PI);
    // 青铜剑只从低等级怪物身上掉；随机数照读，高等级怪物只是永远不会命中。
    if (this.lootRandom() < SWORD_DROP_CHANCE && m.level <= SWORD_DROP_MAX_LEVEL) {
      add('sword', 1, angle + Math.PI / 2);
    }
    const nearFire = Object.values(this.questSites).some((site) => Math.hypot(site.x - m.x, site.z - m.z) <= FIRE_LOOT_RADIUS);
    const roll = this.lootRandom();
    const treasureChance = (nearFire ? FIRE_TREASURE_LOOT_ITEM_CHANCE : TREASURE_LOOT_ITEM_CHANCE) * TREASURE_LOOT.length;
    const pool = roll < treasureChance ? TREASURE_LOOT
      : roll < treasureChance + FIELD_LOOT_ITEM_CHANCE * FIELD_LOOT.length ? FIELD_LOOT : null;
    if (pool) add(pool[Math.floor(this.lootRandom() * pool.length)]!, 1, angle - Math.PI / 2);
    // 新掉落放在最后，保持原有随机数读取顺序，旧测试和既有掉落概率不变。
    if (this.lootRandom() < BATTLE_SIGIL_DROP_CHANCE) add('battle_sigil', 1, angle + Math.PI / 4);
    const material: ItemId | null = m.monsterKind === 'skullGhost' ? 'guard_bone'
      : m.monsterKind === 'demon' || m.level > 20 ? 'rift_crystal' : null;
    if (material && this.lootRandom() < (m.level > 20 ? HIGH_LEVEL_MATERIAL_DROP_CHANCE : MATERIAL_DROP_CHANCE)) {
      add(material, 1, angle - Math.PI / 3);
    }
    // 稀有精英额外必掉两枚裂隙结晶，仍放在原有随机数读取之后。
    if (m.rare) add('rift_crystal', 2, angle + Math.PI / 7);
    // 装备按怪物等级分档掉落，低等级怪物不会掉出高阶装备。
    let equipment = equipmentDrop(m.level, this.lootRandom, this.setRandom, lootClass);
    if (!equipment && killer && this.bonusRandom) {
      const rareGain = bonusSummary(killer.publishedBonus, killer.publishedEquipment, killer.classId, killer.publishedAwaken).rareDropGain;
      if (rareGain > 0 && this.bonusRandom() < rareGain) {
        equipment = equipmentDrop(m.level, this.bonusRandom, this.setRandom, lootClass);
      }
    }
    if (equipment) add(equipment, 1, angle + Math.PI / 6);
    if (this.lootRandom() < MAGE.manaDropChance) add(m.level >= 15 ? 'greater_mana_potion' : 'mana_potion', 1, angle + Math.PI / 5);
    // 新奖池只放在原有掉落之后，不改变已有随机数读取顺序。
    if (m.elite && m.level === 25 && this.lootRandom() < 0.015) {
      add(SCAVENGER_ITEMS[Math.floor(this.lootRandom() * SCAVENGER_ITEMS.length)]!, 1, angle + Math.PI / 3);
    }

    // 连散落位置也按原序抽完，剔除的重复件不能改变其他掉落或参与归属抽签。
    if (equipment && killer && !this.keepEquipment(equipment, killer, m, eligibleIds)) {
      this.growth.duplicateSkipped(killer);
      batch.splice(batch.findIndex(entry => entry.item === equipment), 1);
    }
    // 独立判定战士锁甲，精锐仍按本批装备的可穿戴职业分配归属。
    const guard = rollWolfGuard(m.level, !!m.elite, lootClass, this.wolfRandom);
    if (guard) batch.push({ item: guard, count: 1,
      ...this.scatterPoint(m, angle - Math.PI * .65, this.wolfRandom) });
    let reservedFor: { characterId: number; until: number } | undefined;
    if (eligibleIds) {
      const byId = new Map(contributors.map(c => [c.characterId, c]));
      const gear = batch.map(entry => entry.item).filter(item => ITEMS[item].slot);
      const candidates = eligibleIds.map(characterId => byId.get(characterId) ?? { characterId, damage: 0, score: 0 });
      const owner = this.lootOwner(this.lootCandidates(candidates, gear), this.ownerPartyMode(contributors));
      if (owner !== null) reservedFor = { characterId: owner, until: now + LOOT_RESERVE_MS };
    }
    // 归属沿用整批抽签。钢锭在原有奖池和归属结算完毕后才判定。
    const steel = militarySteelDrop(m.level, this.steelRandom);
    if (steel) batch.push({ item: 'military_steel', count: steel,
      ...this.scatterPoint(m, angle - Math.PI * .75, this.steelRandom) });
    for (const { item, count, x, z } of batch) {
      if (killer) this.growth.produced(killer, m.elite ? 'elite' : 'monster', item, count);
      const bonus = this.bonusRandom && ITEMS[item].slot ? rollBonusList(item, this.bonusRandom) : undefined;
      this.spawnDrop(item, count, x, z, now, undefined, false, eligibleIds, reservedFor, 0, bonus);
    }
    // 新材料使用独立随机源并放在原有掉落之后，不影响固定掉落序列。
    if (this.bonusRandom) {
      const sand = this.bonusRandom() < (m.elite ? .08 : .01) ? 1 : 0;
      if (sand) {
        const point = this.scatterPoint(m, angle + Math.PI * .2, this.bonusRandom);
        this.spawnDrop('quench_sand', sand, point.x, point.z, now, undefined, false, eligibleIds, reservedFor);
      }
      if (m.elite && m.level >= 25 && this.bonusRandom() < .02) {
        const point = this.scatterPoint(m, angle - Math.PI * .2, this.bonusRandom);
        this.spawnDrop('unbind_voucher', 1, point.x, point.z, now, undefined, false, eligibleIds, reservedFor);
      }
    }
    if (m.trialId === undefined && m.monsterKind !== 'ancientDragon') {
      const rune = rollWildRune(!!m.elite, this.runeRandom);
      if (rune) {
        const point = this.scatterPoint(m, angle + Math.PI * .75, this.runeRandom);
        this.spawnDrop(rune, 1, point.x, point.z, now, undefined, false, eligibleIds, reservedFor);
      }
    }
    // 法师武器只判定一次；没有在线法师贡献时完全不读随机数，普通掉落序列不受影响。
    let mage: Player | undefined;
    let mageDamage = -1;
    for (const [id, contribution] of m.contributions) {
      const p = this.players.get(id);
      if (!p || p.dead || p.disconnectedUntil !== null || p.classId !== 'mage' ||
        contribution.damage <= 0 || now - contribution.lastAt > MONSTER_CONTRIBUTION_WINDOW_MS) continue;
      if (contribution.damage > mageDamage) { mage = p; mageDamage = contribution.damage; }
    }
    if (mage) {
      const weapon = rollMageWeaponDrop(m.level, this.mageRandom, m.elite,
        m.monsterKind === 'ancientDragon');
      if (weapon) {
        this.growth.produced(mage, m.elite ? 'elite' : 'monster', weapon);
        const point = this.scatterPoint(m, angle - Math.PI / 4);
        const bonus = this.bonusRandom ? rollBonusList(weapon, this.bonusRandom) : undefined;
        this.spawnDrop(weapon, 1, point.x, point.z, now, undefined, false, undefined,
          { characterId: mage.characterId, until: now + 10_000 }, 0, bonus);
      }
    }
  }

  /** 按有效参战成员的贡献总分选队伍，仅决定分配模式。 */
  private ownerPartyMode(contributors: readonly { characterId: number; score: number }[]): LootMode | null {
    const sums = new Map<number, { partyId: number; score: number; member: number }>();
    for (const { characterId, score } of contributors) {
      const partyId = this.parties.partyOf(characterId)?.id;
      if (partyId === undefined || score <= 0) continue;
      const party = sums.get(partyId) ?? { partyId, score: 0, member: characterId };
      party.score += score;
      sums.set(partyId, party);
    }
    const id = lootOwnerParty([...sums.values()]);
    return id === null ? null : this.parties.lootModeOf(sums.get(id)!.member);
  }

  private lootOwner(candidates: readonly ScoredLootCandidate[], mode: LootMode | null): number | null {
    if (!candidates.length || mode === 'free') return null;
    return mode === 'random' ? pickRandomOwner(candidates, this.lootRandom())
      : pickBlendOwner(candidates, this.lootRandom);
  }

  private lootCandidates(contributors: readonly { characterId: number; damage: number; score: number }[],
    equipment: readonly ItemId[]): ScoredLootCandidate[] {
    return contributors.map(({ characterId, damage, score }) => {
      const p = this.characters.get(characterId);
      return { characterId, damage, score,
        canEquip: !equipment.length || (!!p && equipment.every(item => canEquipClass(p.classId, item))) };
    });
  }

  /** 物品落在尸体旁边 angle 方向上的位置。那里是墙或者被墙隔开时，就落在尸体的位置。 */
  private scatterPoint(m: Monster, angle: number, random = this.lootRandom): { x: number; z: number } {
    const r = DROP_SCATTER_MIN + random() * (DROP_SCATTER_RADIUS - DROP_SCATTER_MIN);
    // 以实际下发的精度检查落点和整条路径，避免通过校验后再跨进墙内。
    const x = round2(m.x + Math.cos(angle) * r);
    const z = round2(m.z + Math.sin(angle) * r);
    return isWalkable(this.map, x, z) && this.pathfinder.lineOfSight(m.x, m.z, x, z) ? { x, z } : { x: m.x, z: m.z };
  }

  private dropPlayerLoot(victim: Player, ownerId: number, now: number): void {
    const stacks: LootStack[] = [];
    const loss = planPvpLoss(victim.bag, this.lootRandom);
    for (const { item, count } of loss.drops) {
      const angle = stacks.length * Math.PI * (3 - Math.sqrt(5));
      let x = round2(victim.x + Math.cos(angle) * DROP_SCATTER_MIN);
      let z = round2(victim.z + Math.sin(angle) * DROP_SCATTER_MIN);
      if (!isWalkable(this.map, x, z) || this.inSafeZone(x, z) ||
        !this.pathfinder.lineOfSight(victim.x, victim.z, x, z)) {
        x = victim.x;
        z = victim.z;
      }
      stacks.push({ item, count, ownerId, x, z });
    }
    victim.bag = loss.bag;
    const military = this.military.defeat(victim, now);
    this.transferLoot(victim, { kind: 'death', stacks, ...(military.length && { military }) }, now, (id, settledAt) => {
      stacks.forEach((stack, index) => this.restoreLoot({
        ...stack, key: lootKey(id, stack.item, index), settledAt,
        publicAt: settledAt + PVP_LOOT_EXCLUSIVE_MS,
        expiresAt: settledAt + DROP_LIFETIME_MS,
      }));
    });
  }

  private transferLoot(
    p: Player,
    change: LootTransfer,
    now: number,
    onCommit: (id: string, settledAt: number, conflict?: TalentState, skillConflict?: boolean) => void,
  ): void {
    // 补给进度只由服务器背包推导。先刷新再截取事务快照，确保物品与任务进度同一次落库；
    // 多笔事务并行确认时把通知合并到最后一笔，客户端不会先看到过时的完成状态。
    if (this.refreshSupplyProgress(p)) p.questUpdatePending = true;
    if (!p.lootWrites) p.lootPendingSince = now;
    p.lootWrites++;
    const confirm = (id: string, settledAt: number, conflict?: TalentState, skillConflict?: boolean): void => {
      onCommit(id, settledAt, conflict, skillConflict);
      if (change.military) this.military.confirm(change.military);
      p.lootWrites--;
      if (p.lootWrites > 0) return;
      p.lootPendingSince = undefined;
      const gearChanged = EQUIP_SLOTS.some(slot => p.equipment[slot] !== p.publishedEquipment[slot]);
      const bonusChanged = EQUIP_SLOTS.some(slot => !sameBonusList(p.equipmentBonus[slot], p.publishedBonus[slot]));
      const gemChanged = !sameGemMap(p.equipmentGems, p.publishedGems);
      const awakenChanged = EQUIP_SLOTS.some(slot => (p.equipmentAwaken[slot] ?? 0) !== (p.publishedAwaken[slot] ?? 0));
      const hadTwoHandedMelee = carriesTwoHandedMelee(p);
      if (gearChanged) p.publishedEquipment = { ...p.equipment };
      if (gearChanged || bonusChanged) p.publishedBonus = { ...p.equipmentBonus };
      if (gearChanged || bonusChanged || gemChanged || awakenChanged) {
        if (gemChanged) p.publishedGems = cloneGemMap(p.equipmentGems);
        if (awakenChanged) p.publishedAwaken = { ...p.equipmentAwaken };
        this.syncSocketMirror(p);
        this.refreshAttributes(p);
        this.sendAttributes(p);
      }
      this.sendInventory(p);
      if (p.awaitingWarehouse) {
        p.awaitingWarehouse = undefined;
        this.villageAction(p.id, { t: 'openWarehouse' });
      }
      if (p.questUpdatePending) this.sendQuests(p);
      if (p.questCheckpointPending) {
        p.questCheckpointPending = false;
        this.checkpoint(p);
      }
      if (gearChanged || gemChanged || awakenChanged || EQUIP_SLOTS.some(slot => !sameAffixes(p.equipmentAffixes[slot], p.publishedAffixes[slot])
        || !sameBonusList(p.equipmentBonus[slot], p.publishedBonus[slot])
        || (p.equipmentEnhance[slot] ?? 0) !== (p.publishedEnhance[slot] ?? 0))) {
        p.publishedAffixes = { ...p.equipmentAffixes };
        p.publishedBonus = { ...p.equipmentBonus };
        p.publishedEnhance = { ...p.equipmentEnhance };
        p.stats = combatStats(p.equipment, p.equipmentAffixes, p.equipmentEnhance, p.classId, p.level, talentEffects(p.classId, p.talents).armorPct, p.equipmentBonus, p.equipmentGems, p.equipmentAwaken);
        p.pvpStats = combatStats(p.equipment, p.equipmentAffixes, p.equipmentEnhance, p.classId, p.level, talentEffects(p.classId, p.talents).armorPct, p.equipmentBonus, p.equipmentGems, p.equipmentAwaken, true);
        this.syncSetRuntime(p, this.clock);
        this.messages.broadcastNear(p.id, { t: 'equipment', id: p.id, equipment: { ...p.equipment },
          ...(Object.keys(p.equipmentEnhance).length ? { equipmentEnhance: { ...p.equipmentEnhance } } : {}) });
        if (p.combatStanceUntil !== undefined && hadTwoHandedMelee !== carriesTwoHandedMelee(p))
          this.messages.broadcastNear(p.id, { t: 'combatStance', id: p.id, active: !hadTwoHandedMelee });
      }
    };
    if (this.persistence) this.persistence.transfer(p.characterId, this.getSaveState(p.id)!, change, confirm);
    else confirm(String(this.nextId), now);
  }

  /** 掉落不移动。只在出现或消失时登记可能够得着它的格子，含边界外侧的套装玩家。 */
  private trackPickupCells(drop: Drop, delta: 1 | -1): void {
    const range = PICKUP_RADIUS + SCAVENGER_PICKUP_BONUS;
    const first = this.aoi.cellAt(drop.x - range, drop.z - range);
    const last = this.aoi.cellAt(drop.x + range, drop.z + range);
    const cols = this.aoi.cols;
    const width = last % cols - first % cols;
    for (let row = first; row <= last; row += cols) {
      for (let c = row; c <= row + width; c++) {
        const count = (this.pickupCells.get(c) ?? 0) + delta;
        if (count > 0) this.pickupCells.set(c, count);
        else this.pickupCells.delete(c);
      }
    }
  }

  /**
   * 先算出这个 tick 里每堆掉落最近的合法拾取者。
   * 自由拾取时几只手同时够得着很常见，按玩家遍历顺序决定会让先进场的人一直占便宜。
   */
  private planPickUps(now: number): void {
    this.nearestPickers.clear();
    this.nearestPickerDist.clear();
    this.plannedPickers.clear();
    this.pickPlanAt = now;
    // 只缩小候选范围。使用完整玩家索引，仍按个人半径、归属、视线和距离判定。
    for (const cell of this.pickupCells.keys()) {
      const players = this.view.playersIn(cell);
      if (players?.size) this.planCellPickUps(players, now);
    }
    for (const picker of this.nearestPickers.values()) this.plannedPickers.add(picker);
  }

  private planCellPickUps(players: ReadonlySet<Player>, now: number): void {
    for (const p of players) {
      if (p.dead || p.disconnectedUntil !== null || p.motion || p.lootWrites !== 0) continue;
      const radius = pickupRadiusFor(p.publishedEquipment)
        + bonusSummary(p.publishedBonus, p.publishedEquipment, p.classId, p.publishedAwaken).pickupRadius;
      for (const drop of this.dropGrid.near(p.x, p.z, radius, p.characterId, this.nearbyDrops)) {
        if (!this.canPickUp(p, drop, radius, now)) continue;
        const dist = Math.hypot(drop.x - p.x, drop.z - p.z);
        const best = this.nearestPickerDist.get(drop.id);
        const holder = this.nearestPickers.get(drop.id);
        if (best === undefined || dist < best || (dist === best && holder !== undefined && p.characterId < holder.characterId)) {
          this.nearestPickerDist.set(drop.id, dist);
          this.nearestPickers.set(drop.id, p);
        }
      }
    }
  }

  /** 这堆掉落现在能不能被 p 捡起来，不含“是不是离得最近的人”。 */
  private canPickUp(p: Player, drop: Drop, radius: number, now: number): boolean {
    if (now < drop.pickableAt || now >= drop.expireAt || drop.persistent?.reserved) return false;
    if (drop.reservedFor && now < drop.reservedFor.until && p.characterId !== drop.reservedFor.characterId) return false;
    if (drop.partyEligibleIds && !drop.partyEligibleIds.includes(p.characterId) && now < (drop.partyPublicAt ?? 0)) return false;
    const dx = drop.x - p.x, dz = drop.z - p.z;
    if (dx * dx + dz * dz > radius * radius) return false;
    const rune = ITEMS[drop.item].runeDrop;
    if (rune ? !addRune(p.runes, rune) : bagRoom(p.bag, drop.item, drop.enhance ?? 0) <= 0) return false;
    return this.pathfinder.lineOfSight(p.x, p.z, drop.x, drop.z);
  }

  /**
   * 活着的玩家自动捡起脚边的物品。
   * 这种物品带满了就留在地上；隔着墙也捡不到。
   */
  private pickUpNearby(p: Player, now: number): void {
    // 3 件套把拾取半径从 1.2 米扩到 3.2 米；仍然逐堆检查视线，不能隔墙吸。
    const radius = pickupRadiusFor(p.publishedEquipment)
      + bonusSummary(p.publishedBonus, p.publishedEquipment, p.classId, p.publishedAwaken).pickupRadius;
    const near = this.dropGrid.near(p.x, p.z, radius, p.characterId, this.nearbyDrops);
    // 只有 tick 里先算过最近拾取者才让位；测试直接调用时保持旧行为。
    const planned = this.pickPlanAt === now;
    let changed = false;
    let weeklyChanged = false;
    for (const drop of near) {
      if (!this.canPickUp(p, drop, radius, now)) continue;
      if (planned && this.nearestPickers.get(drop.id) !== p) continue;
      const rune = ITEMS[drop.item].runeDrop;
      if (rune) {
        const pouch = addRune(p.runes, rune);
        if (!pouch) continue;
        p.runes = pouch;
        this.consumeDrop(drop, 1);
        this.stats.pickedUp++;
        changed = true;
        if (this.creditWeekly(p, 'collect') || p.questUpdatePending) weeklyChanged = true;
        this.scavengerPickup(p, now);
        continue;
      }
      const room = bagRoom(p.bag, drop.item, drop.enhance ?? 0);
      if (drop.persistent) {
        this.pickUpPersistent(p, drop, Math.min(room, drop.count), now);
        // 这次交易的快照也包含刚捡到的普通物品，一起在确认后发送。
        if (drop.item !== 'gold' && (this.creditWeekly(p, 'collect') || p.questUpdatePending)) this.sendQuests(p);
        return;
      }
      const gain = drop.item === 'gold'
        ? Math.round(drop.count * (1 + (p.stats.bonus?.goldMaterialGain ?? 0)))
        : drop.count;
      this.consumeDrop(drop, putInBag(p.bag, drop.item, gain, drop.affixes, drop.enhance ?? 0, stackGemList(drop), drop.bonus, drop.blessing ?? 0, drop.openedSockets ?? 0, drop.awaken ?? 0));
      this.stats.pickedUp++;
      changed = true;
      if (drop.item !== 'gold' && (this.creditWeekly(p, 'collect') || p.questUpdatePending)) weeklyChanged = true;
      // 奖励落在脚边的那一份不再计数，避免“捡奖励又触发下一次奖励”。
      if (!drop.noCredit) this.scavengerPickup(p, now);
    }
    if (weeklyChanged) this.sendQuests(p);
    if (changed) this.commitInventory(p);
  }

  /** 5 件套每 6 次普通拾取发一次奖励；背包放不下时落在脚边，不丢奖励。 */
  private scavengerPickup(p: Player, now: number): void {
    const credit = creditScavengerPickup(p.publishedEquipment, p.scavengerPicks ?? 0);
    p.scavengerPicks = credit.count;
    if (!credit.reward) return;
    if (putInBag(p.bag, 'battle_sigil', SCAVENGER_REWARD_SIGILS) < SCAVENGER_REWARD_SIGILS)
      this.spawnDrop('battle_sigil', SCAVENGER_REWARD_SIGILS, p.x, p.z, now, undefined, true);
    this.growth.gold(p, 'scavenger', SCAVENGER_REWARD_GOLD);
    this.growth.produced(p, 'scavenger', 'battle_sigil', SCAVENGER_REWARD_SIGILS);
    if (putInBag(p.bag, 'gold', SCAVENGER_REWARD_GOLD) < SCAVENGER_REWARD_GOLD)
      this.spawnDrop('gold', SCAVENGER_REWARD_GOLD, p.x, p.z, now, undefined, true);
  }

  private pickUpPersistent(p: Player, drop: Drop, count: number, now: number): void {
    const persistent = drop.persistent!;
    persistent.reserved = true;
    putInBag(p.bag, drop.item, count, drop.affixes, drop.enhance ?? 0, stackGemList(drop), drop.bonus, drop.blessing ?? 0, drop.openedSockets ?? 0, drop.awaken ?? 0);
    this.transferLoot(p, { kind: 'pickup', key: persistent.key, before: drop.count, count }, now, () => {
      persistent.reserved = false;
      this.stats.pickedUp++;
      if (!this.persistentDrops.has(drop)) return;
      this.consumeDrop(drop, count);
    });
  }

  private consumeDrop(drop: Drop, count: number): void {
    drop.count -= count;
    if (drop.count === 0) this.removeDrop(drop);
    else {
      this.removeFromView(drop, false);
      this.view.addToView(drop);
    }
  }

  private expireDrops(now: number): void {
    for (const drop of this.drops.values()) {
      if (drop.expireAt > now) break;
      this.removeDrop(drop);
    }
    for (const drop of this.persistentDrops) {
      if (drop.expireAt <= now) this.removeDrop(drop);
    }
  }

  /** 物品从地上消失（被捡走或过期），看得到它的玩家收到 leave。 */
  private removeDrop(drop: Drop): void {
    this.removeFromView(drop, false);
    this.drops.delete(drop.id);
    this.persistentDrops.delete(drop);
    this.dropGrid.remove(drop);
    this.trackPickupCells(drop, -1);
    this.entities.delete(drop.id);
  }

  private sendInventory(p: Player): void {
    if (p.lootWrites > 0) return;
    const equip = this.equipRequests.get(p.conn);
    p.conn.send({ t: 'inv', gold: p.bag.gold, slots: cloneSlots(p.bag.slots), equipment: { ...p.equipment },
      ...(p.equipmentGems.mainHand?.[0] && { weaponGem: p.equipmentGems.mainHand[0] }),
      ...(Object.keys(p.equipmentGems).length ? { equipmentGems: cloneGemMap(p.equipmentGems) } : {}),
      ...(Object.keys(p.equipmentAwaken).length ? { equipmentAwaken: { ...p.equipmentAwaken } } : {}),
      ...(equip?.confirmed !== undefined ? { equipRequestId: equip.confirmed } : {}),
      ...(Object.keys(p.equipmentAffixes).length ? { equipmentAffixes: { ...p.equipmentAffixes } } : {}),
      ...(Object.keys(p.equipmentBonus).length ? { equipmentBonus: { ...p.equipmentBonus } } : {}),
      ...(Object.keys(p.equipmentEnhance).length ? { equipmentEnhance: { ...p.equipmentEnhance } } : {}),
      ...(Object.keys(p.equipmentBlessing).length ? { equipmentBlessing: { ...p.equipmentBlessing } } : {}),
      ...(Object.keys(p.equipmentSockets).length ? { equipmentSockets: { ...p.equipmentSockets } } : {}),
      ...(Object.keys(p.runes).length ? { runes: { ...p.runes } } : {}),
      ...(p.diedInPvp ? { lostInPvp: true } : {}), ...(p.discarded ? { discarded: p.discarded } : {}),
      ...(p.warehouseChange ? { warehouseChange: p.warehouseChange } : {}) });
    if (equip) equip.confirmed = undefined;
    p.discarded = undefined;
    p.warehouseChange = undefined;
    this.sendMana(p);
  }

  private commitInventory(p: Player, done: () => void = () => {}): void {
    this.transferLoot(p, { kind: 'inventory' }, this.clock, done);
  }

  /** 运维公告与游戏事件共用编号和系统频道，返回在线接收连接数。 */
  announceSystem(text: string): number {
    return this.messages.broadcastAll(this.chat.systemNotice(text));
  }

  private playersNear(m: Monster): readonly Player[] {
    const near = this.view.playersNear(m).filter(p => this.duels.arenaOf(p.id) === 0);
    const allianceId = m.allianceBoss;
    if (allianceId === undefined) return near;
    return near.filter(p => this.platforms.allianceIdOf(p.characterId) === allianceId);
  }

  private spawnAllianceBoss(allianceId: number, bossHp: number): void {
    this.despawnAllianceBoss(allianceId);
    const point = this.allianceBossPoint();
    if (!point) return;
    this.spawnMonster(point.x, point.z, 'demon', 30, null, true, false, { allianceBoss: allianceId, bossHp });
  }

  private despawnAllianceBoss(allianceId: number): void {
    const monster = this.monsters.find(m => m.allianceBoss === allianceId);
    if (!monster) return;
    if (monster.inWorld) this.removeFromView(monster, false);
    this.monsterHomes.remove(monster.id);
    this.entities.delete(monster.id);
    this.monstersById.delete(monster.id);
    const index = this.monsters.indexOf(monster);
    if (index >= 0) this.monsters.splice(index, 1);
    this.forgetThreat(monster.id);
  }

  private allianceBossPoint(): Point | null {
    const size = this.map.size;
    const cx = size / 2, cz = size / 2;
    for (let radius = 80; radius <= 320; radius += 8) {
      for (let step = 0; step < 16; step++) {
        const angle = (step / 16) * Math.PI * 2;
        const x = Math.round((cx + Math.cos(angle) * radius) * 100) / 100;
        const z = Math.round((cz + Math.sin(angle) * radius) * 100) / 100;
        if (isWalkable(this.map, x, z) && !this.inSafeZone(x, z)) return { x, z };
      }
    }
    return null;
  }

  private removeFromView(e: Entity, notifySelf: boolean): void {
    this.view.removeFromView(e, notifySelf);
  }

  private randomSpawn(faction: Faction = 'stonewatch'): Point {
    const center = villagePosition(this.map.size, faction);
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = SPAWN_RADIUS * Math.sqrt(Math.random());
      const x = center.x + Math.cos(angle) * r;
      const z = center.z + Math.sin(angle) * r;
      if (isWalkable(this.map, x, z)) return { x, z };
    }
    return { x: center.x + 0.5, z: center.z + 0.5 };
  }

  /** 地图版本更新后，旧存档可能位于新房屋的墙体里；优先移到附近室外。 */
  private restoreWalkableSpawn(saved: Point): Point | null {
    if (isWalkable(this.map, saved.x, saved.z)) return saved;
    if (!Number.isFinite(saved.x) || !Number.isFinite(saved.z)) return null;
    const sx = Math.floor(saved.x), sz = Math.floor(saved.z);
    let nearest: Point | null = null;
    let best = Infinity;
    for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) {
      const x = sx + dx + .5, z = sz + dz + .5;
      if (!isWalkable(this.map, x, z) || this.map.obstacles.some(o => o.kind === 'house'
        && x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d)) continue;
      const distance = (x - saved.x) ** 2 + (z - saved.z) ** 2;
      if (distance < best) { best = distance; nearest = { x, z }; }
    }
    return nearest;
  }
}

/**
 * 怪物眼里的地图：安全区里的格子也当作障碍。
 * 这样怪物的任何路线（追击、脱战回家）都不会穿过安全区，不需要在 AI 里到处单独判断。
 */
function withSafeZonesBlocked(map: GameMap, villages: readonly Village[]): GameMap {
  const size = map.size;
  const blocked = map.blocked.slice();
  const reach = Math.max(Math.ceil(SAFE_ZONE_RADIUS) + 1, 52);
  for (const { x, z } of villages) {
    for (let cz = Math.max(0, z - reach); cz <= Math.min(size - 1, z + reach); cz++) {
      for (let cx = Math.max(0, x - reach); cx <= Math.min(size - 1, x + reach); cx++) {
        if (villageAt(villages, cx, cz)) blocked[cz * size + cx] = 1;
      }
    }
  }
  return { ...map, blocked };
}

function onDragonChapter(p: Player): boolean {
  const story = STORY_CHAPTERS[p.quests.storyChapter];
  return story?.target === 'ancientDragon' && p.quests.storyCount < story.count;
}

