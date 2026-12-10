import { env } from "../config/env";
import { sendMail, type Mail } from "./mailer";

export type OrderEmailData = {
  orderId: string;
  customer: { name: string; phone: string; email: string };
  shipping: { address: string; city: string; state: string; pincode: string };
  items: { name: string; weight: string; price: number; qty: number }[];
  totals: {
    subtotal: number;
    extraDiscount: number;
    shipping: number;
    total: number;
  };
  paymentMethod: "cod" | "online";
};

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// Customer ka diya hua sab kuch HTML me jaane se pehle escape hota hai
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

const paymentLabel = (m: OrderEmailData["paymentMethod"]) =>
  m === "cod" ? "Cash on Delivery" : "Online payment";

const addressLine = (o: OrderEmailData) =>
  `${o.shipping.address}, ${o.shipping.city}, ${o.shipping.state} - ${o.shipping.pincode}`;

function layout(heading: string, body: string): string {
  return `<!doctype html>
<html><body style="margin:0;background:#fbf7ec;font-family:Arial,Helvetica,sans-serif;color:#0a1f16">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e6d9b0;border-radius:12px;overflow:hidden">
<tr><td style="background:#0a1f16;padding:20px 24px;color:#f0d58a;font-size:22px;letter-spacing:3px;font-weight:700">AMVERA</td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 16px;font-size:20px">${heading}</h1>${body}</td></tr>
</table></td></tr></table></body></html>`;
}

function summaryTable(o: OrderEmailData): string {
  const { totals: t } = o;
  const strong = "font-weight:700;font-size:16px;";

  const itemRows = o.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${esc(i.name)} <span style="color:#6b7a70">(${esc(i.weight)}) × ${i.qty}</span></td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${inr.format(i.price * i.qty)}</td></tr>`
    )
    .join("");

  const line = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:4px 0;${bold ? strong : ""}">${label}</td><td style="padding:4px 0;text-align:right;${bold ? strong : ""}">${value}</td></tr>`;

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${itemRows}
${line("Subtotal", inr.format(t.subtotal))}
${t.extraDiscount > 0 ? line("Extra 5% off", `-${inr.format(t.extraDiscount)}`) : ""}
${line("Shipping", t.shipping === 0 ? "Free" : inr.format(t.shipping))}
${line("Total", inr.format(t.total), true)}</table>`;
}

function summaryText(o: OrderEmailData): string {
  const { totals: t } = o;
  const lines = o.items.map(
    (i) => `- ${i.name} (${i.weight}) x ${i.qty}: ${inr.format(i.price * i.qty)}`
  );
  lines.push("", `Subtotal: ${inr.format(t.subtotal)}`);
  if (t.extraDiscount > 0) lines.push(`Extra 5% off: -${inr.format(t.extraDiscount)}`);
  lines.push(
    `Shipping: ${t.shipping === 0 ? "Free" : inr.format(t.shipping)}`,
    `Total: ${inr.format(t.total)}`
  );
  return lines.join("\n");
}

export function buildCustomerEmail(o: OrderEmailData): Mail {
  const first = o.customer.name.split(" ")[0];
  const trackUrl = `${env.SITE_URL}/track-order`;

  const html = layout(
    "Order confirmed",
    `<p style="margin:0 0 12px">Hi ${esc(first)}, thank you for shopping with Amvera. We have received your order.</p>
<p style="margin:0 0 16px"><strong>Order ID:</strong> ${esc(o.orderId)}</p>
${summaryTable(o)}
<p style="margin:20px 0 4px"><strong>Delivery address</strong></p>
<p style="margin:0 0 16px;font-size:14px">${esc(o.customer.name)}<br>${esc(addressLine(o))}<br>Mobile: ${esc(o.customer.phone)}</p>
<p style="margin:0 0 16px;font-size:14px"><strong>Payment:</strong> ${paymentLabel(o.paymentMethod)}</p>
<p style="margin:0;font-size:14px">Track your order anytime with your Order ID and mobile number: <a href="${esc(trackUrl)}" style="color:#b8862b">${esc(trackUrl)}</a></p>`
  );

  const text = [
    `Hi ${first}, thank you for shopping with Amvera. We have received your order.`,
    "",
    `Order ID: ${o.orderId}`,
    "",
    summaryText(o),
    "",
    `Delivery address: ${o.customer.name}, ${addressLine(o)}`,
    `Mobile: ${o.customer.phone}`,
    `Payment: ${paymentLabel(o.paymentMethod)}`,
    "",
    `Track your order with your Order ID and mobile number: ${trackUrl}`,
  ].join("\n");

  return {
    to: o.customer.email,
    subject: `Order confirmed ${o.orderId} | Amvera`,
    html,
    text,
  };
}

export function buildAdminEmail(o: OrderEmailData, to: string): Mail {
  const html = layout(
    "New order received",
    `<p style="margin:0 0 16px"><strong>${esc(o.orderId)}</strong> · ${inr.format(o.totals.total)} · ${paymentLabel(o.paymentMethod)}</p>
${summaryTable(o)}
<p style="margin:20px 0 4px"><strong>Customer</strong></p>
<p style="margin:0 0 16px;font-size:14px">${esc(o.customer.name)}<br>${esc(o.customer.phone)}<br>${esc(o.customer.email)}</p>
<p style="margin:0 0 4px"><strong>Ship to</strong></p>
<p style="margin:0;font-size:14px">${esc(addressLine(o))}</p>`
  );

  const text = [
    `New order ${o.orderId} (${paymentLabel(o.paymentMethod)})`,
    "",
    summaryText(o),
    "",
    `Customer: ${o.customer.name}, ${o.customer.phone}, ${o.customer.email}`,
    `Ship to: ${addressLine(o)}`,
  ].join("\n");

  return {
    to,
    subject: `New order ${o.orderId} - ${inr.format(o.totals.total)} (${o.paymentMethod.toUpperCase()})`,
    html,
    text,
  };
}

// Kabhi throw nahi karta: mail fail hone se order par asar nahi padna chahiye
export async function notifyOrderPlaced(order: OrderEmailData): Promise<void> {
  try {
    const jobs = [sendMail(buildCustomerEmail(order))];
    if (env.ADMIN_EMAIL) jobs.push(sendMail(buildAdminEmail(order, env.ADMIN_EMAIL)));

    const results = await Promise.allSettled(jobs);
    for (const r of results) {
      if (r.status === "rejected") console.error("[mail] send failed:", r.reason);
    }
  } catch (err) {
    console.error("[mail] notify failed:", err);
  }
}