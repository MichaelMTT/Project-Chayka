import * as ui from "../../src/renderer/sim/ui/store.ts";
import * as db from "../../src/renderer/sim/franchise/storage.mts";
import { issueInvitation } from "../../src/renderer/sim/franchise/jobTransfer.mts";
import { acceptInvitation } from "../../src/renderer/sim/franchise/season.mts";
Object.assign(window, { ui, db, issueInvitation, acceptInvitation });
