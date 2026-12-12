import "server-only";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function layout(title: string, body: string, cta: { label: string; url: string }, footnote: string, footHtml = "") {
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5fb;font-family:Arial,Helvetica,sans-serif;color:#0f1222">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;color:#4338ca">PC<span style="color:#0f1222">daily</span>deals</td></tr>
<tr><td style="padding-top:24px;font-size:22px;font-weight:bold">${esc(title)}</td></tr>
<tr><td style="padding-top:12px;font-size:15px;line-height:1.6;color:#3b3f5c">${body}</td></tr>
<tr><td style="padding-top:24px"><a href="${esc(cta.url)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">${esc(cta.label)}</a></td></tr>
<tr><td style="padding-top:20px;font-size:12px;line-height:1.6;color:#6b6f8a">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${esc(cta.url)}</span></td></tr>
<tr><td style="padding-top:20px;font-size:12px;color:#6b6f8a">${esc(footnote)}${footHtml}</td></tr>
</table></td></tr></table></body></html>`;
  return html;
}

export function verifyEmailTemplate(name: string | null, url: string) {
  const hi = name ? `Hi ${name},` : "Hi,";
  return {
    subject: "Confirm your e-mail address",
    html: layout(
      "Confirm your e-mail",
      `${esc(hi)}<br>please confirm your e-mail address so we can send you price alerts.`,
      { label: "Confirm e-mail", url },
      "The link is valid for 24 hours. If you didn't create an account, you can ignore this e-mail.",
    ),
    text: `${hi}\n\nConfirm your e-mail address so we can send you price alerts:\n${url}\n\nThe link is valid for 24 hours. If you didn't create an account, ignore this e-mail.`,
  };
}

export function resetPasswordTemplate(url: string) {
  return {
    subject: "Reset your password",
    html: layout(
      "Reset your password",
      "We received a request to reset the password for your PCdailydeals account.",
      { label: "Choose a new password", url },
      "The link is valid for 1 hour and can be used once. If you didn't ask for this, ignore this e-mail — your password stays the same.",
    ),
    text: `Reset your PCdailydeals password:\n${url}\n\nThe link is valid for 1 hour and can be used once. If you didn't ask for this, ignore this e-mail.`,
  };
}
