import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import { randomBytes } from "node:crypto";
import { formatPdfDate, formatUsd } from "./buyer-program";

export interface AgreementPdfInput {
  title: string;
  bodyText: string;
  reference: string;
  buyerName: string;
  signaturePng: Buffer | null;
  signedAt: Date;
  status: "SIGNED" | "APPROVED" | "PREVIEW";
  approvedAt?: Date | null;
  company?: {
    name: string;
    registration?: string;
    address?: string;
    contact?: string;
    signatoryName?: string;
    signatoryTitle?: string;
    sealText?: string;
  };
  draft: boolean;
}

export interface CommitmentLetterPdfInput {
  reference: string;
  generatedAt: Date;
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  companyContact: string;
  signatoryName: string;
  signatoryTitle: string;
  investor: {
    firstName: string;
    lastName: string;
    fullName: string;
    nationality: string;
    documentType: string;
    idNumber: string;
  };
  instrument: string;
  committedAmountUsd: number;
  currency: string;
  agreementDate: string;
  expectedFundingDate: string;
  purposeOfFunds: string;
  bank: {
    beneficiaryName: string;
    bankName: string;
    accountNumber: string;
    swiftCode: string;
    routingNumber: string;
    referenceMemo: string;
  };
  signaturePng: Buffer;
  draft: boolean;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const NAVY = rgb(0.04, 0.11, 0.17);
const SLATE = rgb(0.25, 0.33, 0.42);
const GOLD = rgb(0.72, 0.56, 0.28);
const RED = rgb(0.72, 0.13, 0.13);
const LIGHT_RED = rgb(0.98, 0.92, 0.92);
const LIGHT_GREY = rgb(0.94, 0.95, 0.96);

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = "";
    for (const word of words) {
      const attempt = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(attempt, size) <= maxWidth) {
        current = attempt;
      } else {
        if (current) lines.push(current);
        // Break very long words that do not fit on one line.
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          let chunk = "";
          for (const char of word) {
            if (font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
              lines.push(chunk);
              chunk = char;
            } else {
              chunk += char;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

class PdfWriter {
  doc!: PDFDocument;
  page!: PDFPage;
  regular!: PDFFont;
  bold!: PDFFont;
  italic!: PDFFont;
  y = MARGIN;

  static async create(): Promise<PdfWriter> {
    const writer = new PdfWriter();
    writer.doc = await PDFDocument.create();
    writer.regular = await writer.doc.embedFont(StandardFonts.Helvetica);
    writer.bold = await writer.doc.embedFont(StandardFonts.HelveticaBold);
    writer.italic = await writer.doc.embedFont(StandardFonts.HelveticaOblique);
    writer.page = writer.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    writer.y = PAGE_HEIGHT - MARGIN;
    return writer;
  }

  newPage(): void {
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  ensure(space: number): void {
    if (this.y - space < MARGIN) this.newPage();
  }

  text(
    value: string,
    options: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; gap?: number; x?: number } = {}
  ): void {
    const size = options.size ?? 10;
    const font = options.font ?? this.regular;
    const lineHeight = size * 1.35;
    this.ensure(lineHeight);
    this.page.drawText(value, {
      x: options.x ?? MARGIN,
      y: this.y - size,
      size,
      font,
      color: options.color ?? NAVY,
    });
    this.y -= lineHeight + (options.gap ?? 0);
  }

  paragraph(
    value: string,
    options: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; gap?: number; lineFactor?: number } = {}
  ): void {
    const size = options.size ?? 10;
    const font = options.font ?? this.regular;
    const lineHeight = size * (options.lineFactor ?? 1.4);
    const lines = wrapLines(value, font, size, CONTENT_WIDTH);
    for (const line of lines) {
      if (!line) {
        this.y -= lineHeight * 0.6;
        continue;
      }
      this.ensure(lineHeight);
      this.page.drawText(line, {
        x: MARGIN,
        y: this.y - size,
        size,
        font,
        color: options.color ?? NAVY,
      });
      this.y -= lineHeight;
    }
    this.y -= options.gap ?? 0;
  }

  heading(value: string, size = 11): void {
    this.ensure(size * 2.2);
    this.y -= 4;
    this.text(value, { size, font: this.bold, color: NAVY, gap: 2 });
  }

  rule(color = GOLD, thickness = 1): void {
    this.ensure(10);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y },
      thickness,
      color,
    });
    this.y -= 10;
  }

  keyValue(label: string, value: string): void {
    const labelFont = this.bold;
    const size = 9.5;
    const lineHeight = size * 1.4;
    const labelWidth = 150;
    const valueLines = wrapLines(value || "—", this.regular, size, CONTENT_WIDTH - labelWidth);
    this.ensure(Math.max(lineHeight, valueLines.length * lineHeight));
    this.page.drawText(label, { x: MARGIN, y: this.y - size, size, font: labelFont, color: SLATE });
    for (const line of valueLines) {
      if (this.y - size < MARGIN) {
        this.newPage();
        this.page.drawText(label, { x: MARGIN, y: this.y - size, size, font: labelFont, color: SLATE });
      }
      this.page.drawText(line, {
        x: MARGIN + labelWidth,
        y: this.y - size,
        size,
        font: this.regular,
        color: NAVY,
      });
      this.y -= lineHeight;
    }
    this.y -= 2;
  }

  draftBanner(): void {
    this.ensure(34);
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - 26,
      width: CONTENT_WIDTH,
      height: 26,
      color: LIGHT_RED,
      borderColor: RED,
      borderWidth: 0.8,
    });
    this.page.drawText("DRAFT — NOT FOR SIGNATURE OR PAYMENT — PENDING LEGAL REVIEW AND VERIFIED DATA", {
      x: MARGIN + 8,
      y: this.y - 17,
      size: 8.6,
      font: this.bold,
      color: RED,
    });
    this.y -= 36;
  }
}

function drawFooters(doc: PDFDocument, regular: PDFFont, draft: boolean, label: string): void {
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    if (draft) {
      page.drawText("DRAFT", {
        x: 150,
        y: 300,
        size: 96,
        font: regular,
        color: rgb(0.6, 0.1, 0.1),
        opacity: 0.1,
        rotate: degrees(32),
      });
    }
    page.drawLine({
      start: { x: MARGIN, y: 42 },
      end: { x: PAGE_WIDTH - MARGIN, y: 42 },
      thickness: 0.5,
      color: rgb(0.8, 0.82, 0.85),
    });
    page.drawText(label, {
      x: MARGIN,
      y: 28,
      size: 7.5,
      font: regular,
      color: SLATE,
    });
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    const width = regular.widthOfTextAtSize(pageLabel, 7.5);
    page.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN - width,
      y: 28,
      size: 7.5,
      font: regular,
      color: SLATE,
    });
  });
}

async function embedSignature(writer: PdfWriter, png: Buffer, maxWidth: number, maxHeight: number) {
  const image = await writer.doc.embedPng(png);
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
  return { image, width: image.width * scale, height: image.height * scale };
}

export async function generateAgreementPdf(input: AgreementPdfInput): Promise<Buffer> {
  const w = await PdfWriter.create();
  const companyName = input.company?.name || "MIRAI Golf View Apartment";

  w.text(companyName.toUpperCase(), { size: 9, font: w.bold, color: GOLD });
  w.y -= 2;
  w.text(input.title, { size: 20, font: w.bold, color: NAVY, gap: 4 });
  w.text(
    input.status === "APPROVED"
      ? "Approved copy — reservation agreement signed on screen"
      : input.status === "PREVIEW"
        ? "Preview copy — unsigned; sign in the MIRAI buyer portal"
        : "Signed copy — reservation agreement signed on screen",
    { size: 9.5, font: w.italic, color: SLATE }
  );
  w.text(`Reference: ${input.reference}`, { size: 8.5, font: w.regular, color: SLATE });
  w.rule();
  if (input.draft) w.draftBanner();

  w.paragraph(input.bodyText, { size: 9.6, lineFactor: 1.42, gap: 8 });

  w.ensure(150);
  w.heading("Execution");
  w.text(
    input.status === "PREVIEW"
      ? "To be signed on screen by the Buyer in the MIRAI buyer portal:"
      : "Signed on screen by the Buyer in the MIRAI buyer portal:",
    { size: 9.5, color: SLATE, gap: 6 }
  );

  if (input.signaturePng) {
    const signature = await embedSignature(w, input.signaturePng, 180, 58);
    w.ensure(signature.height + 64);
    const sigTop = w.y;
    w.page.drawText("Buyer signature:", { x: MARGIN, y: sigTop - 10, size: 9, font: w.bold, color: SLATE });
    w.page.drawImage(signature.image, {
      x: MARGIN + 92,
      y: sigTop - signature.height - 2,
      width: signature.width,
      height: signature.height,
    });
    w.page.drawLine({
      start: { x: MARGIN + 92, y: sigTop - signature.height - 4 },
      end: { x: MARGIN + 300, y: sigTop - signature.height - 4 },
      thickness: 0.6,
      color: SLATE,
    });
    w.y = sigTop - Math.max(signature.height + 12, 58);
  } else {
    w.ensure(64);
    const sigTop = w.y;
    w.page.drawText("Buyer signature:", { x: MARGIN, y: sigTop - 10, size: 9, font: w.bold, color: SLATE });
    w.page.drawText("[Signature captured on screen at signing]", {
      x: MARGIN + 92,
      y: sigTop - 10,
      size: 9,
      font: w.italic,
      color: SLATE,
    });
    w.page.drawLine({
      start: { x: MARGIN + 92, y: sigTop - 22 },
      end: { x: MARGIN + 300, y: sigTop - 22 },
      thickness: 0.6,
      color: SLATE,
    });
    w.y = sigTop - 58;
  }

  w.keyValue("Full legal name", input.buyerName);
  w.keyValue("Date signed", formatPdfDate(input.signedAt));
  w.keyValue("Document reference", input.reference);

  if (input.status === "APPROVED") {
    w.ensure(90);
    w.heading("For the Company (approval)");
    w.paragraph(
      `For and on behalf of ${companyName}${input.company?.registration ? ` (registration ${input.company.registration})` : ""}.`,
      { size: 9.5 }
    );
    w.keyValue("Authorised signatory", input.company?.signatoryName || "[AUTHORISED SIGNATORY TO BE CONFIRMED]");
    w.keyValue("Title", input.company?.signatoryTitle || "[TITLE TO BE CONFIRMED]");
    w.keyValue("Approval date", formatPdfDate(input.approvedAt ?? new Date()));
    if (input.company?.sealText) w.keyValue("Company seal", input.company.sealText);
    w.paragraph(
      "This copy records MIRAI staff approval after review. It is not evidence that a wire payment was received unless the dashboard stage Complete is marked.",
      { size: 8.5, color: SLATE, font: w.italic }
    );
  }

  if (input.draft) {
    w.ensure(40);
    w.paragraph(
      "DRAFT NOTICE: This document was generated from template text that still needs legal review and verified company details. Do not rely on it as a legally binding contract until MIRAI staff confirm the official text.",
      { size: 8.5, color: RED, font: w.bold }
    );
  }

  drawFooters(w.doc, w.regular, input.draft, `${companyName} • ${input.title} • Ref ${input.reference}`);
  return Buffer.from(await w.doc.save());
}

export async function generateCommitmentLetterPdf(input: CommitmentLetterPdfInput): Promise<Buffer> {
  const w = await PdfWriter.create();
  const beneficiary = input.bank.beneficiaryName || "[BENEFICIARY TO BE CONFIRMED]";
  const bankName = input.bank.bankName || "[BANK TO BE CONFIRMED]";
  const account = input.bank.accountNumber || "[ACCOUNT NUMBER TO BE CONFIRMED]";
  const swift = input.bank.swiftCode || "[SWIFT TO BE CONFIRMED]";
  const routing = input.bank.routingNumber || "Not provided";
  const memo = input.bank.referenceMemo || input.reference;
  const fullName = input.investor.fullName;

  w.text("STRICTLY CONFIDENTIAL", { size: 8.5, font: w.bold, color: RED });
  w.y -= 2;
  w.text("COMMITMENT CONFIRMATION", { size: 19, font: w.bold, color: NAVY });
  w.text("PRO FORMA — FOR BANKING VERIFICATION OF SOURCE OF FUNDS", {
    size: 9.5,
    font: w.bold,
    color: GOLD,
    gap: 3,
  });
  w.text(`Issued by: ${input.companyName}`, { size: 9.5, color: NAVY });
  w.text(`Reference: ${input.reference}`, { size: 8.5, color: SLATE });
  w.text(`Date generated: ${formatPdfDate(input.generatedAt)}`, { size: 8.5, color: SLATE });
  w.rule();
  if (input.draft) w.draftBanner();

  w.heading("1. Investor details");
  w.keyValue("Full legal name", fullName);
  w.keyValue("Nationality / country of residence", input.investor.nationality);
  w.keyValue("Identification", `${input.investor.documentType} — ${input.investor.idNumber}`);

  w.heading("2. Commitment details");
  w.keyValue(
    "Issuing entity",
    `${input.companyName}${input.companyRegistration ? ` (registration ${input.companyRegistration})` : ""}`
  );
  w.keyValue("Instrument", input.instrument);
  w.keyValue("Committed amount", formatUsd(input.committedAmountUsd));
  w.keyValue("Reservation agreement date", input.agreementDate);
  w.keyValue("Expected funding date", input.expectedFundingDate);
  w.keyValue("Purpose of funds", input.purposeOfFunds);

  w.heading("3. Designated remittance account");
  w.keyValue("Beneficiary name", beneficiary);
  w.keyValue("Bank name", bankName);
  w.keyValue("Account number / IBAN", account);
  w.keyValue("ABA routing number", routing);
  w.keyValue("SWIFT / BIC", swift);
  w.keyValue("Payment reference / memo", memo);

  w.heading("4. Verification");
  w.paragraph(
    `This letter is issued for banking verification of source of funds. The Investor's bank may verify its authenticity with ${input.companyName} by quoting reference ${input.reference}.${
      input.companyContact ? ` Contact: ${input.companyContact}.` : ""
    }${input.companyAddress ? ` Address: ${input.companyAddress}.` : ""}`,
    { size: 9.5 }
  );
  w.paragraph(
    "This letter is a pro forma confirmation. It is not a receipt for payment. Payment is confirmed only after MIRAI staff verify the wire receipt in the buyer portal.",
    { size: 8.8, color: SLATE, font: w.italic }
  );

  // Signed blocks. Add a page when there is not enough room.
  w.ensure(150);
  w.heading("Signatures");
  const blockTop = w.y;
  const leftX = MARGIN;
  const rightX = MARGIN + CONTENT_WIDTH / 2 + 14;
  const blockWidth = CONTENT_WIDTH / 2 - 14;

  w.page.drawText("For the Company", { x: leftX, y: blockTop - 9, size: 9, font: w.bold, color: SLATE });
  w.page.drawText(input.companyName, { x: leftX, y: blockTop - 24, size: 9.5, font: w.bold, color: NAVY });
  w.page.drawText(input.signatoryName, { x: leftX, y: blockTop - 39, size: 9.5, color: NAVY });
  w.page.drawText(input.signatoryTitle, { x: leftX, y: blockTop - 52, size: 9, color: SLATE });
  w.page.drawText(`Date: ${formatPdfDate(input.generatedAt)}`, {
    x: leftX,
    y: blockTop - 66,
    size: 9,
    color: SLATE,
  });
  w.page.drawLine({
    start: { x: leftX, y: blockTop - 30 },
    end: { x: leftX + Math.min(190, blockWidth), y: blockTop - 30 },
    thickness: 0.5,
    color: rgb(0.75, 0.78, 0.82),
  });
  w.page.drawText("Authorised signatory (company record)", {
    x: leftX,
    y: blockTop - 78,
    size: 7.5,
    font: w.italic,
    color: SLATE,
  });

  w.page.drawText("Investor", { x: rightX, y: blockTop - 9, size: 9, font: w.bold, color: SLATE });
  const signature = await embedSignature(w, input.signaturePng, Math.min(170, blockWidth), 50);
  w.page.drawImage(signature.image, {
    x: rightX,
    y: blockTop - 14 - signature.height,
    width: signature.width,
    height: signature.height,
  });
  w.page.drawLine({
    start: { x: rightX, y: blockTop - 16 - signature.height },
    end: { x: rightX + Math.min(190, blockWidth), y: blockTop - 16 - signature.height },
    thickness: 0.5,
    color: rgb(0.75, 0.78, 0.82),
  });
  w.page.drawText(fullName, { x: rightX, y: blockTop - 32 - signature.height, size: 9.5, font: w.bold, color: NAVY });
  w.page.drawText(`Date: ${formatPdfDate(input.generatedAt)}`, {
    x: rightX,
    y: blockTop - 45 - signature.height,
    size: 9,
    color: SLATE,
  });
  w.y = blockTop - 100 - signature.height;

  // Annex page (page 2).
  w.newPage();
  w.text("ANNEX A — REMITTANCE INSTRUCTIONS & VERIFICATION SUMMARY", {
    size: 12.5,
    font: w.bold,
    color: NAVY,
    gap: 4,
  });
  w.text(`Reference: ${input.reference} • Investor: ${fullName}`, { size: 9, color: SLATE, gap: 4 });
  w.rule();
  if (input.draft) w.draftBanner();

  w.heading("Payment summary");
  w.keyValue("Committed amount", formatUsd(input.committedAmountUsd));
  w.keyValue("Currency", input.currency);
  w.keyValue("Beneficiary name", beneficiary);
  w.keyValue("Bank name", bankName);
  w.keyValue("Account number / IBAN", account);
  w.keyValue("SWIFT / BIC", swift);
  w.keyValue("ABA routing number", routing);
  w.keyValue("Payment reference / memo", memo);
  w.keyValue("Expected funding date", input.expectedFundingDate);

  w.heading("Instructions for the Investor and the bank");
  const steps = [
    "Check that the committed amount in this letter equals the locked amount shown in your MIRAI buyer dashboard.",
    "Check that the designated remittance account above is the account you will pay. Do not send funds to any other account, and do not use another person's letter.",
    "Give this PDF and the payment reference/memo to your bank and instruct the wire for the exact committed amount.",
    "Keep your bank's payment confirmation/receipt PDF, then sign in to the MIRAI buyer portal, open Documents, and upload it as payment proof.",
    "MIRAI staff will re-check the receipt. When verified, your dashboard stage becomes Complete and your final password-protected documents become available.",
  ];
  steps.forEach((step, index) => {
    w.paragraph(`${index + 1}. ${step}`, { size: 9.5, gap: 2 });
  });

  w.heading("Important notes");
  w.paragraph(
    "Bank fees, exchange handling and value timing are handled by your bank and are not shown in the buyer portal; confirm them with your bank. This letter is not a receipt and does not confirm that any payment was received. If the amount changed after approval, stop and re-confirm with MIRAI staff before paying.",
    { size: 9, color: SLATE }
  );
  w.paragraph(
    `Issued by ${input.companyName}${input.companyRegistration ? ` (registration ${input.companyRegistration})` : ""}${
      input.companyAddress ? `, ${input.companyAddress}` : ""
    }${input.companyContact ? ` • ${input.companyContact}` : ""}.`,
    { size: 8.5, color: SLATE }
  );
  if (input.draft) {
    w.paragraph(
      "DRAFT NOTICE: This letter was generated from template text and unverified settings. It must not be presented to a bank or used to send money until MIRAI staff complete legal review and enter the official company and bank details.",
      { size: 8.5, color: RED, font: w.bold }
    );
  }

  drawFooters(w.doc, w.regular, input.draft, `${input.companyName} • Commitment confirmation ${input.reference}`);
  return Buffer.from(await w.doc.save());
}

/** Encrypt a generated PDF with the Buyer ID as the opening password. */
export async function protectPdfWithPassword(pdfBytes: Buffer, userPassword: string): Promise<Buffer> {
  const doc = await PDFDocument.load(pdfBytes);
  doc.encrypt({
    userPassword,
    ownerPassword: randomBytes(24).toString("hex"),
    permissions: {
      printing: "highResolution",
      modifying: false,
      copying: true,
      annotating: false,
      fillingForms: false,
      contentAccessibility: true,
      documentAssembly: false,
    },
  });
  return Buffer.from(await doc.save());
}
