/**
 * Object permission matrix (roles × objects × actions).
 *
 * The server is the only place that decides permissions: it computes `permissionsFor()` for the
 * signed-in user, sends the result with every bill, and checks every change with `authorizeChange()`.
 * Clients only use the permissions they receive to show or hide buttons — they never compute them,
 * and anything a client sends (createdBy, ownerId, members, userId of others) is overwritten.
 *
 * Rule values:
 *   'any'  — allowed on every object of that type
 *   'own'  — only on objects the user created (createdBy === user)
 *   'self' — only on the person the user has claimed as themselves (Person.userId === user)
 *   false  — not allowed
 *
 * 'pending' is someone who asked to join a bill room: they see and do nothing until the owner approves them.
 *
 * Delete is always 'own': only the creator of an object can delete it.
 */
import type { Bill, BillItem, Charge, MemberRole, Person, Receipt } from './types.ts';
import { billProgress, payerOf } from './progress.ts';

export type Role = 'owner' | MemberRole;
export type Rule = 'any' | 'own' | 'self' | false;

export type PermObject = 'bill' | 'member' | 'person' | 'receipt' | 'item' | 'share' | 'charge' | 'tip';
export type PermAction = 'view' | 'create' | 'edit' | 'delete' | 'claim';

export const ROLES: Role[] = ['owner', 'editor', 'pending'];

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'เจ้าของบิล (คนสร้าง)',
  editor: 'สมาชิกที่ได้รับอนุญาต',
  pending: 'รออนุมัติ (ขอเข้าห้องแล้ว ยังไม่ได้รับอนุญาต)',
};

export const OBJECT_LABEL: Record<PermObject, string> = {
  bill: 'บิล (ชื่อ สถานที่ วันที่ วิธีหาร)',
  member: 'สมาชิกในห้องบิล',
  person: 'คนหาร',
  receipt: 'ใบเสร็จ',
  item: 'รายการ',
  share: 'ใครหารอะไร (สัดส่วน)',
  charge: 'ค่าบริการ / VAT / ส่วนลด',
  tip: 'ปัดเศษให้นังหนู',
};

/** The matrix. Missing cells mean "not allowed". */
export const MATRIX: Record<PermObject, Partial<Record<PermAction, Record<Role, Rule>>>> = {
  bill: {
    view: { owner: 'any', editor: 'any', pending: false },
    edit: { owner: 'any', editor: false, pending: false },
    delete: { owner: 'own', editor: false, pending: false },
  },
  member: {
    view: { owner: 'any', editor: 'any', pending: false },
    edit: { owner: 'any', editor: false, pending: false },
  },
  person: {
    create: { owner: 'any', editor: 'any', pending: false },
    edit: { owner: 'any', editor: 'own', pending: false },
    delete: { owner: 'own', editor: 'own', pending: false },
    claim: { owner: 'any', editor: 'any', pending: false },
  },
  receipt: {
    create: { owner: 'any', editor: 'any', pending: false },
    edit: { owner: 'any', editor: 'own', pending: false },
    delete: { owner: 'own', editor: 'own', pending: false },
  },
  item: {
    create: { owner: 'any', editor: 'any', pending: false },
    edit: { owner: 'any', editor: 'own', pending: false },
    delete: { owner: 'own', editor: 'own', pending: false },
  },
  share: {
    edit: { owner: 'any', editor: 'any', pending: false },
  },
  charge: {
    create: { owner: 'any', editor: false, pending: false },
    edit: { owner: 'any', editor: false, pending: false },
    delete: { owner: 'own', editor: false, pending: false },
  },
  tip: {
    edit: { owner: 'self', editor: 'self', pending: false },
  },
};

export function roleOf(bill: Bill, userId: string): Role | null {
  if (bill.ownerId === userId) return 'owner';
  return bill.members?.[userId] ?? null;
}

export function rule(role: Role | null, object: PermObject, action: PermAction): Rule {
  if (!role) return false;
  return MATRIX[object][action]?.[role] ?? false;
}

function allows(r: Rule, userId: string, target?: { createdBy?: string; userId?: string }): boolean {
  if (r === 'any') return true;
  if (r === 'own') return !!target && target.createdBy === userId;
  if (r === 'self') return !!target && target.userId === userId;
  return false;
}

/** Can `userId` do `action` on `object` (optionally a specific target) in this bill? */
export function can(bill: Bill, userId: string, object: PermObject, action: PermAction, target?: { createdBy?: string; userId?: string }): boolean {
  return allows(rule(roleOf(bill, userId), object, action), userId, target);
}

export interface ObjPerms {
  edit: boolean;
  delete: boolean;
}

/** ข้อความตอนกดสิ่งที่ไม่มีสิทธิ์ เซิร์ฟเวอร์ส่งไปกับ permissions แอปแค่แสดง */
export const DENIED = {
  addPerson: 'คุณเพิ่มคนในบิลนี้ไม่ได้',
  addItem: 'คุณเพิ่มรายการในบิลนี้ไม่ได้',
  editItem: 'แก้รายการนี้ได้เฉพาะคนที่เพิ่ม',
  editShare: 'คุณแก้ว่าใครหารอะไรไม่ได้',
  addCharge: 'เพิ่มค่าใช้จ่ายได้เฉพาะเจ้าของบิล',
  markPaid: 'คนออกเงินเท่านั้นที่ยืนยันว่าเงินเข้าแล้วได้',
  claim: 'เลือกคนนี้ไม่ได้ อาจมีคนเลือกไปแล้ว หรือคุณเลือกคนอื่นไว้',
  sendAmounts: 'รอคนสร้างบิลส่งยอดก่อนนะ แล้วถึงจะส่งต่อได้',
  tip: 'ทิปแทนคนอื่นไม่ได้ เจ้าตัวต้องกดเอง',
} as const;
export type DeniedAction = keyof typeof DENIED;

/** บิลที่คนออกเงินปิดแล้ว */
export const CLOSED = 'บิลนี้ปิดแล้ว ดูได้อย่างเดียว';

/**
 * The user who confirms that money arrived and closes the bill: the payer, once they are in the bill with their own
 * account ("นี่คือฉัน"). Until then the owner does it for them, or nobody could.
 */
export function collectorOf(bill: Bill): string | null {
  const payer = bill.people.find((p) => p.id === payerOf(bill, bill.ownerId));
  const role = payer?.userId ? roleOf(bill, payer.userId) : null;
  return role && role !== 'pending' ? payer!.userId! : (bill.ownerId ?? null);
}

/** A closed bill can be looked at (and deleted by its creator), nothing else. */
export function lockPermissions(p: BillPermissions): BillPermissions {
  const off = <T extends object>(list: Record<string, T>) => Object.fromEntries(Object.entries(list).map(([id, x]) => [id, Object.fromEntries(Object.keys(x).map((k) => [k, false])) as T]));
  return {
    ...p,
    bill: { ...p.bill, edit: false, manageMembers: false },
    create: { person: false, receipt: false, item: false, charge: false },
    people: off(p.people),
    receipts: off(p.receipts),
    items: off(p.items),
    charges: off(p.charges),
    denied: Object.fromEntries(Object.keys(DENIED).map((k) => [k, CLOSED])) as BillPermissions['denied'],
  };
}

/** What the server sends to a client together with a bill. Clients render from this only. */
export interface BillPermissions {
  userId: string;
  role: Role | null;
  /**
   * collector: this user confirms the money (see collectorOf)
   * send: may send the amounts and QR. The creator any time, friends only after the creator has sent them once
   */
  bill: { view: boolean; edit: boolean; delete: boolean; manageMembers: boolean; collector: boolean; send: boolean };
  create: { person: boolean; receipt: boolean; item: boolean; charge: boolean };
  people: Record<string, ObjPerms & { claim: boolean; tip: boolean }>;
  receipts: Record<string, ObjPerms>;
  items: Record<string, ObjPerms & { share: boolean }>;
  charges: Record<string, ObjPerms>;
  /** what to tell the user when one of these is not allowed */
  denied: Record<DeniedAction, string>;
}

export function permissionsFor(bill: Bill, userId: string): BillPermissions {
  const role = roleOf(bill, userId);
  const c = (o: PermObject, a: PermAction, t?: { createdBy?: string; userId?: string }) => allows(rule(role, o, a), userId, t);
  const claimedByMe = bill.people.some((p) => p.userId === userId);
  const map = <T extends { id: string }, R>(list: T[], fn: (x: T) => R) => Object.fromEntries(list.map((x) => [x.id, fn(x)]));
  const perms: BillPermissions = {
    userId,
    role,
    bill: {
      view: c('bill', 'view'),
      edit: c('bill', 'edit'),
      delete: c('bill', 'delete', { createdBy: bill.ownerId }),
      manageMembers: c('member', 'edit'),
      collector: collectorOf(bill) === userId,
      send: role === 'owner' || (role === 'editor' && !!(bill.sentAt || bill.closedAt)),
    },
    create: { person: c('person', 'create'), receipt: c('receipt', 'create'), item: c('item', 'create'), charge: c('charge', 'create') },
    people: map(bill.people, (p) => ({
      edit: c('person', 'edit', p),
      delete: c('person', 'delete', p),
      claim: c('person', 'claim') && !p.userId && !claimedByMe,
      tip: c('tip', 'edit', p),
    })),
    receipts: map(bill.receipts, (r) => ({ edit: c('receipt', 'edit', r), delete: c('receipt', 'delete', r) })),
    items: map(bill.items, (i) => ({ edit: c('item', 'edit', i), delete: c('item', 'delete', i), share: c('share', 'edit') })),
    charges: map(bill.charges, (x) => ({ edit: c('charge', 'edit', x), delete: c('charge', 'delete', x) })),
    denied: DENIED,
  };
  return bill.closedAt ? lockPermissions(perms) : perms;
}

export interface Violation {
  object: PermObject;
  action: PermAction;
  id?: string;
  message: string;
}

export interface ChangeResult {
  /** The bill to store: server-owned fields restored, new objects stamped with createdBy. */
  bill: Bill;
  violations: Violation[];
}

/** JSON with the keys in one order: Postgres (jsonb) gives a stored bill back with its keys rearranged. */
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const same = (a: unknown, b: unknown) => canon(a) === canon(b);
export { same as sameData };
const strip = <T extends object>(o: T, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/**
 * Check a full-bill update sent by a client against the matrix.
 * `prev` is the stored bill (null when the client creates it — the user becomes the owner).
 */
export function authorizeChange(prev: Bill | null, next: Bill, userId: string): ChangeResult {
  const violations: Violation[] = [];
  if (!prev) {
    const stamp = <T extends { createdBy?: string }>(x: T): T => ({ ...x, createdBy: userId });
    const bill: Bill = {
      ...next,
      closedAt: undefined,
      ownerId: userId,
      members: {},
      people: next.people.map((p) => ({ ...stamp(p), userId: p.userId === userId ? userId : undefined })),
      receipts: next.receipts.map(stamp),
      items: next.items.map(stamp),
      charges: next.charges.map(stamp),
    };
    // A brand-new bill may only claim the creator, and only once.
    let claimed = false;
    bill.people = bill.people.map((p) => {
      if (p.userId && claimed) return { ...p, userId: undefined };
      if (p.userId) claimed = true;
      return p;
    });
    return { bill, violations };
  }

  const role = roleOf(prev, userId);
  const deny = (object: PermObject, action: PermAction, message: string, id?: string) => violations.push({ object, action, id, message });
  if (!role) {
    deny('bill', 'edit', 'คุณไม่ได้อยู่ในบิลนี้');
    return { bill: prev, violations };
  }
  const ok = (o: PermObject, a: PermAction, t?: { createdBy?: string; userId?: string }) => allows(rule(role, o, a), userId, t);

  // Closed: the same bill coming in again is fine (phones send their copy), any change is not.
  if (prev.closedAt) {
    const body = (b: Bill) =>
      [b.title, b.restaurant, b.date, b.splitMode, b.matchStatedTotal, b.currency ?? null, b.payerId ?? null, b.closedAt ?? null, b.sentAt ?? null, b.paidAt ?? {}, b.tipBy ?? {}, ...[b.people, b.receipts, b.items, b.charges].map((l) => (l as object[]).map((x) => strip(x, ['createdBy'])))];
    if (!same(body(prev), body(next))) deny('bill', 'edit', CLOSED);
    return { bill: prev, violations };
  }

  // Bill-level fields
  const billKeys = ['title', 'restaurant', 'date', 'splitMode', 'matchStatedTotal', 'currency', 'payerId'] as const;
  if (billKeys.some((k) => !same(prev[k], next[k])) && !ok('bill', 'edit')) deny('bill', 'edit', 'แก้ข้อมูลบิลได้เฉพาะเจ้าของบิล');

  // Collections: create / edit / delete per object, keeping createdBy from the stored copy.
  function diff<T extends { id: string; createdBy?: string }>(
    object: PermObject,
    before: T[],
    after: T[],
    ignore: string[],
    extra?: (old: T, now: T) => void,
  ): T[] {
    const old = new Map(before.map((x) => [x.id, x]));
    const now = new Map(after.map((x) => [x.id, x]));
    const out: T[] = [];
    const joined: T[] = [];
    for (const x of before) {
      if (now.has(x.id) || ok(object, 'delete', x)) continue;
      // Someone who joined by themselves after this phone last read the bill: its copy is old, it isn't removing them.
      if (object === 'person' && (x as unknown as Person).userId && x.createdBy === (x as unknown as Person).userId) joined.push(x);
      else deny(object, 'delete', `ลบ${OBJECT_LABEL[object]}ได้เฉพาะคนที่สร้าง`, x.id);
    }
    for (const x of after) {
      const o = old.get(x.id);
      if (!o) {
        if (!ok(object, 'create')) deny(object, 'create', `คุณเพิ่ม${OBJECT_LABEL[object]}ไม่ได้`, x.id);
        out.push({ ...x, createdBy: userId });
        continue;
      }
      const merged = { ...x, createdBy: o.createdBy };
      if (!same(strip(o, ['createdBy', ...ignore]), strip(merged, ['createdBy', ...ignore])) && !ok(object, 'edit', o)) {
        deny(object, 'edit', `แก้${OBJECT_LABEL[object]}นี้ไม่ได้`, x.id);
      }
      extra?.(o, merged);
      out.push(merged);
    }
    return [...out, ...joined];
  }

  const items = diff<BillItem>('item', prev.items, next.items, ['shares', 'uncertain'], (o, n) => {
    if (!same(o.shares, n.shares) && !ok('share', 'edit')) deny('share', 'edit', 'คุณแก้ว่าใครหารอะไรไม่ได้', n.id);
  });
  const receipts = diff<Receipt>('receipt', prev.receipts, next.receipts, []);
  const charges = diff<Charge>('charge', prev.charges, next.charges, []);

  // People: userId may only be set to yourself (claim) on an unclaimed person, and never removed from someone else.
  const claimedBefore = prev.people.find((p) => p.userId === userId);
  const people = diff<Person>('person', prev.people, next.people, ['userId'], (o, n) => {
    if (o.userId === n.userId) return;
    if (o.userId && o.userId !== userId) {
      // no user at all = a copy from before they joined; another user = trying to take their place
      if (n.userId) deny('person', 'claim', 'คนนี้ถูกจับคู่กับผู้ใช้อื่นแล้ว', n.id);
      n.userId = o.userId;
    } else if (!o.userId && n.userId) {
      if (n.userId !== userId || claimedBefore || !ok('person', 'claim')) {
        deny('person', 'claim', 'เลือก "นี่คือฉัน" ได้แค่ตัวเองคนเดียว', n.id);
        n.userId = undefined;
      }
    } // un-claiming yourself is allowed
  }).map((p) => (prev.people.some((o) => o.id === p.id) ? p : { ...p, userId: undefined }));

  // Tip: each person decides their own round-up.
  const tipIds = new Set([...Object.keys(prev.tipBy ?? {}), ...Object.keys(next.tipBy ?? {})]);
  for (const pid of tipIds) {
    if ((prev.tipBy ?? {})[pid] === (next.tipBy ?? {})[pid]) continue;
    const person = prev.people.find((p) => p.id === pid) ?? people.find((p) => p.id === pid);
    if (!ok('tip', 'edit', person)) deny('tip', 'edit', 'การปัดเศษให้นังหนู เจ้าตัวต้องกดเอง', pid);
  }

  // Money: only the collector marks it. Others may send an older copy, so theirs is replaced instead of refused.
  const collects = collectorOf(prev) === userId;
  const money = {
    paidAt: collects ? next.paidAt : prev.paidAt,
    // the creator decides when the split is final and the amounts go out
    sentAt: role === 'owner' ? next.sentAt : prev.sentAt,
    closedAt: undefined as string | undefined,
  };
  if (next.closedAt) {
    const whole = { ...next, ...money, ownerId: prev.ownerId, people };
    if (!collects) deny('bill', 'edit', 'คนออกเงินเท่านั้นที่ปิดบิลได้');
    else if (billProgress(whole, payerOf(whole, prev.ownerId)).stage !== 'done') deny('bill', 'edit', 'ยังมีคนที่ยังไม่ได้ยืนยันว่าเงินเข้า ปิดบิลไม่ได้');
    else money.closedAt = next.closedAt;
  }

  if (violations.length) return { bill: prev, violations };
  return {
    bill: { ...next, ...money, ownerId: prev.ownerId, members: prev.members ?? {}, createdAt: prev.createdAt, people, receipts, items, charges },
    violations,
  };
}

/** Owner-only: set or remove a member's role. */
export function setMemberRole(bill: Bill, actor: string, member: string, role: MemberRole | null): ChangeResult {
  if (!can(bill, actor, 'member', 'edit')) return { bill, violations: [{ object: 'member', action: 'edit', message: 'จัดการสมาชิกได้เฉพาะเจ้าของบิล' }] };
  if (member === bill.ownerId) return { bill, violations: [{ object: 'member', action: 'edit', message: 'เปลี่ยนสิทธิ์เจ้าของบิลไม่ได้' }] };
  const members = { ...(bill.members ?? {}) };
  if (role) members[member] = role;
  else delete members[member];
  if (role || bill.closedAt) return { bill: { ...bill, members }, violations: [] };
  // Out of the bill: a person they added for themselves goes too, unless money already depends on it. Else the name is free again.
  const used = (id: string) => bill.payerId === id || !!bill.paidAt?.[id] || bill.items.some((i) => (i.shares[id] ?? 0) > 0);
  const people = bill.people.filter((p) => !(p.userId === member && p.createdBy === member && !used(p.id))).map((p) => (p.userId === member ? { ...p, userId: undefined } : p));
  return { bill: { ...bill, members, people }, violations: [] };
}
