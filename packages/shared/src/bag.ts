import { BAG_SIZE, EQUIP_SLOTS, ITEM_IDS, ITEMS, equipmentAffixesWithItem, equipmentGemsWithItem, equipmentWithItem, gemSocketCount, isGem, isItemId, packGemFields, readAffixes, readGemList, sameGemList, sanitizeBlessing, sanitizeEnhance, sanitizeInventory, sanitizeOpenedSockets, stackGemList } from './items';
import type { AwakenMap, GemId, GemMap, WeaponSocket, AffixMap, BlessingMap, EnhanceMap, Equipment, EquipSlot, Inventory, ItemId, SocketMap } from './items';
import { isAwakenable, sanitizeAwakening } from './awakening';
import { sameAffixes, type Affix } from './affixes';
import { equipmentBonusWithItem, readBonusList, sameBonusList } from './bonusAffixes';
import type { BonusAffix, BonusMap } from './bonusAffixes';

export interface BagStack extends WeaponSocket {
  item: ItemId;
  count: number;
  /** 装备已镶嵌的符文；只有装备会有，带符文的装备每格一件、不与同名装备合并。 */
  affixes?: readonly Affix[];
  /** 装备自带的随机特殊属性；与符文孔独立，带词条的装备每格一件。 */
  bonus?: readonly BonusAffix[];
  /** 铁匠强化等级 1–12；0 省略。强化件必须单独占一格。 */
  enhance?: number;
  /** 强化失败累计的祝福值层数 1–5；0 省略，每层让下次强化成功率 +10%。 */
  blessing?: number;
  /** 铁匠付费额外开启的符文孔数 1–2；0 省略，与初始孔一起计算。 */
  openedSockets?: number;
  /** 巨龙传奇觉醒阶数 1–3；0 省略。 */
  awaken?: number;
  /** 淬灵砂解除绑定后为 false；省略或 true 表示绑定。 */
  bound?: boolean;
}
export type BagSlots = (BagStack | null)[];
export interface Bag {
  gold: number;
  slots: BagSlots;
  /** 这个容器的格子数；省略时按行囊的 BAG_SIZE 处理。仓库用它表示 60–120 格。 */
  capacity?: number;
}

/** 行囊固定 40 格；仓库在创建时写入 capacity。 */
export function bagCapacity(bag: Bag): number {
  return bag.capacity ?? BAG_SIZE;
}
export function bagTotals({ gold, slots }: Bag): Inventory {
  const total: Inventory = gold ? { gold } : {};
  for (const stack of slots) if (stack) total[stack.item] = (total[stack.item] ?? 0) + stack.count;
  return total;
}
export function bagRoom(bag: Bag, item: ItemId, enhance = 0): number {
  if (item === 'gold') return ITEMS.gold.maxCount - bag.gold;
  if (enhance > 0) return bagCapacity(bag) - bag.slots.slice(0, bagCapacity(bag)).filter(Boolean).length;
  const size = ITEMS[item].stackSize;
  let room = bagCapacity(bag) * size;
  for (const stack of bag.slots) if (stack) room -= stack.item === item ? stack.count : size;
  return room;
}
/** 先补已有堆栈，再占空格。带符文、随机词条或强化等级的装备只占一个空格，不与任何堆栈合并。 */
export function putInBag(bag: Bag, item: ItemId, count: number, affixes?: readonly Affix[], enhance = 0,
  gem?: GemId | readonly GemId[], bonus?: readonly BonusAffix[], blessing = 0, openedSockets = 0, awaken = 0,
  bound?: boolean): number {
  if (ITEMS[item].runeDrop) return 0;
  let gems: GemId[] = [];
  if (typeof gem === 'string') {
    if (!isGem(gem) || gemSocketCount(item) < 1) return 0;
    gems = [gem];
  } else if (Array.isArray(gem) && gem.length) {
    if (gem.some(entry => !isGem(entry)) || gem.length > gemSocketCount(item)) return 0;
    gems = [...gem];
  }
  const level = sanitizeEnhance(enhance);
  const bless = sanitizeBlessing(blessing);
  const sockets = sanitizeOpenedSockets(openedSockets);
  const awake = isAwakenable(item) ? sanitizeAwakening(awaken) : 0;
  const unbound = item === 'quench_sand' && bound === false;
  if (!Number.isSafeInteger(count) || count < 1) return 0;
  if (item === 'gold') {
    const added = Math.min(count, bagRoom(bag, item));
    bag.gold += added;
    return added;
  }
  if (gems.length || affixes?.length || level > 0 || bonus?.length || bless > 0 || sockets > 0 || awake > 0) {
    if (count !== 1 || !ITEMS[item].slot) return 0;
    for (let i = 0; i < bagCapacity(bag); i++) {
      if (bag.slots[i]) continue;
      bag.slots[i] = {
        item, count: 1, ...packGemFields(gems),
        ...(affixes?.length ? { affixes: [...affixes] } : {}),
        ...(bonus?.length ? { bonus: [...bonus] } : {}),
        ...(level ? { enhance: level } : {}),
        ...(bless ? { blessing: bless } : {}),
        ...(sockets ? { openedSockets: sockets } : {}),
        ...(awake ? { awaken: awake } : {}),
      };
      return 1;
    }
    return 0;
  }
  const size = ITEMS[item].stackSize;
  let left = count;
  for (const stack of bag.slots) {
    if (!left) break;
    if (stack?.item !== item || stack.gem || stack.gems?.length || stack.affixes?.length || stack.bonus?.length || stack.enhance || stack.blessing || stack.openedSockets || stack.awaken) continue;
    if ((stack?.bound === false) !== unbound) continue;
    const moved = Math.min(left, size - stack.count);
    stack.count += moved;
    left -= moved;
  }
  for (let i = 0; i < bagCapacity(bag) && left; i++) {
    if (bag.slots[i]) continue;
    const moved = Math.min(left, size);
    bag.slots[i] = { item, count: moved, ...(unbound ? { bound: false } : {}) };
    left -= moved;
  }
  return count - left;
}
export function takeFromBag(bag: Bag, item: ItemId, count: number, index?: number): boolean {
  if (!Number.isSafeInteger(count) || count < 1) return false;
  if (item === 'gold') {
    if (bag.gold < count) return false;
    bag.gold -= count;
    return true;
  }
  if (index !== undefined) {
    const stack = bag.slots[index];
    if (!stack || stack.item !== item || stack.count < count) return false;
    stack.count -= count;
    if (!stack.count) bag.slots[index] = null;
    return true;
  }
  if ((bagTotals(bag)[item] ?? 0) < count) return false;
  for (let i = bag.slots.length - 1; i >= 0 && count; i--) {
    const stack = bag.slots[i];
    if (stack?.item !== item) continue;
    const moved = Math.min(stack.count, count);
    stack.count -= moved;
    count -= moved;
    if (!stack.count) bag.slots[i] = null;
  }
  return true;
}
export function readBag(items: unknown, slots?: unknown, capacity = BAG_SIZE): Bag {
  const counts = sanitizeInventory(items);
  const size = Number.isSafeInteger(capacity) ? Math.max(1, Math.min(capacity, 1000)) : BAG_SIZE;
  const bag: Bag = { gold: counts.gold ?? 0, slots: [], ...(size === BAG_SIZE ? {} : { capacity: size }) };
  if (Array.isArray(slots)) {
    bag.slots = slots.slice(0, size).map((s: unknown) => {
      const stack = s as Partial<BagStack> | null;
      if (
        !stack ||
        !isItemId(stack.item) ||
        stack.item === 'gold' || ITEMS[stack.item].runeDrop ||
        !Number.isSafeInteger(stack.count) ||
        stack.count! < 1
      )
        return null;
      const gems = readGemList(stack.gems?.length ? stack.gems : stack.gem, stack.item);
      const affixes = readAffixes(stack.affixes, stack.item);
      const bonus = readBonusList(stack.bonus, stack.item);
      const enhance = ITEMS[stack.item].slot ? sanitizeEnhance(stack.enhance) : 0;
      const blessing = ITEMS[stack.item].slot ? sanitizeBlessing(stack.blessing) : 0;
      const openedSockets = ITEMS[stack.item].slot ? sanitizeOpenedSockets(stack.openedSockets) : 0;
      const awaken = isAwakenable(stack.item) ? sanitizeAwakening(stack.awaken) : 0;
      return {
        item: stack.item, ...packGemFields(gems),
        count: Math.min(stack.count!, ITEMS[stack.item].stackSize),
        ...(affixes.length ? { affixes } : {}),
        ...(bonus.length ? { bonus } : {}),
        ...(enhance ? { enhance } : {}),
        ...(blessing ? { blessing } : {}),
        ...(openedSockets ? { openedSockets } : {}),
        ...(awaken ? { awaken } : {}),
        ...(stack.item === 'quench_sand' && stack.bound === false ? { bound: false } : {}),
      };
    });
  } else {
    for (const id of ITEM_IDS) if (id !== 'gold' && counts[id]) putInBag(bag, id, counts[id]!);
  }
  return bag;
}
/** 只有物品、强化、符文、随机词条和已镶嵌的宝石全部相同才无需换装。试穿、菜单与服务端共用。 */
export function matchesEquipped(gear: Equipment, affixes: AffixMap, enhance: EnhanceMap,
  candidate: Pick<BagStack, 'item' | 'affixes' | 'bonus' | 'enhance' | 'gem' | 'gems' | 'blessing' | 'openedSockets' | 'awaken'>, socket: WeaponSocket = {},
  bonus: BonusMap = {}, blessing: BlessingMap = {}, sockets: SocketMap = {}, gemMap?: GemMap, awakenMap?: AwakenMap): boolean {
  const slot = ITEMS[candidate.item].slot;
  if (!slot || gear[slot] !== candidate.item) return false;
  const candidateGems = stackGemList(candidate);
  const sameGems = gemMap
    ? sameGemList(gemMap[slot], candidateGems)
    : slot !== 'mainHand' || sameGemList(
      socket.gems?.length ? socket.gems : socket.gem ? [socket.gem] : [], candidateGems);
  return sameGems &&
    sanitizeEnhance(enhance[slot]) === sanitizeEnhance(candidate.enhance) &&
    sanitizeBlessing(blessing[slot]) === sanitizeBlessing(candidate.blessing) &&
    sanitizeOpenedSockets(sockets[slot]) === sanitizeOpenedSockets(candidate.openedSockets) &&
    (awakenMap ? sanitizeAwakening(awakenMap[slot]) === sanitizeAwakening(candidate.awaken) : true) &&
    sameAffixes(affixes[slot], candidate.affixes) && sameBonusList(bonus[slot], candidate.bonus);
}

/** 先在副本里归还冲突装备，容量不足时原背包和装备都不变。词条、随机属性与强化等级随装备位和格子一起搬运。 */
export function prepareEquipFromBag(
  bag: Bag,
  gear: Equipment,
  affixes: AffixMap,
  item: ItemId,
  index = bag.slots.findIndex((s) => s?.item === item),
  enhance: EnhanceMap = {}, socket: WeaponSocket = {}, bonus: BonusMap = {}, blessing: BlessingMap = {}, sockets: SocketMap = {},
  gemMap?: GemMap, awakenMap?: AwakenMap,
): { socket: WeaponSocket; bag: Bag; equipment: Equipment; affixes: AffixMap; enhance: EnhanceMap; bonus: BonusMap; blessing: BlessingMap; sockets: SocketMap; equipmentGems: GemMap; equipmentAwaken: AwakenMap } | null {
  const slot = ITEMS[item].slot;
  const stack = bag.slots[index];
  if (!slot || stack?.item !== item || stack.count !== 1 || matchesEquipped(gear, affixes, enhance, stack, socket, bonus, blessing, sockets, gemMap, awakenMap)) return null;
  const next: Bag = { gold: bag.gold, slots: cloneSlots(bag.slots) };
  const equipment = equipmentWithItem(gear, item);
  const nextAffixes = equipmentAffixesWithItem(gear, affixes, item, stack.affixes ?? []);
  const nextBonus = equipmentBonusWithItem(gear, bonus, item, stack.bonus ?? []);
  const baseGems: GemMap = gemMap ? { ...gemMap } : {};
  if (!gemMap && socket.gems?.length) baseGems.mainHand = [...socket.gems];
  else if (!gemMap && socket.gem) baseGems.mainHand = [socket.gem];
  const nextGems = equipmentGemsWithItem(gear, baseGems, item, stackGemList(stack));
  const nextAwaken: AwakenMap = { ...(awakenMap ?? {}) };
  for (const key of EQUIP_SLOTS) if (!equipment[key]) delete nextAwaken[key];
  const itemAwaken = isAwakenable(item) ? sanitizeAwakening(stack.awaken) : 0;
  if (itemAwaken) nextAwaken[slot] = itemAwaken; else delete nextAwaken[slot];
  const nextEnhance: EnhanceMap = { ...enhance };
  const nextBlessing: BlessingMap = { ...blessing };
  const nextSockets: SocketMap = { ...sockets };
  for (const key of EQUIP_SLOTS) if (!equipment[key]) { delete nextEnhance[key]; delete nextBlessing[key]; delete nextSockets[key]; }
  const itemEnhance = sanitizeEnhance(stack.enhance);
  if (itemEnhance) nextEnhance[slot] = itemEnhance;
  else delete nextEnhance[slot];
  const itemBlessing = sanitizeBlessing(stack.blessing);
  if (itemBlessing) nextBlessing[slot] = itemBlessing;
  else delete nextBlessing[slot];
  const itemSockets = sanitizeOpenedSockets(stack.openedSockets);
  if (itemSockets) nextSockets[slot] = itemSockets;
  else delete nextSockets[slot];
  const old = gear[slot];
  const oldAffixes = affixes[slot];
  const oldBonus = bonus[slot];
  const oldEnhance = sanitizeEnhance(enhance[slot]);
  const oldBlessing = sanitizeBlessing(blessing[slot]);
  const oldSockets = sanitizeOpenedSockets(sockets[slot]);
  const oldAwaken = sanitizeAwakening(awakenMap?.[slot]);
  const oldGems = baseGems[slot] ?? [];
  const mainGems = nextGems.mainHand ?? [];
  const nextSocket: WeaponSocket = mainGems.length ? { gem: mainGems[0], ...(mainGems.length > 1 ? { gems: mainGems } : {}) } : {};
  next.slots[index] = old
    ? {
      item: old, count: 1, ...packGemFields(oldGems),
      ...(oldAffixes?.length ? { affixes: [...oldAffixes] } : {}),
      ...(oldBonus?.length ? { bonus: [...oldBonus] } : {}),
      ...(oldEnhance ? { enhance: oldEnhance } : {}),
      ...(oldBlessing ? { blessing: oldBlessing } : {}),
      ...(oldSockets ? { openedSockets: oldSockets } : {}),
      ...(oldAwaken ? { awaken: oldAwaken } : {}),
    }
    : null;
  for (const other of EQUIP_SLOTS) {
    if (other === slot || !gear[other] || equipment[other]) continue;
    // 被互斥替下的装备连同词条、随机属性与强化等级回到背包。
    if (putInBag(next, gear[other]!, 1, affixes[other], enhance[other] ?? 0,
      baseGems[other] ?? [], bonus[other], blessing[other] ?? 0, sockets[other] ?? 0, awakenMap?.[other] ?? 0) !== 1) return null;
  }
  return { socket: nextSocket, bag: next, equipment, affixes: nextAffixes, enhance: nextEnhance,
    bonus: nextBonus, blessing: nextBlessing, sockets: nextSockets, equipmentGems: nextGems, equipmentAwaken: nextAwaken };
}
export function equipFromBag(bag: Bag, gear: Equipment, affixes: AffixMap, item: ItemId,
  index = bag.slots.findIndex(s => s?.item === item), enhance: EnhanceMap = {}, socket: WeaponSocket = {},
  bonus: BonusMap = {}, blessing: BlessingMap = {}, sockets: SocketMap = {}, gemMap?: GemMap, awakenMap?: AwakenMap): boolean {
  const result = prepareEquipFromBag(bag, gear, affixes, item, index, enhance, socket, bonus, blessing, sockets, gemMap, awakenMap);
  if (!result) return false;
  delete socket.gem; delete socket.gems;
  if (result.socket.gem) socket.gem = result.socket.gem;
  if (result.socket.gems?.length) socket.gems = [...result.socket.gems];
  if (gemMap) {
    for (const slot of EQUIP_SLOTS) delete gemMap[slot];
    Object.assign(gemMap, result.equipmentGems);
  }
  if (awakenMap) {
    for (const slot of EQUIP_SLOTS) delete awakenMap[slot];
    Object.assign(awakenMap, result.equipmentAwaken);
  }
  bag.slots = result.bag.slots;
  for (const slot of EQUIP_SLOTS) delete gear[slot];
  Object.assign(gear, result.equipment);
  for (const slot of EQUIP_SLOTS) delete affixes[slot];
  Object.assign(affixes, result.affixes);
  for (const slot of EQUIP_SLOTS) delete enhance[slot];
  Object.assign(enhance, result.enhance);
  for (const slot of EQUIP_SLOTS) delete bonus[slot];
  Object.assign(bonus, result.bonus);
  for (const slot of EQUIP_SLOTS) delete blessing[slot];
  Object.assign(blessing, result.blessing);
  for (const slot of EQUIP_SLOTS) delete sockets[slot];
  Object.assign(sockets, result.sockets);
  return true;
}
export function unequipToBag(bag: Bag, gear: Equipment, affixes: AffixMap, slot: EquipSlot,
  expected = gear[slot], enhance: EnhanceMap = {}, socket: WeaponSocket = {}, bonus: BonusMap = {},
  blessing: BlessingMap = {}, sockets: SocketMap = {}, gemMap?: GemMap, awakenMap?: AwakenMap): boolean {
  const id = gear[slot];
  const gems = gemMap ? gemMap[slot] ?? [] : slot === 'mainHand'
    ? socket.gems?.length ? socket.gems : socket.gem ? [socket.gem] : [] : [];
  if (!id || id !== expected || putInBag(bag, id, 1, affixes[slot], enhance[slot] ?? 0,
    gems, bonus[slot], blessing[slot] ?? 0, sockets[slot] ?? 0, awakenMap?.[slot] ?? 0) !== 1) return false;
  if (gemMap) delete gemMap[slot];
  if (awakenMap) delete awakenMap[slot];
  if (slot === 'mainHand') { delete socket.gem; delete socket.gems; }
  delete gear[slot];
  delete affixes[slot];
  delete enhance[slot];
  delete bonus[slot];
  delete blessing[slot];
  delete sockets[slot];
  return true;
}
/** 整格取出并保留词条、随机属性与强化等级（仓库、丢弃共用）。 */
export function takeStackFromBag(bag: Bag, index: number): BagStack | null {
  const stack = bag.slots[index];
  if (!stack) return null;
  bag.slots[index] = null;
  return {
    ...stack,
    ...(stack.gems ? { gems: [...stack.gems] } : {}),
    ...(stack.affixes ? { affixes: [...stack.affixes] } : {}),
    ...(stack.bonus ? { bonus: [...stack.bonus] } : {}),
  };
}
const qualityOrder = { legendary: 0, rare: 1, fine: 2, common: 3 };
function slotOrder(item: ItemId): number {
  const slot = ITEMS[item].slot;
  return slot ? EQUIP_SLOTS.indexOf(slot) : EQUIP_SLOTS.length;
}
function affixKey(stack: BagStack): string {
  const bonus = (stack.bonus ?? []).map((entry) =>
    `${entry.family}${entry.tier}${entry.skill ?? ''}${entry.attribute ?? ''}`).join(',');
  return `${stackGemList(stack).join(',')}|${stack.enhance ?? 0}|${stack.blessing ?? 0}|${stack.openedSockets ?? 0}|${stack.awaken ?? 0}|${stack.bound === false ? 'u' : 'b'}|${(stack.affixes ?? []).map((affix) => `${affix.kind}${affix.tier}`).join(',')}|${bonus}`;
}
/** 按部位、品质、阶位整理；带词条、随机属性或强化的装备每件保留独立一格，不再按物品合并。 */
export function sortBag(bag: Bag): void {
  const merged = new Map<ItemId, number>();
  const stacks: BagStack[] = [];
  for (const stack of bag.slots) {
    if (!stack) continue;
    if (stack.gem || stack.gems?.length || stack.affixes?.length || stack.bonus?.length || stack.enhance || stack.blessing || stack.openedSockets || stack.awaken || stack.bound === false) {
      stacks.push({
        ...stack,
        ...(stack.gems ? { gems: [...stack.gems] } : {}),
        ...(stack.affixes ? { affixes: [...stack.affixes] } : {}),
        ...(stack.bonus ? { bonus: [...stack.bonus] } : {}),
      });
    } else merged.set(stack.item, (merged.get(stack.item) ?? 0) + stack.count);
  }
  for (const [item, count] of merged) stacks.push({ item, count });
  stacks.sort(
    (a, b) =>
      slotOrder(a.item) - slotOrder(b.item) ||
      qualityOrder[ITEMS[a.item].quality] - qualityOrder[ITEMS[b.item].quality] ||
      ITEMS[b.item].tier - ITEMS[a.item].tier ||
      a.item.localeCompare(b.item) ||
      (b.enhance ?? 0) - (a.enhance ?? 0) ||
      affixKey(a).localeCompare(affixKey(b)),
  );
  bag.slots = [];
  for (const stack of stacks) {
    putInBag(bag, stack.item, stack.count, stack.affixes, stack.enhance ?? 0, stackGemList(stack), stack.bonus, stack.blessing ?? 0, stack.openedSockets ?? 0, stack.awaken ?? 0, stack.bound === false ? false : undefined);
  }
}
/** 交换两个真实格子。只移动整堆，不合并或拆分；空的源格不算有效操作。 */
export function swapBagSlots(bag: Bag, from: number, to: number): boolean {
  if (!Number.isInteger(from) || from < 0 || from >= BAG_SIZE ||
      !Number.isInteger(to) || to < 0 || to >= BAG_SIZE || from === to) return false;
  const source = bag.slots[from];
  if (!source) return false;
  const target = bag.slots[to] ?? null;
  while (bag.slots.length <= Math.max(from, to)) bag.slots.push(null);
  bag.slots[from] = target;
  bag.slots[to] = source;
  return true;
}
export function cloneSlots(slots: BagSlots): BagSlots {
  return slots.map((stack) => stack && {
    ...stack,
    ...(stack.gems ? { gems: [...stack.gems] } : {}),
    ...(stack.affixes ? { affixes: [...stack.affixes] } : {}),
    ...(stack.bonus ? { bonus: [...stack.bonus] } : {}),
  });
}
