"""mailmag/step_mail_sequence.md から worker/step-mails.ts を作る。
文面を直したら、このスクリプトを実行してから deploy する。
  python3 scripts/gen-step-mails.py
"""
import html, json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT.parent / "mailmag" / "step_mail_sequence.md"
OUT = ROOT / "worker" / "step-mails.ts"
GUIDE_URL = "https://nouiki-lab.com/premium-guide"

md = SRC.read_text(encoding="utf-8")
parts = re.split(r"^## メール(\d+)\s*$", md, flags=re.M)
mails = []
for i in range(1, len(parts), 2):
    n = int(parts[i]); sec = parts[i + 1]
    sec = re.split(r"^## ", sec, flags=re.M)[0]
    def field(name):
        m = re.search(rf"^### {name}\s*\n(.*?)(?=^### |\Z)", sec, flags=re.M | re.S)
        return m.group(1).strip()
    subject = field("件名"); preview = field("プレビューテキスト"); body = field("本文")
    mails.append((n, subject, preview, body))
assert [m[0] for m in mails] == list(range(1, len(mails) + 1)), mails

def esc(s):
    return html.escape(s, quote=False)

def to_html(body, n):
    blocks = re.split(r"\n\s*\n", body)
    out = []
    for b in blocks:
        lines = [l.rstrip() for l in b.split("\n")]
        if all(re.match(r"^- ", l) for l in lines):
            out.append("<ul>" + "".join(f"<li>{esc(l[2:])}</li>" for l in lines) + "</ul>")
        elif all(re.match(r"^\d+\. ", l) for l in lines):
            out.append("<ol>" + "".join("<li>" + esc(re.sub(r"^\d+\. ", "", l)) + "</li>" for l in lines) + "</ol>")
        elif len(lines) == 1 and lines[0].startswith("→ "):
            label = lines[0][2:]
            out.append(f'<p><a href="{GUIDE_URL}?from=mail{n}" style="color:#7a4b1e;font-weight:bold">{esc(label)}</a></p>')
        elif lines == ["--"]:
            out.append('<hr style="border:none;border-top:1px solid #ddd;margin:28px 0 16px">')
        else:
            out.append("<p>" + "<br>".join(esc(l.strip()) for l in lines) + "</p>")
    return "\n".join(out)

def to_text(body, n):
    return re.sub(r"^→ (.+)$", lambda m: f"→ {m.group(1)}\n{GUIDE_URL}?from=mail{n}", body, flags=re.M)

items = []
for n, subject, preview, body in mails:
    items.append({"step": n, "subject": subject, "preview": preview,
                  "html": to_html(body, n), "text": to_text(body, n)})

OUT.write_text(
    "// 自動生成: scripts/gen-step-mails.py（元: mailmag/step_mail_sequence.md）。手で直さない。\n"
    "export interface StepMail { step: number; subject: string; preview: string; html: string; text: string }\n"
    f"export const stepMails: StepMail[] = {json.dumps(items, ensure_ascii=False, indent=2)};\n",
    encoding="utf-8")
print(len(items), "mails ->", OUT)
