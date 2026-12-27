import nodemailer, { type Transporter } from "nodemailer";
import { uplinkConfig } from "./uplink-config";
import { UPLINK } from "@/content/profile";

export type UplinkMailInput = {
  callsign: string;
  replyTo: string;
  message: string;
};

let cachedTransport: Transporter | null = null;

function mailTransport(): Transporter {
  if (cachedTransport) return cachedTransport;

  const { GMAIL_USER: user, GMAIL_APP_PASSWORD: pass } = uplinkConfig();
  if (!user || !pass) {
    throw new Error("GMAIL credentials not configured");
  }

  cachedTransport = nodemailer.createTransport({
    service: "gmail",
    connectionTimeout: 7000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    auth: { user, pass },
  });
  return cachedTransport;
}

function safeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export async function sendUplinkMail(input: UplinkMailInput): Promise<void> {
  const fromUser = uplinkConfig().GMAIL_USER;
  if (!fromUser) throw new Error("GMAIL_USER not configured");

  const callsign = safeHeaderValue(input.callsign);
  const replyTo = safeHeaderValue(input.replyTo);
  const transport = mailTransport();
  await transport.sendMail({
    from: `"Uplink Terminal" <${fromUser}>`,
    to: UPLINK.deliverTo,
    replyTo,
    subject: `[UPLINK] Transmission from ${callsign}`,
    text: [input.message, "", `// RETURN FREQ: ${replyTo}`, `// CALLSIGN: ${callsign}`].join("\n"),
  });
}
