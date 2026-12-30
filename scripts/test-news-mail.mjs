// 登録・受付メール・停止・送り直しを、手元の仮のデータベースで試す。実際のメールは送らない。
// 使い方: node scripts/test-news-mail.mjs
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const stub = {
  name: "stub",
  setup(b) {
    b.onResolve({ filter: /^vinext\// }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export default {fetch(){return new Response('')}};export const handleImageOptimization=()=>{},DEFAULT_DEVICE_SIZES=[],DEFAULT_IMAGE_SIZES=[];",
    }));
  },
};
const load = async (entry) => {
  const r = await build({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "neutral", plugins: [stub] });
  return import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));
};
const worker = (await load("worker/index.ts")).default;
const { newsRecipientsSql } = await load("worker/news-mail.ts");

const sql = new DatabaseSync(":memory:");
const prepare = (q, args = []) => ({
  bind: (...v) => prepare(q, v),
  run: async () => sql.prepare(q).run(...args),
  first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }),
});
const DB = { prepare: (q) => prepare(q), batch: async (list) => { for (const s of list) await s.run(); } };
const env = { DB, RESEND_API_KEY: "test", SUBSCRIBE_NOTIFY_EMAIL: "owner@example.com" };

let sent = [];
let fail = false;
globalThis.fetch = async (_url, init) => {
  const m = JSON.parse(init.body);
  if (fail && m.to[0] !== "owner@example.com") return new Response("down", { status: 500 });
  sent.push(m);
  return Response.json({ id: "x" });
};
const toReader = (a) => sent.filter((m) => m.to[0] === a);
const post = (body) =>
  worker.fetch(new Request("https://x/api/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env, {});
const cron = async () => { const w = []; await worker.scheduled({}, env, { waitUntil: (p) => w.push(p) }); await Promise.all(w); };
const unsub = (token, method) => worker.fetch(new Request(`https://x/api/unsubscribe?t=${token}`, { method }), env, {});
const token = (e) => sql.prepare("SELECT token FROM news_subscribers WHERE email=?").get(e).token;
const recipients = () => sql.prepare(newsRecipientsSql).all().map((r) => r.email).sort();

// 1. 新しい登録：受付の1通だけ。8通の列には入らない。もう一度押しても増えない。
assert.equal((await post({ email: "A@example.com", kind: "news", source: "article-next-mail", page: "/" })).status, 200);
await post({ email: "a@example.com", kind: "news" });
await cron();
assert.equal(toReader("a@example.com").length, 1);
const mail = toReader("a@example.com")[0];
assert.ok(mail.html.includes(token("a@example.com")) && mail.text.includes("配信を停止する") && mail.headers["List-Unsubscribe"].includes(token("a@example.com")));
assert.equal(sql.prepare("SELECT COUNT(*) n FROM step_mail_queue").get().n, 0);

// 2. 前の版の画面から届いた登録も、8通には入らない。変な種類は断る。
await post({ email: "old@example.com", kind: "content" });
assert.equal(toReader("old@example.com").length, 1);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM step_mail_queue").get().n, 0);
assert.equal((await post({ email: "z@example.com", kind: "toString" })).status, 400);

// 3. 停止：開いただけでは止まらず、押すと止まる。もう一度登録すると受付が届く。
assert.equal((await unsub(token("a@example.com"), "GET")).status, 200);
assert.ok(recipients().includes("a@example.com"));
assert.equal((await unsub(token("a@example.com"), "POST")).status, 200);
assert.ok(!recipients().includes("a@example.com"));
assert.equal(sql.prepare("SELECT status FROM subscriptions WHERE email='a@example.com'").get().status, "unsubscribed");
await post({ email: "a@example.com", kind: "news" });
assert.equal(toReader("a@example.com").length, 2);

// 4. 前からの登録者：8通の続きは今までどおり届く。途中の人はお知らせの宛先に入らず、終えた人は入る。
const add = sql.prepare("INSERT INTO step_mail_queue (email_hash,email,token,next_step,next_at,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'','')");
add.run("h1", "mid@example.com", "aa11", 3, "2020-01-01", "active");
add.run("h2", "done@example.com", "bb22", 9, "2020-01-01", "done");
await cron();
assert.equal(toReader("mid@example.com").length, 1);
assert.equal(sql.prepare("SELECT next_step n FROM step_mail_queue WHERE email_hash='h1'").get().n, 4);
assert.deepEqual(recipients(), ["a@example.com", "done@example.com", "old@example.com"]);
await unsub("bb22", "POST");
await unsub("aa11", "POST");
await cron();
assert.equal(toReader("mid@example.com").length, 1);
assert.deepEqual(recipients(), ["a@example.com", "old@example.com"]);

// 4b. 送る順番を待つ間に停止した人には送らず、停止のまま残る。
add.run("h3", "first@example.com", "cc33", 3, "2020-01-01", "active");
add.run("h4", "stopped@example.com", "dd44", 3, "2020-01-02", "active");
const run = cron();
await new Promise((r) => setTimeout(r, 200));
await unsub("dd44", "POST");
await run;
assert.equal(toReader("first@example.com").length, 1);
assert.equal(toReader("stopped@example.com").length, 0);
assert.equal(sql.prepare("SELECT status FROM step_mail_queue WHERE email_hash='h4'").get().status, "unsubscribed");

// 4c. 8通を止めてから登録し直した人は、前のメールのリンクからでも止められる。
sql.prepare("UPDATE step_mail_queue SET email_hash=(SELECT email_hash FROM news_subscribers WHERE email='old@example.com') WHERE token='aa11'").run();
assert.ok((await (await unsub("aa11", "GET")).text()).includes("配信を停止しますか"));
await unsub("aa11", "POST");
assert.ok(!recipients().includes("old@example.com"));
assert.ok((await (await unsub("aa11", "GET")).text()).includes("停止済み"));

// 5. 受付メールの送信に失敗したら、次の回に送り直す。
fail = true;
await post({ email: "retry@example.com", kind: "news" });
fail = false;
sql.prepare("UPDATE news_subscribers SET updated_at='2020-01-01' WHERE email='retry@example.com'").run();
await cron();
await cron();
assert.equal(toReader("retry@example.com").length, 1);
assert.equal((await unsub("deadbeef", "GET")).status, 404);
console.log("登録と停止の試験：全部合格");
