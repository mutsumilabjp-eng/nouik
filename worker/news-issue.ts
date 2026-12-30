/**
 * 新しい記事・有料を出した時のお知らせメール（2026-12-30〜）。
 * - 下書き（draft）→ 本人のOK（approved）→ 送信（sent）。approved でない物は絶対に送らない。
 * - 操作は scripts/news.mjs から（wrangler で D1 に直接書く。外から呼べる入口は作らない）。
 * - 毎時の Cron で、日本時間9〜22時台に1回8通ずつ送る（1回の実行で使える呼び出し数の上限50に収めるため）。
 * - 3回失敗した人が残ったら sent_partial で終わる。表は scripts/news.mjs draft が作る。
 * - 二重送信を防ぐため、送る前に news_deliveries に印を付け、Resend にも同じ鍵（Idempotency-Key）を渡す。
 */
import { newsRecipientsSql } from "./news-mail";
import { sendMail, SITE, unsubscribeUrl, type StepMailEnv } from "./step-mail";

const BATCH = 8;
const MAX_TRIES = 3;

export const issueTablesSql = [
  `CREATE TABLE IF NOT EXISTS news_issues (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  link_title TEXT NOT NULL,
  link_url TEXT NOT NULL,
  only_hash TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  approved_at TEXT,
  sent_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS news_deliveries (
  issue_id TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (issue_id, email_hash)
)`,
];

/** そのお知らせを受け取る人（OKの時点で登録していた人だけ）。?1個目=issue id */
export const issueRecipientsSql = `SELECT r.email_hash, r.email, r.token FROM (${newsRecipientsSql}) r
  JOIN news_issues i ON i.id=?
  WHERE r.created_at <= COALESCE(i.approved_at, '9999') AND (i.only_hash IS NULL OR i.only_hash=r.email_hash)`;

export interface NewsIssue {
  id: string;
  subject: string;
  body: string;
  link_title: string;
  link_url: string;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildIssue(issue: NewsIssue, token: string) {
  const unsub = unsubscribeUrl(token);
  const reason = "このメールは nouiki-lab.com でメールの登録をされた方にお送りしています。18歳以上の方向けです。このメールに返信すると運営者に届きます。";
  const blocks = issue.body.trim().split(/\n{2,}/);
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f6f3ee">
<div style="max-width:560px;margin:0 auto;padding:28px 22px;background:#fffdf9;color:#2b2722;font-family:'Hiragino Mincho ProN','Yu Mincho',serif;font-size:16px;line-height:1.9">
${blocks.map((b) => `<p>${escapeHtml(b).replace(/\n/g, "<br>")}</p>`).join("\n")}
<p><a href="${escapeHtml(issue.link_url)}" style="color:#7a4b1e">${escapeHtml(issue.link_title)}</a></p>
<div style="margin-top:28px;padding-top:14px;border-top:1px solid #e4ded4;font-family:sans-serif;font-size:12px;line-height:1.7;color:#8a8178">
<p style="margin:0 0 6px">${reason}</p>
<p style="margin:0"><a href="${unsub}" style="color:#8a8178">配信を停止する</a>&#12288;<a href="${SITE}/privacy" style="color:#8a8178">個人情報の扱い</a>&#12288;<a href="${SITE}/sender" style="color:#8a8178">発行者情報</a></p>
<p style="margin:6px 0 0">発行者：脳イキ研究ノート（編集・調査 汐（セイ））&#12288;問い合わせ：contact@nouiki-lab.com</p>
</div>
</div></body></html>`;
  const text = `${blocks.join("\n\n")}

${issue.link_title}
${issue.link_url}

────────
${reason}
配信を停止する: ${unsub}
個人情報の扱い: ${SITE}/privacy
発行者情報: ${SITE}/sender
発行者：脳イキ研究ノート（編集・調査 汐（セイ））  問い合わせ：contact@nouiki-lab.com
`;
  return { subject: issue.subject, html, text, unsub };
}

/** OK済みのお知らせを送る（Cron から呼ぶ）。古い順に1件ずつ。 */
export async function runNewsIssues(env: StepMailEnv, now = new Date()) {
  if (!env.DB || !env.RESEND_API_KEY) return [];
  const hour = (now.getUTCHours() + 9) % 24;
  if (hour < 9 || hour > 22) return [];
  const db = env.DB;
  const issue = await db
    .prepare(`SELECT id, subject, body, link_title, link_url FROM news_issues WHERE status='approved' ORDER BY approved_at LIMIT 1`)
    .first<NewsIssue>();
  if (!issue) return [];

  // まだ送っていない人、失敗した人、途中で落ちて「送信中」のまま30分たった人。
  const stamp = now.toISOString();
  const stale = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const { results } = await db
    .prepare(
      `SELECT p.email_hash, p.email, p.token, d.status AS state FROM (${issueRecipientsSql}) p
       LEFT JOIN news_deliveries d ON d.issue_id=? AND d.email_hash=p.email_hash
       WHERE d.status IS NULL OR (d.tries < ? AND (d.status='failed' OR (d.status='sending' AND d.updated_at <= ?)))
       ORDER BY p.email_hash LIMIT ?`,
    )
    .bind(issue.id, issue.id, MAX_TRIES, stale, BATCH)
    .all<{ email_hash: string; email: string; token: string; state: string | null }>();

  const out: { issue: string; ok: boolean; error?: string }[] = [];
  for (const row of results ?? []) {
    // 送る直前に、止めていないか・取り消されていないか・ほかの回が先に取っていないかを確かめて印を付ける。
    const claim = await db
      .prepare(
        `INSERT INTO news_deliveries (issue_id, email_hash, status, tries, updated_at)
         SELECT i.id, p.email_hash, 'sending', 1, ? FROM (${issueRecipientsSql}) p JOIN news_issues i ON i.id=? AND i.status='approved' WHERE p.email_hash=?
         ON CONFLICT(issue_id, email_hash) DO UPDATE SET status='sending', tries=tries+1, updated_at=excluded.updated_at
           WHERE news_deliveries.status='failed' OR (news_deliveries.status='sending' AND news_deliveries.updated_at <= ?)`,
      )
      .bind(stamp, issue.id, issue.id, row.email_hash, stale)
      .run();
    if (!claim.meta.changes) continue;
    let state = "sent";
    let message: string | null = null;
    try {
      await sendMail(env, row.email, buildIssue(issue, row.token), `news-${issue.id}-${row.email_hash}`);
    } catch (error) {
      state = "failed";
      message = error instanceof Error ? error.message : "unknown";
    }
    await db
      .prepare(`UPDATE news_deliveries SET status=?, last_error=?, updated_at=? WHERE issue_id=? AND email_hash=?`)
      .bind(state, message, stamp, issue.id, row.email_hash)
      .run();
    out.push(message ? { issue: issue.id, ok: false, error: message } : { issue: issue.id, ok: true });
    await new Promise((resolve) => setTimeout(resolve, 600));
  }

  // 残りがいなければ完了にする。
  await db
    .prepare(
      `UPDATE news_issues SET status=CASE WHEN EXISTS (SELECT 1 FROM (${issueRecipientsSql}) c JOIN news_deliveries f ON f.issue_id=news_issues.id AND f.email_hash=c.email_hash WHERE f.status<>'sent') THEN 'sent_partial' ELSE 'sent' END,
         sent_at=? WHERE id=? AND status='approved' AND NOT EXISTS (
         SELECT 1 FROM (${issueRecipientsSql}) p LEFT JOIN news_deliveries d ON d.issue_id=news_issues.id AND d.email_hash=p.email_hash
         WHERE d.status IS NULL OR (d.status IN ('failed','sending') AND d.tries < ?))`,
    )
    .bind(issue.id, stamp, issue.id, issue.id, MAX_TRIES)
    .run();
  return out;
}
