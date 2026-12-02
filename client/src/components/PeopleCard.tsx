import { useState } from 'react';
import { newPerson, type Bill } from '@bill/shared';
import { Card } from './ui.tsx';

export function PeopleCard({ bill, update }: { bill: Bill; update: (fn: (b: Bill) => Bill) => void }) {
  const [name, setName] = useState('');

  const add = () => {
    const names = name.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const list = names.length ? names : [`คนที่ ${bill.people.length + 1}`];
    update((b) => ({ ...b, people: [...b.people, ...list.map(newPerson)] }));
    setName('');
  };

  const remove = (id: string) => {
    const p = bill.people.find((x) => x.id === id);
    const used = bill.items.some((i) => (i.shares[id] ?? 0) > 0);
    if (used && !confirm(`${p?.name} มีรายการที่กินอยู่ ลบแล้วยอดของรายการนั้นจะถูกหารใหม่ ต้องการลบหรือไม่?`)) return;
    update((b) => ({
      ...b,
      people: b.people.filter((x) => x.id !== id),
      items: b.items.map((i) => {
        const { [id]: _removed, ...rest } = i.shares;
        return { ...i, shares: rest };
      }),
    }));
  };

  const move = (idx: number, dir: -1 | 1) =>
    update((b) => {
      const people = [...b.people];
      const j = idx + dir;
      if (j < 0 || j >= people.length) return b;
      [people[idx], people[j]] = [people[j], people[idx]];
      return { ...b, people };
    });

  return (
    <Card title={`👥 คนหาร (${bill.people.length})`}>
      <ul className="people">
        {bill.people.map((p, idx) => (
          <li key={p.id}>
            <input
              className="person-name"
              value={p.name}
              aria-label={`ชื่อคนที่ ${idx + 1}`}
              onChange={(e) =>
                update((b) => ({ ...b, people: b.people.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))
              }
            />
            <button className="icon" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="เลื่อนขึ้น">↑</button>
            <button className="icon" onClick={() => move(idx, 1)} disabled={idx === bill.people.length - 1} aria-label="เลื่อนลง">↓</button>
            <button className="icon danger" onClick={() => remove(p.id)} aria-label={`ลบ ${p.name}`}>✕</button>
          </li>
        ))}
      </ul>
      <div className="row">
        <input
          value={name}
          placeholder="ชื่อ (ใส่หลายชื่อคั่นด้วย , ได้)"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button onClick={add}>+ เพิ่มคน</button>
      </div>
    </Card>
  );
}
