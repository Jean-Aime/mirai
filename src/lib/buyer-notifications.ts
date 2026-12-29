import { sendBuyerEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

type NotificationAudience = "buyer" | "staff";

const EMAIL_DELIVERY_WARNING =
  "The case update was saved, but its email notification could not be delivered. Check the email configuration and application logs.";

function notificationUrl(audience: NotificationAudience): string {
  const configured = (process.env.APP_BASE_URL ?? "").trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_BASE_URL is required for case notification links.");
    }
    return `http://localhost:3000${audience === "buyer" ? "/account" : "/admin/buyers"}`;
  }

  const url = new URL(configured);
  if (
    url.origin !== configured.replace(/\/$/, "") ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:")
  ) {
    throw new Error("APP_BASE_URL must be a canonical HTTPS origin.");
  }

  return new URL(audience === "buyer" ? "/account" : "/admin/buyers", url.origin).toString();
}

export async function notifyBuyerCaseUpdate(params: {
  caseId: string;
  audience: NotificationAudience;
  message: string;
}): Promise<string | null> {
  try {
    const buyerCase = await prisma.buyerReservation.findUnique({
      where: { id: params.caseId },
      select: {
        id: true,
        buyer: { select: { email: true } },
        assignedTo: { select: { email: true, isActive: true } },
      },
    });
    if (!buyerCase) throw new Error("Buyer case for notification was not found.");

    let recipients: string[];
    if (params.audience === "buyer") {
      recipients = [buyerCase.buyer.email];
    } else if (buyerCase.assignedTo?.isActive) {
      recipients = [buyerCase.assignedTo.email];
    } else {
      const staff = await prisma.user.findMany({
        where: { isActive: true, role: { in: ["SUPER_ADMIN", "SALES_MANAGER"] } },
        select: { email: true },
      });
      recipients = staff.map(({ email }) => email);
    }

    const to = [...new Set(recipients.map((email) => email.trim().toLowerCase()).filter(Boolean))];
    if (to.length === 0) throw new Error("No active staff recipients are available.");

    const url = notificationUrl(params.audience);
    const results = await Promise.allSettled(
      to.map((email) =>
        sendBuyerEmail({
          to: email,
          subject: "MIRAI buyer case update",
          text: `${params.message}\n\nSign in to view the latest case information:\n${url}\n\nThis email does not confirm a reservation, identity check, or payment.`,
        })
      )
    );
    const failed = results.filter((result) => result.status === "rejected");
    if (failed.length > 0) {
      for (const result of failed) {
        if (result.status === "rejected") {
          console.error("Buyer case notification delivery failed:", result.reason);
        }
      }
      return EMAIL_DELIVERY_WARNING;
    }

    return null;
  } catch (error) {
    console.error("Buyer case notification could not be sent:", error);
    return EMAIL_DELIVERY_WARNING;
  }
}

export function withNotificationWarning(message: string, warning: string | null): string {
  return warning ? `${message} ${warning}` : message;
}
