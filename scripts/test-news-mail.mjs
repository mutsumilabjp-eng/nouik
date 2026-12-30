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
const { runNewsIssues, issueTablesSql } = await load("worker/news-issue.ts");

const sql = new DatabaseSync(":memory:");
const prepare = (q, args = []) => ({
  bind: (...v) => prepare(q, v),
  run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...args).changes) } }),
  first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }),
});
const DB = { prepare: (q) => prepare(q), batch: async (list) => { for (const s of list) await s.run(); } };
const env = { DB, RESEND_API_KEY: "test", SUBSCRIBE_NOTIFY_EMAIL: "owner@example.com" };

for (const s of issueTablesSql) sql.exec(s);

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
// 6. お知らせ：下書きは送らない。OKの後に1人1通だけ。送信に失敗した人だけ送り直す。
const day = new Date("2027-01-01T03:00:00Z"); // 日本時間12時
const later = (min) => new Date(day.getTime() + min * 60000);
await runNewsIssues(env, day);
const issue = (id, status, only = null) =>
  sql.prepare("INSERT INTO news_issues (id,subject,body,link_title,link_url,only_hash,status,created_at,approved_at) VALUES (?,?,?,?,?,?,?,'2027',?)")
    .run(id, `題-${id}`, "一行目\n二行目\n\n<b>三</b>", "記事", "https://nouiki-lab.com/articles/x", only, status, status === "approved" ? "2027-01-01T02:00:00Z" : null);
const got = (id) => sent.filter((m) => m.subject === `題-${id}`).map((m) => m.to[0]).sort();
const state = (id) => sql.prepare("SELECT status FROM news_issues WHERE id=?").get(id).status;
for (const n of ["p", "q", "r"]) await post({ email: `${n}@example.com`, kind: "news" });
const who = recipients();
issue("d1", "draft");
await runNewsIssues(env, day);
assert.deepEqual(got("d1"), []);
issue("i1", "approved");
await runNewsIssues(env, new Date("2027-01-01T15:00:00Z")); // 日本時間0時は送らない
assert.deepEqual(got("i1"), []);
await Promise.all([runNewsIssues(env, day), runNewsIssues(env, day)]); // 同時に2回動いても1通
await runNewsIssues(env, later(60));
assert.deepEqual(got("i1"), who);
assert.equal(state("i1"), "sent");
const sample = sent.find((m) => m.subject === "題-i1");
assert.ok(sample.html.includes("一行目<br>二行目") && sample.html.includes("&lt;b&gt;") && sample.text.includes("配信を停止する"));

issue("i2", "approved");
fail = true;
await runNewsIssues(env, day);
fail = false;
assert.equal(state("i2"), "approved");
await unsub(token("p@example.com"), "POST"); // 送り直しの前に止めた人には送らない
await runNewsIssues(env, later(60));
assert.deepEqual(got("i2"), who.filter((e) => e !== "p@example.com"));
assert.equal(state("i2"), "sent");

const qh = sql.prepare("SELECT email_hash h FROM news_subscribers WHERE email='q@example.com'").get().h;
issue("i3", "approved", qh); // テスト用：1人だけ
await runNewsIssues(env, day);
assert.deepEqual(got("i3"), ["q@example.com"]);
sql.prepare("UPDATE news_subscribers SET created_at='2027-06-01' WHERE email='q@example.com'").run();
issue("i4", "approved"); // OKの後に登録した人には送らない
await runNewsIssues(env, day);
assert.ok(!got("i4").includes("q@example.com") && got("i4").includes("r@example.com"));
const add12 = sql.prepare("INSERT INTO news_subscribers (email_hash,email,token,status,welcomed_at,created_at,updated_at) VALUES (?,?,?,'active','x','2020','2020')");
for (let i = 0; i < 20; i++) add12.run(`k${i}`, `k${i}@example.com`, `ff${i}`);
issue("i5", "approved"); // 8通を超えたら次の回に続く
await runNewsIssues(env, day);
assert.equal(got("i5").length, 8);
assert.equal(state("i5"), "approved");
for (const m of [60, 120, 180]) await runNewsIssues(env, later(m));
assert.equal(got("i5").length, recipients().length - 1);
assert.equal(new Set(got("i5")).size, got("i5").length);
assert.equal(state("i5"), "sent");
issue("i6", "approved", qh); // 3回失敗したら「一部失敗」で終わる
sql.prepare("UPDATE news_subscribers SET created_at='2020' WHERE email='q@example.com'").run();
fail = true;
for (const m of [0, 60, 120, 180]) await runNewsIssues(env, later(m));
fail = false;
assert.equal(state("i6"), "sent_partial");
console.log("登録・停止・お知らせの試験：全部合格");
