/**
 * กด "เรียบร้อย" ในหน้าใครมาบ้างแล้ว ต้องถามเรื่องแก๊งไหม ถามครั้งเดียวต่อกลุ่ม
 * - ตรงกับแก๊งที่มี หรือมาไม่ครบแก๊ง: ไม่ถาม (แก๊งเดิมไม่เปลี่ยน)
 * - แก๊งที่มี + คนใหม่: ถามว่าเพิ่มคนใหม่เข้าแก๊งไหม
 * - กลุ่มใหม่ 3 คนขึ้นไป: ถามว่าจำไว้เป็นแก๊งไหม
 * ไม่นับตัวเรา เพราะเราอยู่ในทุกบิลอยู่แล้ว
 */
import type { Gang } from './store';

export type GangAsk = { key: string } & ({ kind: 'new' } | { kind: 'add'; gang: Gang; newcomers: string[] });

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

export function gangAsk(people: string[], me: string, gangs: Gang[], asked: string[], usedGang?: string | null): GangAsk | null {
  const others = (names: string[]) => [...new Set(names.map(norm))].filter((n) => n && n !== norm(me));
  const here = others(people);
  const lists = gangs.map((gang) => ({ gang, members: others(gang.members) }));
  if (lists.some(({ members }) => here.every((n) => members.includes(n)))) return null;

  const once = (key: string, ask: { kind: 'new' } | { kind: 'add'; gang: Gang; newcomers: string[] }): GangAsk | null => (asked.includes(key) ? null : { ...ask, key });
  // the gang tapped on this visit, else the biggest one that is here in full
  const base =
    lists.find(({ gang }) => gang.id === usedGang) ??
    lists.filter(({ members }) => members.length && members.every((n) => here.includes(n))).sort((a, b) => b.members.length - a.members.length)[0];
  if (base && base.members.some((n) => here.includes(n))) {
    const newcomers = here.filter((n) => !base.members.includes(n));
    return once(`${base.gang.id}+${[...newcomers].sort().join('|')}`, { kind: 'add', gang: base.gang, newcomers });
  }
  return here.length >= 2 ? once([...here].sort().join('|'), { kind: 'new' }) : null;
}
