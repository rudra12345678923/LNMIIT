// Imports the real LNMIIT CIFs in data/cifs/ into the OKF bundle in knowledge/,
// replacing the old sample courses if they are there.
// Run: npm run seed:okf
import { seedCifs } from "../src/server/okf/seed";
seedCifs().then((c) => console.log(`Wrote ${c.length} concepts.`));
