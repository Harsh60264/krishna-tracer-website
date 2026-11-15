import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import type { StoreOrder } from '../types';
import {
  customerOrderForIdentity,
  type CustomerIdentity,
} from './customerOrders.js';

const require = createRequire(import.meta.url);
const regularFontPath = require.resolve('@fontsource/noto-serif/files/noto-serif-latin-400-normal.woff');
const boldFontPath = require.resolve('@fontsource/noto-serif/files/noto-serif-latin-700-normal.woff');
const regularExtendedFontPath = require.resolve('@fontsource/noto-serif/files/noto-serif-latin-ext-400-normal.woff');
const boldExtendedFontPath = require.resolve('@fontsource/noto-serif/files/noto-serif-latin-ext-700-normal.woff');

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_LEFT = 48;
const PAGE_RIGHT = PAGE_WIDTH - 48;
const CONTENT_WIDTH = PAGE_RIGHT - PAGE_LEFT;
const CONTENT_BOTTOM = PAGE_HEIGHT - 82;
const BURGUNDY = '#682D42';
const GOLD = '#B58A42';
const INK = '#352D2F';
const MUTED = '#76686A';
const CREAM = '#FBF5EC';

type InvoiceItem = NonNullable<StoreOrder['items']>[number];

export interface CustomerInvoiceLine {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  amount: number;
}

export type CustomerInvoiceAccess =
  | { status: 200; order: StoreOrder; linked: boolean }
  | { status: 401 | 404; order: null; linked: false };

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isFiniteAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function itemsFor(order: StoreOrder): InvoiceItem[] {
  if (order.items?.length) return order.items;
  return [{
    productId: order.productId,
    variantId: order.variantId,
    name: order.item.name,
    variantLabel: order.item.variantLabel,
    quantity: order.item.quantity,
    unit: order.item.unit,
    unitPrice: order.item.unitPrice,
    regularUnitPrice: order.item.regularUnitPrice,
    discountAmount: order.item.discountAmount,
    discountPercent: order.item.discountPercent,
    image: order.item.image,
  }];
}

export function resolveCustomerInvoiceAccess(
  orders: StoreOrder[],
  reference: string,
  identity: CustomerIdentity | null,
): CustomerInvoiceAccess {
  if (!identity) return { status: 401, order: null, linked: false };
  const result = customerOrderForIdentity(orders, reference, identity);
  return result.order
    ? { status: 200, order: result.order, linked: result.linked }
    : { status: 404, order: null, linked: false };
}

export function customerInvoiceLines(order: StoreOrder): CustomerInvoiceLine[] {
  return itemsFor(order).map((item) => {
    const unitPrice = isFiniteAmount(item.unitPrice) ? item.unitPrice : 0;
    const savedDiscount = isFiniteAmount(item.discountAmount) ? item.discountAmount : 0;
    const regularUnitPrice = isFiniteAmount(item.regularUnitPrice) && item.regularUnitPrice >= unitPrice
      ? item.regularUnitPrice
      : unitPrice + savedDiscount;
    const unitDiscount = Math.max(0, regularUnitPrice - unitPrice);
    return {
      name: item.variantLabel ? `${item.name}\n${item.variantLabel}` : item.name,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: regularUnitPrice,
      discount: roundMoney(unitDiscount * item.quantity),
      amount: roundMoney(unitPrice * item.quantity),
    };
  });
}

export function customerInvoiceFilename(reference: string): string {
  const safeReference = reference.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 100) || 'order';
  return `Krishna-Tracer-${safeReference}.pdf`;
}

export function customerInvoiceTotalLabel(order: StoreOrder): string {
  return order.paymentStatus === 'PAID' ? 'Amount paid' : 'Total due';
}

function moneyNumber(value: number): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function paymentStatusLabel(status: StoreOrder['paymentStatus']): string {
  return status
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function drawMoney(
  doc: PDFKit.PDFDocument,
  value: number,
  x: number,
  y: number,
  width: number,
  options: { font?: string; extendedFont?: string; size?: number; color?: string } = {},
): void {
  const font = options.font || 'InvoiceRegular';
  const extendedFont = options.extendedFont || 'InvoiceRegularExtended';
  const size = options.size || 10;
  const number = moneyNumber(value);
  doc.font(extendedFont).fontSize(size);
  const symbolWidth = doc.widthOfString('₹');
  doc.font(font).fontSize(size);
  const numberWidth = doc.widthOfString(number);
  const startX = x + width - symbolWidth - numberWidth;
  doc.fillColor(options.color || INK);
  doc.font(extendedFont).fontSize(size).text('₹', startX, y, { lineBreak: false });
  doc.font(font).fontSize(size).text(number, startX + symbolWidth, y, { lineBreak: false });
}

function drawPageFrame(doc: PDFKit.PDFDocument): void {
  doc.save();
  doc.rect(26, 26, PAGE_WIDTH - 52, PAGE_HEIGHT - 52)
    .lineWidth(0.75)
    .stroke(GOLD);
  doc.restore();
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  const columns = {
    item: { x: PAGE_LEFT + 10, width: 194 },
    quantity: { x: PAGE_LEFT + 208, width: 42 },
    unitPrice: { x: PAGE_LEFT + 252, width: 83 },
    discount: { x: PAGE_LEFT + 337, width: 75 },
    amount: { x: PAGE_LEFT + 414, width: CONTENT_WIDTH - 424 },
  };
  doc.rect(PAGE_LEFT, y, CONTENT_WIDTH, 30).fill(CREAM);
  doc.rect(PAGE_LEFT, y, CONTENT_WIDTH, 30).lineWidth(0.65).stroke(GOLD);
  doc.font('InvoiceBold').fontSize(10).fillColor(BURGUNDY);
  doc.text('Item', columns.item.x, y + 9, { width: columns.item.width });
  doc.text('Qty', columns.quantity.x, y + 9, { width: columns.quantity.width, align: 'center' });
  doc.text('Unit price', columns.unitPrice.x, y + 9, { width: columns.unitPrice.width, align: 'right' });
  doc.text('Discount', columns.discount.x, y + 9, { width: columns.discount.width, align: 'right' });
  doc.text('Amount', columns.amount.x, y + 9, { width: columns.amount.width, align: 'right' });
  return y + 30;
}

function drawFirstPageHeader(doc: PDFKit.PDFDocument, logo: Buffer): number {
  drawPageFrame(doc);
  doc.image(logo, PAGE_LEFT + 8, 48, { fit: [66, 66] });
  doc.moveTo(PAGE_LEFT + 86, 50).lineTo(PAGE_LEFT + 86, 113).lineWidth(1).stroke(GOLD);
  doc.font('InvoiceBold').fontSize(23).fillColor(BURGUNDY);
  doc.text('Krishna Tracer', PAGE_LEFT + 102, 57, { width: 235, lineBreak: false });
  doc.font('InvoiceRegular').fontSize(11).fillColor(MUTED);
  doc.text('Tilak Nagar, New Delhi', PAGE_LEFT + 102, 86, { width: 235, lineBreak: false });
  doc.font('InvoiceBold').fontSize(20).fillColor(BURGUNDY);
  doc.text('INVOICE', PAGE_RIGHT - 130, 61, { width: 125, align: 'right', lineBreak: false });
  doc.moveTo(PAGE_LEFT, 129).lineTo(PAGE_RIGHT, 129).lineWidth(0.8).stroke(GOLD);
  return 146;
}

function drawContinuedPageHeader(doc: PDFKit.PDFDocument, order: StoreOrder): number {
  drawPageFrame(doc);
  doc.font('InvoiceBold').fontSize(16).fillColor(BURGUNDY);
  doc.text('Krishna Tracer · Invoice continued', PAGE_LEFT + 8, 47, { width: CONTENT_WIDTH - 16 });
  doc.font('InvoiceRegular').fontSize(9).fillColor(MUTED);
  doc.text(`Order no. ${order.reference}`, PAGE_LEFT + 8, 70, { width: CONTENT_WIDTH - 16 });
  doc.moveTo(PAGE_LEFT, 94).lineTo(PAGE_RIGHT, 94).lineWidth(0.8).stroke(GOLD);
  return 108;
}

function drawBillingDetails(doc: PDFKit.PDFDocument, order: StoreOrder, y: number): number {
  const address = order.address;
  const location = [
    address.address,
    address.landmark?.trim(),
    [address.pinCode, address.city, address.state, 'India'].filter(Boolean).join(', '),
    address.mobile ? `Phone: ${address.mobile}` : '',
    address.email ? `Email: ${address.email}` : '',
  ].filter((line): line is string => Boolean(line));
  const detailsHeight = location.reduce((total, line) => {
    doc.font('InvoiceRegular').fontSize(9);
    return total + Math.max(12, doc.heightOfString(line, { width: CONTENT_WIDTH - 34 }) + 2);
  }, 0);
  const blockHeight = 48 + detailsHeight;
  doc.roundedRect(PAGE_LEFT, y, CONTENT_WIDTH, blockHeight, 2).fill(CREAM);
  doc.font('InvoiceBold').fontSize(10).fillColor(BURGUNDY);
  doc.text('Bill to', PAGE_LEFT + 12, y + 9);
  doc.font('InvoiceBold').fontSize(12).fillColor(INK);
  doc.text(address.fullName, PAGE_LEFT + 12, y + 25, { width: CONTENT_WIDTH - 24 });
  let detailY = y + 44;
  doc.font('InvoiceRegular').fontSize(9).fillColor(INK);
  for (const line of location) {
    const height = Math.max(12, doc.heightOfString(line, { width: CONTENT_WIDTH - 24 }) + 2);
    doc.text(line, PAGE_LEFT + 12, detailY, { width: CONTENT_WIDTH - 24 });
    detailY += height;
  }
  return y + blockHeight;
}

function drawOrderMetadata(doc: PDFKit.PDFDocument, order: StoreOrder, y: number): number {
  const invoiceNumber = order.invoiceNumber?.trim() || order.reference;
  const orderDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const rows = [
    ['Invoice no.', invoiceNumber],
    ['Order no.', order.reference],
    ['Order date', orderDate],
  ];
  rows.forEach(([label, value], index) => {
    const rowY = y + index * 21;
    doc.font('InvoiceBold').fontSize(10).fillColor(BURGUNDY);
    doc.text(label, PAGE_LEFT + 4, rowY, { width: 86 });
    doc.font('InvoiceRegular').fontSize(10).fillColor(INK);
    doc.text(':', PAGE_LEFT + 92, rowY);
    doc.text(value, PAGE_LEFT + 106, rowY, { width: CONTENT_WIDTH - 110, lineBreak: false });
  });
  return y + rows.length * 21 + 9;
}

function drawInvoiceRow(
  doc: PDFKit.PDFDocument,
  line: CustomerInvoiceLine,
  y: number,
): number {
  const columns = {
    item: { x: PAGE_LEFT + 10, width: 194 },
    quantity: { x: PAGE_LEFT + 208, width: 42 },
    unitPrice: { x: PAGE_LEFT + 252, width: 83 },
    discount: { x: PAGE_LEFT + 337, width: 75 },
    amount: { x: PAGE_LEFT + 414, width: CONTENT_WIDTH - 424 },
  };
  const itemText = line.name.slice(0, 500);
  doc.font('InvoiceRegular').fontSize(9);
  const itemHeight = doc.heightOfString(itemText, { width: columns.item.width, lineGap: 1 });
  const rowHeight = Math.max(31, itemHeight + 15);
  doc.rect(PAGE_LEFT, y, CONTENT_WIDTH, rowHeight).lineWidth(0.45).stroke('#D9C8AA');
  doc.font('InvoiceRegular').fontSize(9).fillColor(INK);
  doc.text(itemText, columns.item.x, y + 8, { width: columns.item.width, lineGap: 1 });
  doc.text(`${line.quantity} ${line.unit}`, columns.quantity.x, y + 9, { width: columns.quantity.width, align: 'center' });
  drawMoney(doc, line.unitPrice, columns.unitPrice.x, y + 9, columns.unitPrice.width, { size: 8.5 });
  if (line.discount > 0) {
    drawMoney(doc, line.discount, columns.discount.x, y + 9, columns.discount.width, { size: 8.5 });
  } else {
    doc.font('InvoiceRegular').fontSize(9).fillColor(MUTED);
    doc.text('—', columns.discount.x, y + 9, { width: columns.discount.width, align: 'right' });
  }
  drawMoney(doc, line.amount, columns.amount.x, y + 9, columns.amount.width, { size: 8.5 });
  return y + rowHeight;
}

function drawInvoiceSummary(doc: PDFKit.PDFDocument, order: StoreOrder, y: number): number {
  const left = PAGE_RIGHT - 225;
  const labelWidth = 120;
  const valueX = left + 120;
  const valueWidth = PAGE_RIGHT - valueX - 6;
  const rows: Array<[string, number]> = [
    ['Subtotal', order.subtotal],
    ['Delivery', order.deliveryCharge],
  ];
  if (order.taxAmount > 0) rows.push(['Tax', order.taxAmount]);
  rows.forEach(([label, value], index) => {
    const rowY = y + index * 20;
    doc.font('InvoiceRegular').fontSize(10).fillColor(INK);
    doc.text(label, left, rowY, { width: labelWidth });
    drawMoney(doc, value, valueX, rowY, valueWidth, { size: 10 });
  });
  const totalY = y + rows.length * 20 + 10;
  doc.moveTo(left, totalY).lineTo(PAGE_RIGHT, totalY).lineWidth(0.8).stroke(GOLD);
  doc.rect(left, totalY + 9, PAGE_RIGHT - left, 36).fill(BURGUNDY);
  const totalLabel = customerInvoiceTotalLabel(order);
  doc.font('InvoiceBold').fontSize(13).fillColor('#FFF8EE');
  doc.text(totalLabel, left + 10, totalY + 19, { width: 118 });
  drawMoney(doc, order.total, valueX, totalY + 18, valueWidth - 8, {
    font: 'InvoiceBold',
    extendedFont: 'InvoiceBoldExtended',
    size: 13,
    color: '#FFF8EE',
  });
  return totalY + 57;
}

function drawPaymentDetails(doc: PDFKit.PDFDocument, order: StoreOrder, y: number): number {
  doc.font('InvoiceBold').fontSize(10).fillColor(BURGUNDY);
  doc.text('Payment method', PAGE_LEFT + 2, y, { width: 108 });
  doc.font('InvoiceRegular').fontSize(10).fillColor(INK);
  doc.text(':', PAGE_LEFT + 112, y);
  doc.text(order.paymentMethod || 'Cashfree', PAGE_LEFT + 126, y, { width: CONTENT_WIDTH - 130 });

  doc.font('InvoiceBold').fontSize(10).fillColor(BURGUNDY);
  doc.text('Payment status', PAGE_LEFT + 2, y + 21, { width: 108 });
  doc.font('InvoiceRegular').fontSize(10).fillColor(INK);
  doc.text(':', PAGE_LEFT + 112, y + 21);
  doc.text(paymentStatusLabel(order.paymentStatus), PAGE_LEFT + 126, y + 21, { width: CONTENT_WIDTH - 130 });
  return y + 42;
}

function addFooter(doc: PDFKit.PDFDocument): void {
  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index += 1) {
    doc.switchToPage(range.start + index);
    doc.moveTo(PAGE_LEFT, PAGE_HEIGHT - 57).lineTo(PAGE_RIGHT, PAGE_HEIGHT - 57).lineWidth(0.45).stroke('#D9C8AA');
    doc.font('InvoiceRegular').fontSize(8).fillColor(MUTED);
    doc.text('Krishna Tracer · Tilak Nagar, New Delhi', PAGE_LEFT, PAGE_HEIGHT - 48, {
      width: CONTENT_WIDTH / 2,
      lineBreak: false,
    });
    doc.text(`Page ${index + 1} of ${range.count}`, PAGE_LEFT + CONTENT_WIDTH / 2, PAGE_HEIGHT - 48, {
      width: CONTENT_WIDTH / 2,
      align: 'right',
      lineBreak: false,
    });
  }
}

export function createCustomerInvoicePdf(order: StoreOrder, logo: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      autoFirstPage: false,
      bufferPages: true,
      info: {
        Title: `Krishna Tracer invoice ${order.invoiceNumber?.trim() || order.reference}`,
        Author: 'Krishna Tracer',
        Subject: `Order ${order.reference}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.once('error', reject);
    doc.once('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('InvoiceRegular', regularFontPath);
    doc.registerFont('InvoiceBold', boldFontPath);
    doc.registerFont('InvoiceRegularExtended', regularExtendedFontPath);
    doc.registerFont('InvoiceBoldExtended', boldExtendedFontPath);

    doc.addPage();
    let y = drawFirstPageHeader(doc, logo);
    y = drawOrderMetadata(doc, order, y);
    y = drawBillingDetails(doc, order, y) + 18;
    y = drawTableHeader(doc, y);

    const lines = customerInvoiceLines(order);
    for (const line of lines) {
      doc.font('InvoiceRegular').fontSize(9);
      const rowHeight = Math.max(31, doc.heightOfString(line.name.slice(0, 500), { width: 194, lineGap: 1 }) + 15);
      if (y + rowHeight > CONTENT_BOTTOM) {
        doc.addPage();
        y = drawContinuedPageHeader(doc, order);
        y = drawTableHeader(doc, y);
      }
      y = drawInvoiceRow(doc, line, y);
    }

    const summaryHeight = 45 + (order.taxAmount > 0 ? 20 : 0) + 57 + 42 + 16;
    if (y + summaryHeight > CONTENT_BOTTOM) {
      doc.addPage();
      y = drawContinuedPageHeader(doc, order) + 12;
    } else {
      y += 14;
    }
    y = drawInvoiceSummary(doc, order, y);
    if (y + 42 > CONTENT_BOTTOM) {
      doc.addPage();
      y = drawContinuedPageHeader(doc, order) + 14;
    } else {
      y += 12;
    }
    drawPaymentDetails(doc, order, y);
    addFooter(doc);
    doc.end();
  });
}
