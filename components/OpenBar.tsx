import OpenBarView from "@/components/OpenBarView";
import { opening } from "@/lib/opening";

/** Bjælken øverst på alle sider, mens åbningen er i gang (lib/opening.ts): vi er åbne og søger de første sælgere og købere. */
export default async function OpenBar() {
  const open = await opening();
  return open ? <OpenBarView day={open.day} /> : null;
}
