import { parentPort, workerData } from 'node:worker_threads';
import { Pathfinder } from '@mmo/shared';
import type { PathObstacleOverlay, PathOverlayCell } from '@mmo/shared';
import type { PathJob } from './compute';
import { SnapshotPlanner } from './snapshots';
import { unpackFrame, type PackedFrame } from './syncFrame';

const port = parentPort!;

class SparsePathOverlay implements PathObstacleOverlay {
  private readonly movementCells = new Map<number, boolean>();
  private readonly sightCells = new Map<number, boolean>();
  constructor(private readonly size: number) {}

  apply(cells: readonly PathOverlayCell[], reset: boolean): void {
    if (reset) { this.movementCells.clear(); this.sightCells.clear(); }
    for (const cell of cells) {
      if (cell.movement === 2) this.movementCells.set(cell.index, false);
      else if (cell.movement === 1) this.movementCells.set(cell.index, true);
      else this.movementCells.delete(cell.index);
      if (cell.sight === 2) this.sightCells.set(cell.index, false);
      else if (cell.sight === 1) this.sightCells.set(cell.index, true);
      else this.sightCells.delete(cell.index);
    }
  }

  movement(cx: number, cz: number): boolean | undefined {
    return this.movementCells.get(cz * this.size + cx);
  }

  sight(cx: number, cz: number): boolean | undefined {
    return this.sightCells.get(cz * this.size + cx);
  }
}

if (workerData.role === 'path') {
  const overlay = new SparsePathOverlay(workerData.map.size);
  const finder = new Pathfinder(workerData.map, overlay);
  port.on('message', (message: { type: 'paths'; jobs: PathJob[] } | { type: 'overlayFull' | 'overlayPatch'; cells: PathOverlayCell[] }) => {
    if ('cells' in message) {
      overlay.apply(message.cells, message.type === 'overlayFull');
      return;
    }
    const start = performance.now();
    const paths = message.jobs.map(job => ({
      ...job, path: finder.findPath(job.from.x, job.from.z, job.to.x, job.to.z),
    }));
    port.postMessage({ paths, elapsed: performance.now() - start });
  });
} else {
  const planner = new SnapshotPlanner();
  port.on('message', (input: PackedFrame) => {
    const start = performance.now();
    const batch = planner.build(unpackFrame(input, workerData.shard, workerData.count, workerData.stride));
    port.postMessage({ batch, elapsed: performance.now() - start },
      [batch.bytes.buffer as ArrayBuffer, batch.ids.buffer as ArrayBuffer]);
  });
}
