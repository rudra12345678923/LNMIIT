import "server-only";
import { cache } from "react";
import { readBundle } from "./okf/read";
import { onlySamples, seedCifs } from "./okf/seed";

/** Everything the browser needs: CIFs rebuilt from the bundle + the graph. */
export const loadKnowledge = cache(async () => {
  let { graph, state } = await readBundle();
  // First run on a fresh copy (or a copy still holding the old sample CIFs):
  // build the bundle from the real CIFs in data/cifs.
  if (!graph.nodes.length || onlySamples(state)) {
    await seedCifs();
    ({ graph, state } = await readBundle());
  }
  return {
    courses: state.courses.map((c) => c.cif),
    classrooms: state.classrooms.map((c) => ({ id: c.id, name: c.name, courses: c.courses })),
    graph,
  };
});
export type Knowledge = Awaited<ReturnType<typeof loadKnowledge>>;
