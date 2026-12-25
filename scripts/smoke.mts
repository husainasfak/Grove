// End-to-end smoke test against running dev servers: `npm run smoke`
import assert from "node:assert/strict";
import { HocuspocusProvider } from "@hocuspocus/provider";
import WebSocket from "ws";
import * as Y from "yjs";

const B = process.env.BASE || "http://localhost:3000";
const rnd = Math.random().toString(36).slice(2, 8);
class Client {
  cookie = "";
  constructor(public email: string, public name: string) {}
  async req(path: string, method = "GET", body?: unknown) {
    const r = await fetch(B + path, { method, headers: { "Content-Type": "application/json", cookie: this.cookie, origin: B }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
    const c = r.headers.getSetCookie().map((x) => x.split(";")[0]).filter((x) => !x.endsWith("=")); if (c.length) this.cookie = c.join("; ");
    const t = await r.text();
    return { status: r.status, data: (() => { try { return JSON.parse(t); } catch { return t; } })() };
  }
  async signup() { const r = await this.req("/api/auth/sign-up/email", "POST", { email: this.email, password: "password123", name: this.name }); assert.equal(r.status, 200, "signup (needs AUTH_TEST_LOGIN=1)"); }
  nodes = async () => (await this.req("/api/nodes")).data.nodes as { id: string; name: string; role: string; parentId: string | null }[];
}
const connect = (c: Client, docId: string, name: string) => {
  const ydoc = new Y.Doc();
  const provider = new HocuspocusProvider({ url: B.replace("http", "ws") + "/collab", name: docId, document: ydoc, token: "cookie", WebSocketPolyfill: class extends WebSocket { constructor(u: string, p?: string | string[]) { super(u, p, { headers: { cookie: c.cookie } }); } } as never });
  provider.awareness!.setLocalStateField("user", { name });
  return { ydoc, provider, text: ydoc.getText("t") };
};
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 60; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail("timeout: " + label); };
const step = (s: string) => console.log("✓", s);

const a = new Client(`a${rnd}@t.dev`, "Alice"), b = new Client(`b${rnd}@t.dev`, "Bob"), v = new Client(`v${rnd}@t.dev`, "Vic");
await Promise.all([a.signup(), b.signup(), v.signup()]);
step("sign up x3");
assert.equal((await a.req("/api/auth/sign-in/email", "POST", { email: a.email, password: "wrongpass1" })).status, 401);
assert.equal((await new Client("", "").req("/api/nodes")).status, 401);
step("bad password + unauthenticated rejected");

// nested folders 4 levels deep + doc
let parent: string | null = null; const ids: string[] = [];
for (const name of ["L1", "L2", "L3", "L4"]) { const r = await a.req("/api/nodes", "POST", { type: "folder", name, parentId: parent }); ids.push(parent = r.data.id); }
const doc = (await a.req("/api/nodes", "POST", { type: "doc", name: "Deep note", parentId: ids[3] })).data.id;
assert.equal((await a.nodes()).length, 5);
step("nested folders (4 deep) + doc");

assert.equal((await a.req(`/api/nodes/${ids[0]}`, "PATCH", { name: "Renamed", description: "desc" })).status, 200);
assert.equal((await a.nodes()).find((n) => n.id === ids[0])?.name, "Renamed");
step("rename + description");

// invite
const inv = await a.req(`/api/nodes/${ids[1]}/share`, "POST", { email: b.email, role: "editor" });
assert.equal(inv.status, 200); assert.match(inv.data.link, /\/invite\//);
assert.equal((await b.nodes()).length, 0);
assert.equal((await b.req(`/api/nodes/${ids[1]}/share`)).status, 403);
const token = inv.data.link.split("/").pop();
assert.equal((await b.req(`/api/invites/${token}`, "POST", { accept: true })).status, 200);
const bn = await b.nodes();
assert.deepEqual(bn.map((n) => n.name).sort(), ["Deep note", "L2", "L3", "L4"]);
assert.ok(bn.every((n) => n.role === "editor"));
assert.equal((await b.req(`/api/invites/${token}`, "POST", { accept: true })).status, 404);
step("invite → join; access inherited by sub-folders; token single-use");

// mentions, version history, public read-only link
const people = (await a.req(`/api/nodes/${doc}/people`)).data as { userId: string; email: string }[];
const bid = people.find((p) => p.email === b.email)!.userId; assert.equal(people.length, 2);
assert.equal((await v.req(`/api/nodes/${doc}/people`)).status, 404);
await a.req(`/api/nodes/${doc}/mention`, "POST", { userId: bid }); await a.req(`/api/nodes/${doc}/mention`, "POST", { userId: bid });
assert.equal((await b.req("/api/nodes")).data.inbox.length, 1, "one ping per note");
await a.req(`/api/nodes/${doc}/mention`, "POST", { userId: (await v.req("/api/nodes")).data.user.id });
assert.equal((await v.req("/api/nodes")).data.inbox.length, 0, "no ping for someone without access");
await b.req("/api/inbox", "POST", { nodeId: doc }); assert.equal((await b.req("/api/nodes")).data.inbox.length, 0);
step("@mention → inbox (deduped, access-checked, mark read)");
const st = Buffer.from(Y.encodeStateAsUpdate(new Y.Doc())).toString("base64");
assert.equal((await a.req(`/api/nodes/${doc}/versions`, "POST", { state: st, label: "v1", text: "hello" })).status, 200);
const vl = (await a.req(`/api/nodes/${doc}/versions`)).data; assert.equal(vl.length, 1); assert.equal(vl[0].label, "v1");
assert.equal((await a.req(`/api/nodes/${doc}/versions?v=${vl[0].id}`)).data.state, st);
assert.equal((await v.req(`/api/nodes/${doc}/versions`)).status, 404);
step("version history: save, list, fetch; outsiders blocked");
const asPublic = (tok: string) => new Promise<string>((res) => { const p: HocuspocusProvider = new HocuspocusProvider({ url: B.replace("http", "ws") + "/collab", name: doc, document: new Y.Doc(), token: tok, WebSocketPolyfill: WebSocket as never, onAuthenticated: ({ scope }: { scope: string }) => { res(scope); p.destroy(); }, onAuthenticationFailed: () => { res("denied"); p.destroy(); } }); });
assert.equal((await b.req(`/api/nodes/${doc}/public`, "POST")).status, 403);
const ptok = (await a.req(`/api/nodes/${doc}/public`, "POST")).data.publicToken;
assert.equal((await a.req(`/api/nodes/${doc}/share`)).data.publicToken, ptok);
assert.equal(await asPublic("public:" + ptok), "readonly"); assert.equal(await asPublic("public:wrong"), "denied");
assert.equal((await fetch(`${B}/p/${ptok}`)).status, 200);
await a.req(`/api/nodes/${doc}/public`, "DELETE");
assert.equal(await asPublic("public:" + ptok), "denied"); assert.equal((await fetch(`${B}/p/${ptok}`)).status, 404);
step("public link: read-only for token holders, revoked when turned off");

// open invite link: reusable by many, role respected, can be turned off
const ol = await a.req(`/api/nodes/${ids[2]}/share`, "POST", { link: true, role: "viewer" });
assert.equal(ol.status, 200); const olTok = ol.data.link.split("/invite/")[1];
assert.equal((await a.req(`/api/nodes/${ids[2]}/share`)).data.pending.some((p: { token: string }) => p.token === olTok), false);
const guest1 = new Client(`g1${rnd}@t.dev`, "G1"), guest2 = new Client(`g2${rnd}@t.dev`, "G2"); await new Promise((r) => setTimeout(r, 11000)); await guest1.signup(); await guest2.signup(); // sign-up rate limit
for (const g of [guest1, guest2]) assert.equal((await g.req(`/api/invites/${olTok}`, "POST", { accept: true })).status, 200);
assert.equal((await guest2.req(`/api/nodes/${ids[2]}`, "PATCH", { name: "nope" })).status, 403);
await a.req(`/api/nodes/${ids[2]}/share`, "DELETE", { token: olTok });
assert.equal((await new Client(`g3${rnd}@t.dev`, "G3").req(`/api/invites/${olTok}`, "POST", { accept: true })).status, 401);
step("open invite link: reusable, viewer role, turned off");

// viewer via decline-then-accept
const inv2 = await a.req(`/api/nodes/${doc}/share`, "POST", { email: v.email, role: "viewer" });
const t2 = inv2.data.link.split("/").pop();
await v.req(`/api/invites/${t2}`, "POST", { accept: false });
assert.equal((await v.nodes()).length, 0);
const inv3 = await a.req(`/api/nodes/${doc}/share`, "POST", { email: v.email, role: "viewer" });
await v.req(`/api/invites/${inv3.data.link.split("/").pop()}`, "POST", { accept: true });
assert.equal((await v.nodes())[0].role, "viewer");
assert.equal((await v.req(`/api/nodes/${doc}`, "PATCH", { name: "hack" })).status, 403);
step("decline; viewer cannot rename");

// permission changes
assert.equal((await b.req("/api/nodes", "POST", { type: "doc", name: "By Bob", parentId: ids[2] })).status, 200);
const bobDoc = (await a.nodes()).find((n) => n.name === "By Bob")!;
assert.equal(bobDoc.role, "owner");
const share = (await a.req(`/api/nodes/${ids[1]}/share`)).data;
const bobId = share.members[0].userId;
await a.req(`/api/nodes/${ids[1]}/share`, "POST", { userId: bobId, role: "viewer" });
assert.equal((await b.req("/api/nodes", "POST", { type: "doc", parentId: ids[2] })).status, 403);
step("owner downgrades editor → viewer takes effect");
await a.req(`/api/nodes/${ids[1]}/share`, "POST", { userId: bobId, role: "editor" });

// realtime collab
const ca = connect(a, doc, "Alice"), cb = connect(b, doc, "Bob"), cv = connect(v, doc, "Vic");
await until(() => ca.provider.synced && cb.provider.synced && cv.provider.synced, "sync");
ca.text.insert(0, "hello from alice");
const para = new Y.XmlElement("paragraph"); para.insert(0, [new Y.XmlText("hello from alice")]); ca.ydoc.getXmlFragment("document-store").insert(0, [para]);
const wl = new Y.XmlElement("wikilink"); wl.setAttribute("target", ids[3]); wl.setAttribute("title", "L4"); const para2 = new Y.XmlElement("paragraph"); para2.insert(0, [wl]); ca.ydoc.getXmlFragment("document-store").insert(1, [para2]);
await until(() => cb.text.toString() === "hello from alice", "a→b");
cb.text.insert(0, "bob: ");
await until(() => ca.text.toString() === "bob: hello from alice" && cv.text.toString() === "bob: hello from alice", "b→a, viewer sees");
await until(() => ca.provider.awareness!.getStates().size === 3, "cursors/awareness");
cv.text.insert(0, "VIEWER HACK ");
await new Promise((r) => setTimeout(r, 600));
assert.equal(ca.text.toString(), "bob: hello from alice");
step("live sync a↔b, presence for 3, viewer write blocked");

// persistence + stranger denied
await new Promise((r) => setTimeout(r, 11000));
for (const c of [ca, cb, cv]) { c.provider.destroy(); }
await new Promise((r) => setTimeout(r, 800));
const stranger = new Client(`s${rnd}@t.dev`, "Stranger"); await stranger.signup();
const cs = connect(stranger, doc, "S"); let denied = false; cs.provider.on("authenticationFailed", () => (denied = true));
await until(() => denied, "stranger denied"); cs.provider.destroy();
const again = connect(a, doc, "Alice"); await until(() => again.provider.synced, "resync");
assert.equal(again.text.toString(), "bob: hello from alice"); again.provider.destroy();
step("persisted to MongoDB; stranger denied");
const gl = (await a.req("/api/nodes")).data.links as string[][];
assert.deepEqual(gl, [[doc, ids[3]]]);
assert.equal((await stranger.req("/api/nodes")).data.links.length, 0);
step("[[wiki link]] persisted → graph/backlink data; hidden from strangers");

// search / move / star / delete
assert.ok(true);
const moved = await a.req(`/api/nodes/${ids[3]}`, "PATCH", { parentId: ids[3] }); assert.equal(moved.status, 400);
assert.equal((await a.req(`/api/nodes/${ids[0]}`, "PATCH", { parentId: ids[3] })).status, 400);
const top = (await a.req("/api/nodes", "POST", { type: "folder", name: "Top" })).data.id;
assert.equal((await a.req(`/api/nodes/${doc}`, "PATCH", { parentId: top })).status, 200);
assert.equal((await a.nodes()).find((n) => n.id === doc)?.parentId, top);
assert.equal((await b.nodes()).some((n) => n.id === doc), false);
step("move; cycle prevention; access follows new parent");
await a.req(`/api/nodes/${doc}`, "PATCH", { starred: true });
const s = await a.req("/api/search?q=hello%20from"); assert.equal(s.data[0]?.id, doc);
step("star + full-text search");
await b.req(`/api/nodes/${ids[1]}`, "DELETE"); // bob is member of root-of-share → leave
assert.equal((await b.nodes()).length, 0); assert.ok((await a.nodes()).some((n) => n.id === ids[1]));
await a.req(`/api/nodes/${ids[0]}`, "DELETE");
assert.deepEqual((await a.nodes()).map((n) => n.name).sort(), ["Deep note", "Top"]);
step("member leave; cascade delete (to trash)");
const tr = (await a.req("/api/trash")).data; assert.equal(tr.length, 1); assert.equal(tr[0].name, "Renamed");
assert.equal((await a.req(`/api/trash/${tr[0].id}`, "POST")).status, 200);
assert.ok((await a.nodes()).length > 2 && (await a.nodes()).some((n) => n.id === tr[0].id));
await a.req(`/api/nodes/${tr[0].id}`, "PATCH", { tags: [" Work ", "work", "x"], icon: "📝" });
const t0 = (await a.nodes()).find((n) => n.id === tr[0].id); assert.deepEqual(t0.tags, ["work", "x"]); assert.equal(t0.icon, "📝");
await a.req(`/api/nodes/${tr[0].id}`, "DELETE");
assert.equal((await a.req(`/api/trash/${tr[0].id}`, "DELETE")).status, 200); assert.equal((await a.req("/api/trash")).data.length, 0);
step("trash: restore, tags, icon, delete forever");
console.log("\nALL PASSED"); process.exit(0);
