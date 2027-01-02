import {
  ARMOR_SERIES, CLASS_SERIES, CLASS_SETS, EQUIPMENT_SETS, canEquip, EQUIP_SLOTS, ITEMS, ITEM_IDS, addRune, runeId, parseRuneId, bagTotals, isNativeClassItem,
  cloneSlots, levelForXp, maxMana, packGemFields, putInBag, readAffixes, readBag, readEquipment, readGemList, stackGemList, playerMaxHp, isItemId, sanitizeEnhance,
  autoAttributesForLevel, talentEffects, EMPTY_TALENT_STATE, equipmentAttributes, sumAttributes, readMana,
} from '@mmo/shared';
import type { Affix, BagStack, CharacterClass, Equipment, EnhanceMap, GemMap, ItemId, ReshapeLine, ArmorSlot, BonusMap, BlessingMap, SocketMap, AwakenMap } from '@mmo/shared';
import type { Queryable, SavedCharacter } from './characters';

const main = { adventurer: 'blade', knight: 'knight_blade', mage: 'mage_staff', archer: 'bow' } as const;
const relic = { adventurer: 'dragon_blade', knight: 'dragon_mace', mage: 'dragon_staff', archer: 'dragon_bow' } as const;
const chest = { adventurer: 'dragon_mail', knight: 'dragon_plate', mage: 'dragon_cloth', archer: 'dragon_leather' } as const;

/** 以原职业档位和品质匹配，过渡装备优先同部位，空出的副手换为备用主手。 */
export function replacement(item: ItemId, role: CharacterClass): ItemId {
  const d = ITEMS[item];
  if (!d.slot || isNativeClassItem(role, item)) return item;
  if (d.quality === 'legendary') {
    if (!d.material) return relic[role];
    return d.slot === 'shoulders' || d.slot === 'belt' ? `${chest[role]}_${d.slot}` : chest[role];
  }
  if (d.set && d.set !== 'scavenger') {
    const next = CLASS_SETS[role][EQUIPMENT_SETS[d.set].tier - 1]!;
    return EQUIPMENT_SETS[next].items[d.slot as ArmorSlot];
  }
  if (d.series) {
    const series = CLASS_SERIES[role][ARMOR_SERIES[d.series].tier - 1]!;
    return ARMOR_SERIES[series].items[d.slot as ArmorSlot];
  }
  if (d.material) {
    const alternatives = ITEM_IDS.filter(id => !ITEMS[id].set && !ITEMS[id].series && ITEMS[id].slot === d.slot &&
      ITEMS[id].quality === d.quality && isNativeClassItem(role, id));
    const same = alternatives.find(id => ITEMS[id].requiredLevel === d.requiredLevel);
    if (same) return same;
    const set = CLASS_SERIES[role][5];
    return ARMOR_SERIES[set].items[d.slot as ArmorSlot];
  }
  if (item === 'shield_3' || item.startsWith('dawn_')) {
    return ({adventurer:'dawn_blade', mage:'dawn_staff', archer:'dawn_bow', knight:'knight_blade_3'} as const)[role];
  }
  const tier = Math.max(1, Math.min(7, Math.floor((d.requiredLevel ?? 1) / 5) + 1));
  return `${main[role]}_${tier}` as ItemId;
}

export function planReshape(saved: SavedCharacter, role: CharacterClass, rank?: number) {
  let runes = { ...saved.runes };
  let returned = 0;
  const equipment: Equipment = {}, enhance: EnhanceMap = {};
  const equipmentGems: GemMap = {};
  const equipmentBonus: BonusMap = {}, equipmentBlessing: BlessingMap = {};
  const equipmentSockets: SocketMap = {}, equipmentAwaken: AwakenMap = {};
  const changes: ReshapeLine[] = [];
  const xpLevel = levelForXp(saved.xp ?? 0);
  // 036 的拆件可能在首次定职前就进入待领区。保留顺序，预览不能改写原凭据。
  const parcel: (BagStack | {rune:string})[] = (saved.parcel?.items ?? []).map(entry => {
    if (!entry || typeof entry !== 'object' || !('item' in entry) || !isItemId(entry.item)) return entry;
    const slot = ITEMS[entry.item].slot;
    if (slot !== 'shoulders' && slot !== 'belt') return entry;
    const next = replacement(entry.item, role);
    if (next === entry.item) return entry;
    changes.push({ item:entry.item, next, source:'待领', level:entry.enhance ?? 0 });
    return { ...entry, item:next };
  });
  const old = readEquipment(saved.equipment, saved.weapon);
  function convert(item: ItemId, level: number, affixes: readonly Affix[] | undefined, source: ReshapeLine['source']) {
    const next = replacement(item, role);
    for (const affix of affixes ?? []) {
      const pouch = addRune(runes, affix);
      if (!pouch) parcel.push({rune:runeId(affix)});
      else { runes = pouch; returned++; }
    }
    if (item !== next || affixes?.length) changes.push({ item, next, source, level });
    return next;
  }
  const bag = readBag(saved.items, saved.slots);
  const bank = cloneSlots(saved.assets?.bank.slots ?? []);
  const keepGems = (stack: BagStack) => {
    const list = stackGemList(stack);
    const kept = readGemList(list, stack.item);
    const returnedGems = list.slice(kept.length);
    for (const item of returnedGems) parcel.push({ item, count: 1 });
    delete stack.gem; delete stack.gems;
    Object.assign(stack, packGemFields(kept));
  };
  for (const [slots, source] of [[bag.slots,'行囊'], [bank,'仓库']] as const) {
    for (const stack of slots) {
      if (!stack || !ITEMS[stack.item].slot) continue;
      stack.item = convert(stack.item, stack.enhance ?? 0, stack.affixes, source);
      keepGems(stack);
      delete stack.affixes;
    }
  }
  const carried = (slot: (typeof EQUIP_SLOTS)[number], item: ItemId, includeAffixes: boolean) => {
    const raw = saved.equipmentGems?.[slot] ?? (slot === 'mainHand' && saved.weaponGem ? [saved.weaponGem] : []);
    const gems = readGemList(raw, item);
    return {
      affixes: includeAffixes ? saved.equipmentAffixes?.[slot] : undefined,
      gemList: gems, returnedGems: raw.slice(gems.length),
      bonus: saved.equipmentBonus?.[slot]?.map(entry => ({ ...entry })) ?? [],
      blessing: saved.equipmentBlessing?.[slot] ?? 0,
      sockets: saved.equipmentSockets?.[slot] ?? 0,
      awaken: saved.equipmentAwaken?.[slot] ?? 0,
    };
  };
  const putCarried = (slot: (typeof EQUIP_SLOTS)[number], item: ItemId, level: number, includeAffixes = false) => {
    const carriedValues = carried(slot, item, includeAffixes);
    if (putInBag(bag, item, 1, carriedValues.affixes, level, carriedValues.gemList,
      carriedValues.bonus.length ? carriedValues.bonus : undefined, carriedValues.blessing,
      carriedValues.sockets, carriedValues.awaken)) return true;
    parcel.push({
      item, count: 1, enhance: level, affixes: carriedValues.affixes,
      ...packGemFields(carriedValues.gemList),
      ...(carriedValues.bonus.length ? { bonus: carriedValues.bonus } : {}),
      ...(carriedValues.blessing ? { blessing: carriedValues.blessing } : {}),
      ...(carriedValues.sockets ? { openedSockets: carriedValues.sockets } : {}),
      ...(carriedValues.awaken ? { awaken: carriedValues.awaken } : {}),
    });
    return false;
  };
  const keepCarriedMaps = (slot: (typeof EQUIP_SLOTS)[number], item: ItemId, carriedValues: ReturnType<typeof carried>) => {
    if (carriedValues.bonus.length) equipmentBonus[slot] = carriedValues.bonus;
    if (carriedValues.blessing) equipmentBlessing[slot] = carriedValues.blessing;
    if (carriedValues.sockets) equipmentSockets[slot] = carriedValues.sockets;
    if (carriedValues.awaken) equipmentAwaken[slot] = carriedValues.awaken;
    if (carriedValues.gemList.length) equipmentGems[slot] = carriedValues.gemList;
    for (const extra of carriedValues.returnedGems) parcel.push({ item: extra, count: 1 });
    void item;
  };
  for (const slot of EQUIP_SLOTS) {
    const item = old[slot];
    if (!item) continue;
    const level = saved.equipmentEnhance?.[slot] ?? 0;
    const replacementItem = replacement(item, role);
    if (ITEMS[replacementItem].set && !canEquip(role, xpLevel, replacementItem, rank)) {
      const affixes = saved.equipmentAffixes?.[slot];
      const carriedValues = carried(slot, replacementItem, true);
      const placed = putInBag(bag, replacementItem, 1, affixes, level, carriedValues.gemList,
        carriedValues.bonus.length ? carriedValues.bonus : undefined, carriedValues.blessing,
        carriedValues.sockets, carriedValues.awaken);
      if (!placed) parcel.push({
        item: replacementItem, count: 1, enhance: level, affixes,
        ...packGemFields(carriedValues.gemList),
        ...(carriedValues.bonus.length ? { bonus: carriedValues.bonus } : {}),
        ...(carriedValues.blessing ? { blessing: carriedValues.blessing } : {}),
        ...(carriedValues.sockets ? { openedSockets: carriedValues.sockets } : {}),
        ...(carriedValues.awaken ? { awaken: carriedValues.awaken } : {}),
      });
      for (const extra of carriedValues.returnedGems) parcel.push({ item: extra, count: 1 });
      changes.push({ item, next: replacementItem, source: '穿戴', level });
      continue;
    }
    const next = convert(item, level, saved.equipmentAffixes?.[slot], '穿戴');
    if (ITEMS[next].slot === slot) {
      const carriedValues = carried(slot, next, false);
      equipment[slot] = next;
      if (level) enhance[slot] = level;
      keepCarriedMaps(slot, next, carriedValues);
    } else {
      putCarried(slot, next, level);
    }
  }
  const gem = equipmentGems.mainHand?.[0];
  const weaponGem = gem;
  const previous = saved.profile?.classId ?? 'adventurer';
  const talents = saved.talents ?? EMPTY_TALENT_STATE;
  const points = sumAttributes(autoAttributesForLevel(previous, xpLevel), talentEffects(previous, talents).attributes);
  const nextPoints = sumAttributes(autoAttributesForLevel(role, xpLevel), talentEffects(role, EMPTY_TALENT_STATE).attributes);
  const oldGemMap: GemMap = saved.equipmentGems
    ? { ...saved.equipmentGems }
    : saved.weaponGem && old.mainHand ? { mainHand: [saved.weaponGem] } : {};
  const before = sumAttributes(points, equipmentAttributes(previous, points, old, oldGemMap));
  const after = sumAttributes(nextPoints, equipmentAttributes(role, nextPoints, equipment, equipmentGems));
  const oldMax = playerMaxHp(xpLevel, previous, before), nextMax = playerMaxHp(xpLevel, role, after);
  // 改职业沿用原血量比例；保留职业时退装只截断上限。死亡与首次进场的标记不变。
  const hp = saved.hp && Math.max(1, Math.min(nextMax, role === previous ? saved.hp : Math.round(saved.hp * nextMax / oldMax)));
  const mana = role === previous ? readMana(saved.mana, role, xpLevel, after) : maxMana(role, xpLevel, after);
  return { equipment, enhance, weaponGem, equipmentGems, equipmentBonus, equipmentBlessing, equipmentSockets, equipmentAwaken, runes, bag, bank, hp, mana, parcel, preview: { changes, returned, waiting: parcel.length } };
}

// 先锁定预览对应的行版本。备份、确认、发放全部在同一 SQL 语句内完成，重发不重复转换。
export async function confirmReshape(db: Queryable, id: number, saved: SavedCharacter, role: CharacterClass, rank?: number) {
  if (!saved.reshapeVersion || !saved.profile) throw new Error('角色没有待确认的重塑');
  const r = planReshape(saved, role, rank);
  const { rows } = await db.query(`WITH before_change AS MATERIALIZED (
    SELECT c.* FROM characters AS c WHERE c.id=$1 AND profession_pending AND xmin::text=$2 FOR UPDATE
  ), history AS (
    INSERT INTO profession_history(character_id, original, chosen)
    SELECT id, to_jsonb(before_change), $3 FROM before_change RETURNING character_id
  ) UPDATE characters SET profession_pending=false, class_id=$3, mana=$4, focus=100, hp=$5,
    equipment=$6::jsonb, equipment_enhance=$7::jsonb, equipment_affixes='{}'::jsonb, equipment_bonus=$16::jsonb, equipment_blessing=$17::jsonb, equipment_sockets=$18::jsonb, equipment_gems=$15::jsonb, equipment_awaken=$19::jsonb, weapon=$8,
    bag_slots=$9::jsonb, items=$10::jsonb, warehouse_slots=$11::jsonb, runes=$12::jsonb,
    profession_parcel=$13::jsonb, weapon_gem=$14, skill_ranks='{}'::jsonb, skill_revision=skill_revision+1,
    talent_spec=NULL, talent_investment='{}'::jsonb, talent_revision=talent_revision+1,
    updated_at=now() WHERE id IN (SELECT character_id FROM history) RETURNING id`,
    [id, saved.reshapeVersion, role, r.mana, r.hp, JSON.stringify(r.equipment), JSON.stringify(r.enhance),
      r.equipment.mainHand ?? null, JSON.stringify(r.bag.slots), JSON.stringify(bagTotals(r.bag)), JSON.stringify(r.bank),
      JSON.stringify(r.runes), JSON.stringify(r.parcel), r.weaponGem ?? null, JSON.stringify(r.equipmentGems),
      JSON.stringify(r.equipmentBonus), JSON.stringify(r.equipmentBlessing), JSON.stringify(r.equipmentSockets),
      JSON.stringify(r.equipmentAwaken)]);
  if (!rows.length) throw new Error('角色已发生变化，请重新登录');
}

/** 待领装备仅在进入世界前补发，整格写入与删除凭据共用行版本。 */
export async function claimParcel(db: Queryable, id: number, saved: SavedCharacter) {
  const parcel = saved.parcel;
  if (!parcel || !parcel.items.length) return;
  const bag = readBag(saved.items, saved.slots);
  let runes = { ...saved.runes };
  const rest = parcel.items.filter(s => {
    if (!s || typeof s !== 'object') return true;
    if ('rune' in s) {
      const rune = typeof s.rune === 'string' && parseRuneId(s.rune);
      const next = rune && addRune(runes, rune);
      if (!next) return true;
      runes = next;
      return false;
    }
    if (isItemId(s.item) && ITEMS[s.item].mining && s.count === 1) return !putInBag(bag, s.item, 1);
    return !isItemId(s.item) || !ITEMS[s.item].slot || s.count !== 1 ||
      !putInBag(bag, s.item, 1, readAffixes(s.affixes, s.item), sanitizeEnhance(s.enhance), stackGemList(s), s.bonus,
        s.blessing ?? 0, s.openedSockets ?? 0, s.awaken ?? 0, s.bound === false ? false : undefined);
  });
  if (rest.length === parcel.items.length) return;
  const items = bagTotals(bag);
  const { rows: [updated] } = await db.query(`UPDATE characters SET bag_slots=$3::jsonb, items=$4::jsonb, profession_parcel=$5::jsonb, runes=$6::jsonb
    WHERE id=$1 AND xmin::text=$2 RETURNING xmin::text AS row_version`,
    [id, parcel.version, JSON.stringify(bag.slots), JSON.stringify(items), JSON.stringify(rest), JSON.stringify(runes)]);
  if (!updated) throw new Error('待领取装备已变更');
  if (rest.length) saved.parcel = { items: rest, version: String(updated.row_version) };
  else delete saved.parcel;
  saved.runes = runes;
  saved.slots = bag.slots;
  saved.items = items;
}
