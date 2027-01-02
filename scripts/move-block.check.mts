// pnpm tsx scripts/move-block.check.mts — runs copyBlockToNote against a throwaway in-memory sync server.
import assert from "node:assert";
import { createRequire } from "node:module";
import { WebSocket } from "ws";
import { copyBlockToNote, FRAGMENT, linkNotes } from "../src/lib/move-block";

// require(), so this script and move-block share one copy of Yjs
const require = createRequire(import.meta.url);
const { Server } = require("@hocuspocus/server") as typeof import("@hocuspocus/server");
const Y = require("yjs") as typeof import("yjs");
Object.assign(globalThis, { WebSocket }); // Node 20 has none built in

const server = new Server({ port: 45678, quiet: true, async onAuthenticate({ documentName, connectionConfig }) { if (documentName === "locked") connectionConfig.readOnly = true; } });
await server.listen();

const src = new Y.Doc(), from = src.getXmlFragment(FRAGMENT);
const block = new Y.XmlElement("blockContainer"), para = new Y.XmlElement("paragraph"), text = new Y.XmlText();
block.setAttribute("id", "b1");
const group = new Y.XmlElement("blockGroup");
from.push([group]); group.push([block]); block.push([para]); para.push([text]);
text.insert(0, "bold and plain"); text.format(0, 4, { bold: {} });

await copyBlockToNote(from, "b1", "ws://127.0.0.1:45678", "target");
const got = server.hocuspocus.documents.get("target")?.getXmlFragment(FRAGMENT).toString();
assert.equal(got, '<blockgroup><blockcontainer id="b1"><paragraph><bold>bold</bold> and plain</paragraph></blockcontainer></blockgroup>');

await assert.rejects(copyBlockToNote(from, "b1", "ws://127.0.0.1:45678", "locked", 1500), /Nothing was moved/);
await assert.rejects(copyBlockToNote(from, "missing", "ws://127.0.0.1:45678", "target"), /no longer exists/);

await linkNotes("ws://127.0.0.1:45678", "linked", { id: "n1", name: "Other" });
assert.match(server.hocuspocus.documents.get("linked")!.getXmlFragment(FRAGMENT).toString(), /<paragraph><wikilink target="n1" title="Other">|<paragraph><wikilink title="Other" target="n1">/);

console.log("ok");
await server.destroy();
process.exit(0);
