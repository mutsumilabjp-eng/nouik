/**
 * ステップメール（「昨日の状態を1分で分けるメモ」登録者向けの8通）。
 * - 登録直後に1通目を送り、2通目からは翌日以降、毎日20時（日本時間）に1通ずつ送る。
 * - 送信は Resend。毎時の Cron で「送る時刻が来た人」を拾って送る（失敗した分も次の回で再送）。
 * - 文面は worker/step-mails.ts（scripts/gen-step-mails.py が mailmag/step_mail_sequence.md から作る）。
 */
import { stepMails, type StepMail } from "./step-mails";

export interface StepMailEnv {
  DB?: D1Database;
  RESEND_API_KEY?: string;
  SUBSCRIBE_FROM_EMAIL?: string;
  STEP_MAIL_RUN_KEY?: string;
}

const SITE = "https://nouiki-lab.com";
const SEND_HOUR_JST = 20;
const BATCH_LIMIT = 80;
const fromFallback = "notify@nouiki-lab.com";
// 読者の返信は問い合わせ窓口（sey.nouiki に転送）で受ける。
const replyToAddress = "contact@nouiki-lab.com";

const tableSql = `CREATE TABLE IF NOT EXISTS step_mail_queue (
  email_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  next_step INTEGER NOT NULL,
  next_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  last_sent_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

interface QueueRow {
  email_hash: string;
  email: string;
  token: string;
  next_step: number;
  status: string;
}

export async function ensureStepMailTable(db: D1Database) {
  await db.prepare(tableSql).run();
}

/** 日本時間で「days 日後の20時」を ISO 文字列で返す。 */
export function sendTimeAfterDays(from: Date, days: number) {
  const jst = new Date(from.getTime() + 9 * 3600 * 1000);
  const utc = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate() + days, SEND_HOUR_JST - 9, 0, 0);
  return new Date(utc).toISOString();
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function unsubscribeUrl(token: string) {
  return `${SITE}/api/unsubscribe?t=${token}`;
}

function buildMail(mail: StepMail, token: string) {
  const unsub = unsubscribeUrl(token);
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f6f3ee">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(mail.preview)}</div>
<div style="max-width:560px;margin:0 auto;padding:28px 22px;background:#fffdf9;color:#2b2722;font-family:'Hiragino Mincho ProN','Yu Mincho',serif;font-size:16px;line-height:1.9">
${mail.html}
<div style="margin-top:28px;padding-top:14px;border-top:1px solid #e4ded4;font-family:sans-serif;font-size:12px;line-height:1.7;color:#8a8178">
<p style="margin:0 0 6px">このメールは nouiki-lab.com で「昨日の状態を1分で分けるメモ」に登録された方にお送りしています。1日1通、全8通です。そのあとは、新しい記事や詳細ガイドを出す時だけお送りします。このメールに返信すると運営者に届きます。</p>
<p style="margin:0"><a href="${unsub}" style="color:#8a8178">配信を停止する</a>&#12288;<a href="${SITE}/privacy" style="color:#8a8178">個人情報の扱い</a>&#12288;<a href="${SITE}/sender" style="color:#8a8178">発行者情報</a></p>
<p style="margin:6px 0 0">発行者：脳イキ研究ノート（編集・調査 汐（セイ））&#12288;問い合わせ：contact@nouiki-lab.com</p>
</div>
</div></body></html>`;
  const text = `${mail.text}

────────
このメールは nouiki-lab.com で「昨日の状態を1分で分けるメモ」に登録された方にお送りしています。1日1通、全8通です。そのあとは、新しい記事や詳細ガイドを出す時だけお送りします。このメールに返信すると運営者に届きます。
配信を停止する: ${unsub}
個人情報の扱い: ${SITE}/privacy
発行者情報: ${SITE}/sender
発行者：脳イキ研究ノート（編集・調査 汐（セイ））  問い合わせ：contact@nouiki-lab.com
`;
  return { html, text, unsub };
}

async function sendStepMail(env: StepMailEnv, to: string, mail: StepMail, token: string) {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY 未設定");
  const { html, text, unsub } = buildMail(mail, token);
  const from = env.SUBSCRIBE_FROM_EMAIL || fromFallback;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `脳イキ研究ノート <${from}>`,
      to: [to],
      reply_to: replyToAddress,
      subject: mail.subject,
      html,
      text,
      headers: {
        "List-Unsubscribe": `<${unsub}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  if (!response.ok) {
    const message = await response.text().catch(() => response.statusText);
    throw new Error(`Resend ${response.status} ${message}`.slice(0, 300));
  }
  const data = (await response.json().catch(() => ({}))) as { id?: string };
  return data.id || "";
}

/** 送って、次の予定を書き込む。 */
async function deliver(env: StepMailEnv & { DB: D1Database }, row: QueueRow, now: Date) {
  const mail = stepMails.find((m) => m.step === row.next_step);
  const stamp = now.toISOString();
  if (!mail) {
    await env.DB.prepare(`UPDATE step_mail_queue SET status='done', updated_at=? WHERE email_hash=?`).bind(stamp, row.email_hash).run();
    return { step: row.next_step, ok: true, done: true };
  }
  try {
    const id = await sendStepMail(env, row.email, mail, row.token);
    const isLast = mail.step >= stepMails.length;
    await env.DB.prepare(
      `UPDATE step_mail_queue SET next_step=?, next_at=?, status=?, last_sent_at=?, last_error=NULL, updated_at=? WHERE email_hash=?`,
    )
      .bind(mail.step + 1, sendTimeAfterDays(now, 1), isLast ? "done" : "active", stamp, stamp, row.email_hash)
      .run();
    return { step: mail.step, ok: true, id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    await env.DB.prepare(`UPDATE step_mail_queue SET last_error=?, updated_at=? WHERE email_hash=?`)
      .bind(message, stamp, row.email_hash)
      .run();
    return { step: mail.step, ok: false, error: message };
  }
}

/** 登録時に呼ぶ。初めての人には1通目をすぐ送る。停止していた人が再登録したら続きから再開。 */
export async function enrollStepMail(env: StepMailEnv, email: string, emailHash: string) {
  if (!env.DB) return { enrolled: false, reason: "no-db" };
  const db = env.DB;
  await ensureStepMailTable(db);
  const now = new Date();
  const stamp = now.toISOString();
  const existing = await db
    .prepare(`SELECT email_hash, email, token, next_step, status FROM step_mail_queue WHERE email_hash=?`)
    .bind(emailHash)
    .first<QueueRow>();
  if (existing) {
    if (existing.status === "unsubscribed") {
      await db
        .prepare(`UPDATE step_mail_queue SET status='active', email=?, next_at=?, updated_at=? WHERE email_hash=?`)
        .bind(email, sendTimeAfterDays(now, 1), stamp, emailHash)
        .run();
      return { enrolled: true, resumed: true };
    }
    return { enrolled: false, reason: "already" };
  }
  const row: QueueRow = { email_hash: emailHash, email, token: randomToken(), next_step: 1, status: "active" };
  await db
    .prepare(
      `INSERT INTO step_mail_queue (email_hash, email, token, next_step, next_at, status, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, 'active', ?, ?)`,
    )
    .bind(emailHash, email, row.token, stamp, stamp, stamp)
    .run();
  const result = await deliver({ ...env, DB: db }, row, now);
  return { enrolled: true, first: result };
}

/** 送る時刻が来た人に1通ずつ送る（Cron から呼ぶ）。 */
export async function runDueStepMails(env: StepMailEnv, now = new Date()) {
  if (!env.DB) return [];
  const db = env.DB;
  await ensureStepMailTable(db);
  const { results } = await db
    .prepare(
      `SELECT email_hash, email, token, next_step, status FROM step_mail_queue
       WHERE status='active' AND next_at <= ? ORDER BY next_at LIMIT ?`,
    )
    .bind(now.toISOString(), BATCH_LIMIT)
    .all<QueueRow>();
  const out = [];
  for (const row of results ?? []) {
    out.push(await deliver({ ...env, DB: db }, row, now));
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return out;
}

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}｜脳イキ研究ノート</title></head>
<body style="margin:0;background:#f6f3ee;color:#2b2722;font-family:'Hiragino Mincho ProN','Yu Mincho',serif">
<main style="max-width:520px;margin:12vh auto;padding:28px 22px;background:#fffdf9;line-height:1.9">
<h1 style="font-size:20px;font-weight:600;margin:0 0 14px">${title}</h1>${body}
<p style="margin-top:24px"><a href="${SITE}/" style="color:#7a4b1e">脳イキ研究ノートへ</a></p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

/** 配信停止。GET は確認画面（メールソフトの先読みで止まらないように）、POST で停止。 */
export async function handleUnsubscribe(request: Request, env: StepMailEnv) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("t") || "").replace(/[^0-9a-f]/g, "").slice(0, 64);
  if (!env.DB || !token) return page("リンクが正しくありません", "<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>", 400);
  await ensureStepMailTable(env.DB);
  const row = await env.DB.prepare(`SELECT email_hash, status FROM step_mail_queue WHERE token=?`)
    .bind(token)
    .first<{ email_hash: string; status: string }>();
  if (!row) return page("リンクが正しくありません", "<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>", 404);

  if (request.method === "POST") {
    const stamp = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(`UPDATE step_mail_queue SET status='unsubscribed', updated_at=? WHERE token=?`).bind(stamp, token),
      env.DB.prepare(`UPDATE subscriptions SET status='unsubscribed', updated_at=? WHERE email_hash=? AND kind='content'`).bind(
        stamp,
        row.email_hash,
      ),
      env.DB.prepare(
        `INSERT INTO subscription_events (email_hash, kind, source, page, event_type, created_at) VALUES (?, 'content', 'mail', '/api/unsubscribe', 'unsubscribe', ?)`,
      ).bind(row.email_hash, stamp),
    ]);
    return page("配信を停止しました", "<p>これ以降、このメールは届きません。これまで読んでくださって、ありがとうございました。</p>");
  }

  if (row.status === "unsubscribed") return page("配信は停止済みです", "<p>このアドレスへのメールは、すでに止まっています。</p>");
  return page(
    "配信を停止しますか",
    `<p>「昨日の状態を1分で分けるメモ」のメールを止めます。</p>
<form method="post" action="/api/unsubscribe?t=${token}"><button type="submit" style="font:inherit;padding:10px 22px;background:#2b2722;color:#fffdf9;border:none;cursor:pointer">配信を停止する</button></form>`,
  );
}

/** 手動実行（確認用）。STEP_MAIL_RUN_KEY が一致したときだけ動く。
 *  body {"preview_to":"...@resend.dev"} なら8通すべてをそのテスト宛先へ送る（Resend のテスト用アドレスに限る）。 */
export async function handleRunNow(request: Request, env: StepMailEnv) {
  const key = request.headers.get("x-run-key") || "";
  if (request.method !== "POST" || !env.STEP_MAIL_RUN_KEY || key !== env.STEP_MAIL_RUN_KEY) {
    return new Response("Not Found", { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as { preview_to?: string };
  if (body.preview_to) {
    if (!/^[a-z0-9+._-]+@resend\.dev$/.test(body.preview_to)) {
      return Response.json({ error: "preview_to は @resend.dev のテスト用アドレスに限ります" }, { status: 400 });
    }
    const out = [];
    for (const mail of stepMails) {
      try {
        out.push({ step: mail.step, id: await sendStepMail(env, body.preview_to, mail, "0".repeat(48)) });
      } catch (error) {
        out.push({ step: mail.step, error: error instanceof Error ? error.message : "unknown" });
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    return Response.json({ preview: out });
  }
  return Response.json({ sent: await runDueStepMails(env) });
}

/** ローカル確認用：n通目のHTMLをそのまま返す。 */
export function renderStepMailHtml(step: number) {
  const mail = stepMails.find((m) => m.step === step);
  return mail ? buildMail(mail, "0".repeat(48)).html : null;
}
