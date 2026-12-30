// お知らせメールの下書き・確認・送信OK・取り消し。free-site で実行する。
//   node scripts/news.mjs draft <id> <原稿.md>   下書きを入れる（まだ送らない）。同じidの下書きは上書き
//   node scripts/news.mjs show <id>              中身と、今の宛先の人数を見る
//   node scripts/news.mjs approve <id> <照合番号>  ★番号は show に出る。文面が変わると番号も変わり、OKにできない。
//                                                本人が文面を見て「送って」と言った時だけ。次の毎時0分から送る
//   node scripts/news.mjs cancel <id>            取り消す（送信済みの分は戻らない）
//   node scripts/news.mjs list                   一覧と送った数
// 原稿の形：SUBJECT: 件名 / LINK: 記事の題 | https://nouiki-lab.com/... / BODY: の後に本文
// 試す時は draft の最後に --only <メールアドレス> を付けると、その1人だけに送る。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { build } from "esbuild";

const r = await build({ entryPoints: ["worker/news-issue.ts"], bundle: true, write: false, format: "esm", platform: "neutral" });
const { issueTablesSql, issueRecipientsSql, buildIssue } = await import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));

const q = (v) => (v === null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
function d1(sql) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "nouiki-lab", "--remote", "--json", "--command", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: "237635ef19dcf47fc6709fefe53e4c18" },
  });
  return JSON.parse(out);
}
const [cmd, id, file, flag, only] = process.argv.slice(2);
if (cmd !== "list" && !/^[a-z0-9-]{3,60}$/.test(id || "")) throw new Error("id は半角の小文字・数字・ハイフンで3〜60字");
const get = () => {
  const row = d1(`SELECT * FROM news_issues WHERE id=${q(id)}`)[0].results[0];
  if (!row) throw new Error(`${id} はありません`);
  return row;
};
const code = (r) => createHash("sha256").update(JSON.stringify([r.subject, r.body, r.link_title, r.link_url, r.only_hash])).digest("hex").slice(0, 8);
const count = () => d1(`SELECT COUNT(*) AS n FROM (${issueRecipientsSql.replace("?", () => q(id))})`)[0].results[0].n;
const now = new Date().toISOString();

if (cmd === "draft") {
  const m = fs.readFileSync(file, "utf8").match(/^SUBJECT:\s*(.+)\nLINK:\s*(.+?)\s*\|\s*(https:\/\/nouiki-lab\.com\/\S+)\nBODY:\s*\n([\s\S]+)$/);
  if (!m) throw new Error("原稿の形が違います（SUBJECT / LINK / BODY）");
  if (flag && (flag !== "--only" || !only)) throw new Error("--only <メールアドレス> の形で指定");
  const hash = only ? createHash("sha256").update(only.trim().toLowerCase()).digest("hex") : null;
  d1(
    [
      ...issueTablesSql,
      `INSERT INTO news_issues (id, subject, body, link_title, link_url, only_hash, status, created_at)
       VALUES (${[id, m[1].trim(), m[4].trim(), m[2], m[3], hash].map(q).join(", ")}, 'draft', ${q(now)})
       ON CONFLICT(id) DO UPDATE SET subject=excluded.subject, body=excluded.body, link_title=excluded.link_title, link_url=excluded.link_url, only_hash=excluded.only_hash
       WHERE news_issues.status='draft'`,
    ].join(";\n"),
  );
  const row = get();
  if (row.status !== "draft" || row.body !== m[4].trim()) throw new Error(`${id} は ${row.status} なので書き換えていません。別のidを使う`);
  console.log(`下書きを入れました：${id}（まだ送りません）`);
} else if (cmd === "show") {
  const row = get();
  console.log(`状態：${row.status}${row.only_hash ? "（1人だけのテスト）" : ""} ／ 宛先：${count()}人 ／ 照合番号：${code(row)}\n件名：${row.subject}\n\n${buildIssue(row, "0".repeat(48)).text}`);
} else if (cmd === "approve") {
  const row = get();
  if (file !== code(row)) throw new Error("照合番号が違います。show で文面をもう一度確かめる");
  if (row.status === "draft" && !count()) throw new Error("宛先が0人です。送信OKにしませんでした");
  const same = ["subject", "body", "link_title", "link_url", "only_hash"].map((k) => `${k} IS ${q(row[k])}`).join(" AND ");
  const [res] = d1(`UPDATE news_issues SET status='approved', approved_at=${q(now)} WHERE id=${q(id)} AND status='draft' AND ${same}`);
  if (!res.meta.changes) throw new Error(`${id} は ${row.status} です。下書きの時だけOKにできます`);
  console.log(`送信OKにしました：${row.subject}（宛先 ${count()}人。次の毎時0分から、日本時間9〜22時台に送ります）`);
} else if (cmd === "cancel") {
  const [res] = d1(`UPDATE news_issues SET status='canceled' WHERE id=${q(id)} AND status IN ('draft','approved')`);
  console.log(res.meta.changes ? `取り消しました：${id}` : `取り消せません：${get().status}`);
} else if (cmd === "list") {
  console.table(
    d1(`SELECT i.id, i.subject, i.status, i.sent_at, SUM(d.status='sent') AS sent, SUM(d.status='failed') AS failed, SUM(d.status='sending') AS sending
        FROM news_issues i LEFT JOIN news_deliveries d ON d.issue_id=i.id GROUP BY i.id ORDER BY i.created_at DESC LIMIT 20`)[0].results,
  );
} else throw new Error("draft / show / approve / cancel / list のどれか");
