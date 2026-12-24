/**
 * One publish at a time per shop. A publish reads the sections and then writes the whole
 * metafield, so two at once could finish in the wrong order and leave the older copy on the
 * store. A second request for a job that is still waiting joins it: that run reads the
 * database after both were saved. A job must not call `inTurn` for its own shop: it would wait
 * for itself.
 */
const last = new Map<string, Promise<unknown>>();
const waiting = new Map<string, Promise<unknown>>();
/** A publish that hangs doesn't hold the next one longer than this. */
const MAX_WAIT = 60_000;

const settled = (job: Promise<unknown>) => {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, MAX_WAIT);
  });
  return Promise.race([job.then(() => {}, () => {}), limit]).finally(() => clearTimeout(timer));
};

export function inTurn<T>(shopId: string, job: string, run: () => Promise<T>): Promise<T> {
  const key = `${shopId}|${job}`;
  const joined = waiting.get(key);
  if (joined) return joined as Promise<T>;
  const before = last.get(shopId);
  if (!before) return track(shopId, run());
  const mine = settled(before).then(() => {
    waiting.delete(key);
    return run();
  });
  waiting.set(key, mine);
  return track(shopId, mine);
}

function track<T>(shopId: string, job: Promise<T>): Promise<T> {
  last.set(shopId, job);
  const done = () => {
    if (last.get(shopId) === job) last.delete(shopId);
  };
  job.then(done, done);
  return job;
}
