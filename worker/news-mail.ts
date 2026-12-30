/**
 * 「続きは、メールで先に届く」の名簿（2026-12-30〜）。
 * - 登録直後に受付のメールを1通だけ送る。8通のステップメール（step-mail.ts）には入れない。
 * - 受付のメールが送れなかった分は、毎時の Cron で5回まで送り直す。
 * - 新しい記事・有料を出した時のお知らせの宛先は newsRecipientsSql（8通を終えた前からの登録者も含む）。
 */
import { ensureStepMailTable, randomToken, sendMail, SITE, unsubscribeUrl, type StepMailEnv } from "./step-mail";

const MAX_TRIES = 5;

const tableSql = `CREATE TABLE IF NOT EXISTS news_subscribers (
  email_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  welcomed_at TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

/** お知らせの宛先。8通の途中の人には送らない。同じ人は1通だけ。止めた人は入らない。 */
export const newsRecipientsSql = `SELECT email_hash, email, token FROM news_subscribers
  WHERE status='active' AND email_hash NOT IN (SELECT email_hash FROM step_mail_queue WHERE status='active')
UNION ALL
SELECT email_hash, email, token FROM step_mail_queue
  WHERE status='done' AND email_hash NOT IN (SELECT email_hash FROM news_subscribers)`;

interface NewsRow {
  email_hash: string;
  email: string;
  token: string;
  status: string;
}

export async function ensureNewsTable(db: D1Database) {
  await db.prepare(tableSql).run();
}

const welcomeSubject = "登録完了。続きを書いたら、一番先に送ります";

const articles = [
  { title: "脳イキのやり方は、まず触る。いく手前で、手を離す", url: `${SITE}/articles/f-15-how-to` },
  { title: "脳イキ音声の「イケ」で冷めたのは、その男の声が好みじゃないから", url: `${SITE}/articles/f-20-voice` },
];

const before = [
  "汐です。登録、ありがとうございます。",
  "続きを送るのは、書けた日だけ。毎日は届きません。\n届くのは、新しい記事か、有料の読み物を出す時だけです。",
  "待つ間に読むなら、この2本を。",
];
const after = [
  "試して止まった所があれば、このメールに返信してください。\n「手を離すと冷める」の一言で足ります。次に書く話は、そこから選びます。",
  "返信の文を、許可なくそのまま載せることはありません。",
];

export function buildWelcome(token: string) {
  const unsub = unsubscribeUrl(token);
  const p = (value: string) => `<p>${value.replace(/\n/g, "<br>")}</p>`;
  const reason =
    "このメールは nouiki-lab.com の「続きは、メールで先に届く」に登録された方にお送りしています。18歳以上の方向けです。心当たりがない時は、下のリンクから止めてください。";
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f6f3ee">
<div style="max-width:560px;margin:0 auto;padding:28px 22px;background:#fffdf9;color:#2b2722;font-family:'Hiragino Mincho ProN','Yu Mincho',serif;font-size:16px;line-height:1.9">
${before.map(p).join("\n")}
${articles.map((a) => `<p><a href="${a.url}" style="color:#7a4b1e">${a.title}</a></p>`).join("\n")}
${after.map(p).join("\n")}
<div style="margin-top:28px;padding-top:14px;border-top:1px solid #e4ded4;font-family:sans-serif;font-size:12px;line-height:1.7;color:#8a8178">
<p style="margin:0 0 6px">${reason}</p>
<p style="margin:0"><a href="${unsub}" style="color:#8a8178">配信を停止する</a>&#12288;<a href="${SITE}/privacy" style="color:#8a8178">個人情報の扱い</a>&#12288;<a href="${SITE}/sender" style="color:#8a8178">発行者情報</a></p>
<p style="margin:6px 0 0">発行者：脳イキ研究ノート（編集・調査 汐（セイ））&#12288;問い合わせ：contact@nouiki-lab.com</p>
</div>
</div></body></html>`;
  const text = `${[...before, ...articles.map((a) => `${a.title}\n${a.url}`), ...after].join("\n\n")}

────────
${reason}
配信を停止する: ${unsub}
個人情報の扱い: ${SITE}/privacy
発行者情報: ${SITE}/sender
発行者：脳イキ研究ノート（編集・調査 汐（セイ））  問い合わせ：contact@nouiki-lab.com
`;
  return { subject: welcomeSubject, html, text, unsub };
}

async function sendWelcome(env: StepMailEnv & { DB: D1Database }, row: NewsRow) {
  const stamp = new Date().toISOString();
  try {
    await sendMail(env, row.email, buildWelcome(row.token));
    await env.DB.prepare(`UPDATE news_subscribers SET welcomed_at=?, last_error=NULL, updated_at=? WHERE email_hash=?`)
      .bind(stamp, stamp, row.email_hash)
      .run();
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    await env.DB.prepare(`UPDATE news_subscribers SET tries=tries+1, last_error=?, updated_at=? WHERE email_hash=?`)
      .bind(message, stamp, row.email_hash)
      .run();
    return { ok: false, error: message };
  }
}

/** 登録時に呼ぶ。登録済みの人には何も送らない。止めた人がもう一度登録したら、受付からやり直す。 */
export async function enrollNews(env: StepMailEnv, email: string, emailHash: string) {
  if (!env.DB) return { enrolled: false, reason: "no-db" };
  const db = env.DB;
  await ensureNewsTable(db);
  const stamp = new Date().toISOString();
  const existing = await db
    .prepare(`SELECT email_hash, email, token, status FROM news_subscribers WHERE email_hash=?`)
    .bind(emailHash)
    .first<NewsRow>();
  if (existing?.status === "active") return { enrolled: false, reason: "already" };
  const row: NewsRow = { email_hash: emailHash, email, token: existing?.token ?? randomToken(), status: "active" };
  await db
    .prepare(
      `INSERT INTO news_subscribers (email_hash, email, token, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)
       ON CONFLICT(email_hash) DO UPDATE SET email=excluded.email, status='active', welcomed_at=NULL, tries=0, last_error=NULL, updated_at=excluded.updated_at`,
    )
    .bind(emailHash, email, row.token, stamp, stamp)
    .run();
  return { enrolled: true, welcome: await sendWelcome({ ...env, DB: db }, row) };
}

/** 受付のメールが届いていない人へ送り直す（Cron から呼ぶ）。登録直後の送信と重ならないよう5分待つ。 */
export async function retryWelcomes(env: StepMailEnv, now = new Date()) {
  if (!env.DB) return [];
  const db = env.DB;
  await ensureNewsTable(db);
  await ensureStepMailTable(db);
  const { results } = await db
    .prepare(
      `SELECT email_hash, email, token, status FROM news_subscribers
       WHERE status='active' AND welcomed_at IS NULL AND tries < ? AND updated_at <= ? LIMIT 20`,
    )
    .bind(MAX_TRIES, new Date(now.getTime() - 5 * 60 * 1000).toISOString())
    .all<NewsRow>();
  const out = [];
  for (const row of results ?? []) {
    out.push(await sendWelcome({ ...env, DB: db }, row));
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return out;
}
