// VD-320.04: the codes of plays live 180 days, with everything they point to.
import { type Desk, indiaDay, inWorker } from "../feed/tx";

const BATCH = 5_000;
const OLD = `delete from app.play_marks where ctid = any (array(
  select ctid from app.play_marks where day < $1::date - 180 limit ${BATCH}))`;

/** One batch; true: more are waiting. A busy day leaves millions, and one statement may take 30 seconds. */
export async function forgetMarks(desk: Desk, now: Date): Promise<boolean> {
  const { rowCount } = await inWorker(desk, (c) => c.query(OLD, [indiaDay(now)]));
  return rowCount === BATCH;
}
