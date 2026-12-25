import { Resend } from "resend";

export async function sendInvite(o: { to: string; inviter: string; what: string; role: string; link: string }) {
  console.log(`[invite] ${o.to} → ${o.link}`);
  if (!process.env.RESEND_API_KEY) return false;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.RESEND_FROM || "Grove <onboarding@resend.dev>",
    to: o.to,
    subject: `${o.inviter} invited you to “${o.what}”`,
    html: `<div style="background:#0c0d10;padding:40px 16px;font-family:system-ui,sans-serif">
<div style="max-width:440px;margin:auto;background:#14151a;border:1px solid #26272c;border-radius:14px;padding:32px;color:#f1f1ee">
<div style="font-size:18px;font-weight:600;color:#C6E68A;margin-bottom:20px">Grove</div>
<p style="margin:0 0 8px;font-size:16px"><b>${esc(o.inviter)}</b> invited you to collaborate on</p>
<p style="margin:0 0 24px;font-size:20px;font-weight:600">${esc(o.what)}</p>
<a href="${o.link}" style="display:inline-block;background:#C6E68A;color:#10150a;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:9px">View invitation</a>
<p style="margin:24px 0 0;font-size:13px;color:#8c8d93">You'll join as ${o.role}. Open the link and choose to join or decline.</p>
</div></div>`,
  });
  if (error) console.error("[resend]", error);
  return !error;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendMention(o: { to: string; from: string; what: string; link: string }) {
  console.log(`[mention] ${o.to} → ${o.link}`);
  if (!process.env.RESEND_API_KEY) return false;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.RESEND_FROM || "Grove <onboarding@resend.dev>",
    to: o.to,
    subject: `${o.from} mentioned you in “${o.what}”`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:440px;margin:auto;padding:24px"><p style="font-size:16px"><b>${esc(o.from)}</b> mentioned you in <b>${esc(o.what)}</b>.</p><p><a href="${o.link}" style="display:inline-block;background:#C6E68A;color:#10150a;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:9px">Open note</a></p></div>`,
  });
  if (error) console.error("[resend]", error);
  return !error;
}
