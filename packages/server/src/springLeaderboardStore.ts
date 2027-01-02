import type { Pool } from 'pg';
import type { SpringLeaderboardEntry } from '@mmo/shared';
import type { Queryable } from './characters';

/** 读取指定农历年的驱年榜，按贡献从高到低返回前 20 名。 */
export async function loadSpringLeaderboard(db: Queryable, year: number): Promise<SpringLeaderboardEntry[]> {
  if (!Number.isSafeInteger(year) || year <= 0) return [];
  const result = await db.query(
    'SELECT character_id, name, score FROM spring_leaderboard WHERE year = $1 ORDER BY score DESC, name ASC LIMIT 20',
    [year],
  );
  const entries: SpringLeaderboardEntry[] = [];
  for (const row of result.rows) {
    const characterId = row.character_id;
    const name = row.name;
    const score = row.score;
    if (typeof characterId !== 'number' || !Number.isSafeInteger(characterId) || characterId <= 0 ||
      typeof name !== 'string' || typeof score !== 'number' || !Number.isSafeInteger(score) || score <= 0) continue;
    entries.push({ characterId, name: name.slice(0, 40), score });
  }
  return entries;
}

/** 驱年榜变化时串行写回；只保留最新一份快照，避免高并发结算排队写库。 */
export class SpringLeaderboardWriter {
  private pending: { year: number; entries: readonly SpringLeaderboardEntry[] } | null = null;
  private active: Promise<void> | null = null;

  constructor(private readonly pool: Pool) {}

  enqueue(year: number, entries: readonly SpringLeaderboardEntry[]): void {
    this.pending = { year, entries: entries.slice(0, 20) };
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.active) return;
    this.active = (async () => {
      while (this.pending) {
        const next = this.pending;
        this.pending = null;
        let client;
        try {
          client = await this.pool.connect();
          await client.query('BEGIN');
          await client.query('DELETE FROM spring_leaderboard WHERE year = $1', [next.year]);
          for (const entry of next.entries) {
            await client.query(
              'INSERT INTO spring_leaderboard(year, character_id, name, score, updated_at) VALUES ($1, $2, $3, $4, now())',
              [next.year, entry.characterId, entry.name.slice(0, 40), Math.max(0, Math.round(entry.score))],
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client?.query('ROLLBACK').catch(() => {});
          console.error(`[spring] 保存驱年榜失败：${err instanceof Error ? err.message : String(err)}`);
        } finally {
          client?.release();
        }
      }
    })();
    try { await this.active; } finally { this.active = null; }
  }

  async flush(): Promise<void> {
    if (this.active) await this.active;
    if (this.pending) await this.pump();
  }
}
