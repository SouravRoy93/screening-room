import { useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line,
} from "recharts";
import type { TrackedItem } from "@/types";

interface Props {
  items: TrackedItem[];
}

export function RatingsBarChart({ items }: Props) {
  const data = useMemo(() => {
    const counts = Array.from({ length: 10 }, (_, i) => ({ rating: String(i + 1), count: 0 }));
    items.forEach(it => {
      if (!it.rating) return;
      const idx = Math.round(it.rating) - 1;
      if (idx >= 0 && idx < 10) counts[idx].count++;
    });
    return counts;
  }, [items]);

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke="var(--hair)" vertical={false} />
        <XAxis dataKey="rating" tick={{ fill: "var(--ink-3)", fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "var(--ink-3)", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "var(--hair)", stroke: "var(--hair)" }}
          contentStyle={{ background: "var(--s2)", border: "1px solid var(--hair-2)", borderRadius: 8 }}
          labelStyle={{ color: "var(--ink)" }}
          itemStyle={{ color: "var(--ink-2)" }}
        />
        <Bar dataKey="count" name="Titles" radius={[4, 4, 0, 0]} fill="var(--ink-2)" activeBar={{ fill: "var(--lamp)" }} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function WatchedOverTimeChart({ items }: Props) {
  const data = useMemo(() => {
    const byMonth: Record<string, number> = {};
    items
      .filter(it => it.rated_at || it.updated_at)
      .forEach(it => {
        const d = new Date(it.rated_at || it.updated_at!);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        byMonth[key] = (byMonth[key] || 0) + 1;
      });
    return Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, count]) => ({ month: month.slice(5), count }));
  }, [items]);

  if (data.length < 2) return <p className="text-sm text-muted-foreground text-center py-8">Not enough data yet.</p>;

  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke="var(--hair)" vertical={false} />
        <XAxis dataKey="month" tick={{ fill: "var(--ink-3)", fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "var(--ink-3)", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "var(--hair)", stroke: "var(--hair)" }}
          contentStyle={{ background: "var(--s2)", border: "1px solid var(--hair-2)", borderRadius: 8 }}
          labelStyle={{ color: "var(--ink)" }}
          itemStyle={{ color: "var(--ink-2)" }}
        />
        <Line type="monotone" dataKey="count" name="Titles" stroke="var(--ink-2)" strokeWidth={2} dot={{ fill: "var(--ink-2)", stroke: "none", r: 3 }} activeDot={{ fill: "var(--lamp)", stroke: "none" }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
