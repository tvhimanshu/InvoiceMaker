import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { pdfFileName, renderInvoiceHtml, type Invoice, type Settings } from '@invoicemaker/core';

// A4 in points (72 PPI); the template itself has zero page margins like the old mPDF output.
const A4 = { width: 595, height: 842, margins: { left: 0, top: 0, right: 0, bottom: 0 } };

/** Renders the PDF, stores a copy in the app's Invoices folder, and opens the share sheet. */
export async function sharePdf(invoice: Invoice, settings: Settings): Promise<string> {
  // Take the bytes as base64 and write our own copy: the print output folder is not
  // always readable through expo-file-system (e.g. in Expo Go).
  const { base64 } = await Print.printToFileAsync({ html: renderInvoiceHtml(invoice, settings), base64: true, ...A4 });
  if (!base64) throw new Error('PDF generation returned no data.');
  const dir = new Directory(Paths.document, 'Invoices');
  if (!dir.exists) dir.create();
  const target = new File(dir, pdfFileName(invoice));
  if (target.exists) target.delete();
  target.create();
  target.writeSync(base64, { encoding: 'base64' });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(target.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Invoice ${invoice.invoiceNo}` });
  }
  return target.uri;
}

/** Opens the system print preview (also lets the user save as PDF). */
export async function printPreview(invoice: Invoice, settings: Settings): Promise<void> {
  await Print.printAsync({ html: renderInvoiceHtml(invoice, settings), ...A4 });
}
