import React, { useRef, useState } from 'react';
import { Download, Printer, Share2, X } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { useApp } from '@/context/AppContext';
import { formatDateIST, formatINR, formatTimeIST } from '@/lib/format';
import { Button, Select } from '@/components/ui';
import type { Invoice, InvoiceStyle, Language, PaperSize } from '@/types/database';

export function InvoiceModal({
  invoice,
  onClose
}: {
  invoice: Invoice | null;
  onClose: () => void;
}) {
  const { business, settings, addToast } = useApp();
  const printRef = useRef<HTMLDivElement>(null);

  const [invLang, setInvLang] = useState<Language>(
    invoice?.invoice_language ?? settings?.default_invoice_language ?? 'gu'
  );
  const [style, setStyle] = useState<InvoiceStyle>(settings?.default_invoice_style ?? 'traditional');
  const [paperSize, setPaperSize] = useState<PaperSize>(settings?.printer_paper_size ?? 'A4');
  const [downloading, setDownloading] = useState(false);

  if (!invoice) return null;

  const isGu = invLang === 'gu';
  const isThermal = paperSize === '58mm' || paperSize === '80mm';

  const labels = isGu
    ? {
        billNo: 'બિલ નં.',
        date: 'તારીખ',
        time: 'સમય',
        customer: 'ગ્રાહકનું નામ',
        mobile: 'મોબાઈલ',
        address: 'સરનામું',
        sr: 'ક્રમ',
        item: 'આઈટમ',
        box: 'બોક્સ',
        kg: 'કિલો',
        rate: 'ભાવ',
        amount: 'રકમ',
        subtotal: 'પેટા કુલ',
        discount: 'વળતર',
        tax: 'ટેક્સ',
        grandTotal: 'કુલ રકમ',
        paid: 'જમા રકમ',
        due: 'બાકી રકમ',
        method: 'ચુકવણી',
        terms: 'નિયમો અને શરતો',
        receiverSign: 'લેનારની સહી',
        authSign: `${business?.name_gu || 'માઁ મેજીક ગૃહ ઉદ્યોગ'} વતી`,
        cancelled: 'રદ કરેલ'
      }
    : {
        billNo: 'Bill No.',
        date: 'Date',
        time: 'Time',
        customer: 'Customer Name',
        mobile: 'Mobile',
        address: 'Address',
        sr: 'Sr. No.',
        item: 'Item',
        box: 'Box',
        kg: 'Kg',
        rate: 'Rate',
        amount: 'Amount',
        subtotal: 'Subtotal',
        discount: 'Discount',
        tax: 'Tax',
        grandTotal: 'Grand Total',
        paid: 'Paid Amount',
        due: 'Balance Due',
        method: 'Payment Method',
        terms: 'Terms & Conditions',
        receiverSign: "Receiver's Signature",
        authSign: `For ${business?.name_en || 'Maa Majic Gruh Udyog'}`,
        cancelled: 'CANCELLED'
      };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!printRef.current) return;
    setDownloading(true);
    try {
      const canvas = await html2canvas(printRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });
      const imgData = canvas.toDataURL('image/png');
      const format = paperSize === 'A5' ? 'a5' : 'a4';
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, imgHeight);
      pdf.save(`${invoice.bill_number}.pdf`);
      addToast('success', `Downloaded ${invoice.bill_number}.pdf`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'PDF generation failed');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    const text = `${business?.name_gu} (${business?.name_en})\n${labels.billNo}: ${invoice.bill_number}\n${labels.date}: ${formatDateIST(invoice.created_at)}\n${labels.customer}: ${invoice.customer_name_snapshot}\n${labels.grandTotal}: ${formatINR(invoice.grand_total)}\n${labels.paid}: ${formatINR(invoice.paid_amount)}\n${labels.due}: ${formatINR(invoice.due_amount)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: invoice.bill_number, text });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(text);
    addToast('info', 'Invoice summary copied to clipboard!');
  };

  const paperClass =
    paperSize === '58mm'
      ? 'paper-58mm max-w-[58mm]'
      : paperSize === '80mm'
      ? 'paper-80mm max-w-[80mm]'
      : paperSize === 'A5'
      ? 'paper-A5 max-w-[148mm]'
      : 'paper-A4 max-w-[210mm]';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-2 sm:p-6">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 shadow-lg dark:bg-gray-900">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={invLang} onChange={(e) => setInvLang(e.target.value as Language)}>
            <option value="gu">ગુજરાતી બિલ</option>
            <option value="en">English Invoice</option>
          </Select>
          <Select value={style} onChange={(e) => setStyle(e.target.value as InvoiceStyle)}>
            <option value="traditional">Traditional Maroon</option>
            <option value="modern">Modern Clean</option>
          </Select>
          <Select value={paperSize} onChange={(e) => setPaperSize(e.target.value as PaperSize)}>
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="80mm">80mm Thermal</option>
            <option value="58mm">58mm Thermal</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void handleShare()}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleDownloadPdf()} disabled={downloading}>
            <Download className="h-4 w-4" />
            {downloading ? '...' : 'PDF'}
          </Button>
          <Button size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <div
        ref={printRef}
        className={`print-sheet relative mx-auto bg-white p-5 text-gray-900 shadow-xl ${paperClass} ${
          style === 'traditional' ? 'border-2 border-maroon-800' : 'border border-gray-300 rounded-lg'
        } ${isThermal ? 'p-2 text-xs' : 'sm:p-8'}`}
      >
        {invoice.status === 'cancelled' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-xl border-4 border-red-600/40 px-6 py-2 text-4xl font-black tracking-widest text-red-600/35">
              {labels.cancelled}
            </span>
          </div>
        )}

        {/* Header */}
        <div
          className={`pb-3 text-center ${
            style === 'traditional' ? 'border-b-2 border-maroon-800' : 'border-b border-gray-300'
          }`}
        >
          <div className="flex items-center justify-center gap-3">
            {business?.logo_url && (
              <img src={business.logo_url} alt="Logo" className="h-12 w-12 rounded object-contain" />
            )}
            <div>
              <h2
                className={`font-bold ${isThermal ? 'text-base' : 'text-2xl'} ${
                  style === 'traditional' ? 'text-maroon-800' : 'text-gray-900'
                }`}
              >
                {isGu ? business?.name_gu : business?.name_en}
              </h2>
              <p className="text-xs font-medium text-gray-600">
                {isGu ? business?.name_en : business?.name_gu} • {business?.category}
              </p>
            </div>
          </div>

          {settings?.address && <p className="mt-1 text-xs text-gray-700">{settings.address}</p>}
          <div className="mt-1 flex flex-wrap justify-center gap-3 text-xs font-medium text-gray-800">
            {settings?.mobile_1 && <span>Mo: {settings.mobile_1}</span>}
            {settings?.mobile_2 && <span>Mo: {settings.mobile_2}</span>}
            {settings?.gst_number && <span>GSTIN: {settings.gst_number}</span>}
          </div>
        </div>

        {/* Bill & Customer Meta */}
        <div className="my-3 grid grid-cols-2 gap-2 text-xs">
          <div className="space-y-0.5">
            <div>
              <span className="font-semibold">{labels.customer}:</span> {invoice.customer_name_snapshot}
            </div>
            {invoice.customer_mobile_snapshot && (
              <div>
                <span className="font-semibold">{labels.mobile}:</span> {invoice.customer_mobile_snapshot}
              </div>
            )}
            {invoice.customer_address_snapshot && (
              <div>
                <span className="font-semibold">{labels.address}:</span> {invoice.customer_address_snapshot}
              </div>
            )}
          </div>
          <div className="space-y-0.5 text-right">
            <div>
              <span className="font-semibold">{labels.billNo}:</span>{' '}
              <span className="font-bold text-maroon-800">{invoice.bill_number}</span>
            </div>
            <div>
              <span className="font-semibold">{labels.date}:</span> {formatDateIST(invoice.created_at)}
            </div>
            <div>
              <span className="font-semibold">{labels.time}:</span> {formatTimeIST(invoice.created_at)}
            </div>
          </div>
        </div>

        {/* Items Table (Exact requested 6-column structure) */}
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr
              className={
                style === 'traditional'
                  ? 'bg-maroon-800 text-white'
                  : 'bg-gray-100 text-gray-900 border-y border-gray-300'
              }
            >
              <th className="border border-maroon-800/30 px-1.5 py-1.5 text-center">{labels.sr}</th>
              <th className="border border-maroon-800/30 px-2 py-1.5 text-left">{labels.item}</th>
              <th className="border border-maroon-800/30 px-1.5 py-1.5 text-right">{labels.box}</th>
              <th className="border border-maroon-800/30 px-1.5 py-1.5 text-right">{labels.kg}</th>
              <th className="border border-maroon-800/30 px-1.5 py-1.5 text-right">{labels.rate}</th>
              <th className="border border-maroon-800/30 px-2 py-1.5 text-right">{labels.amount}</th>
            </tr>
          </thead>
          <tbody>
            {(invoice.items ?? []).map((item, idx) => (
              <tr key={item.id || idx} className="border-b border-gray-200">
                <td className="border border-gray-200 px-1.5 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-gray-200 px-2 py-1.5">
                  <div className="font-medium">
                    {isGu ? item.product_name_gu_snapshot : item.product_name_en_snapshot}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    {item.quantity} {item.unit}
                  </div>
                </td>
                <td className="border border-gray-200 px-1.5 py-1.5 text-right">
                  {item.box_count > 0 ? item.box_count : '-'}
                </td>
                <td className="border border-gray-200 px-1.5 py-1.5 text-right">
                  {item.kg_weight > 0 ? item.kg_weight : '-'}
                </td>
                <td className="border border-gray-200 px-1.5 py-1.5 text-right">
                  {formatINR(item.unit_price)}
                </td>
                <td className="border border-gray-200 px-2 py-1.5 text-right font-semibold">
                  {formatINR(item.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex flex-col items-end space-y-1 text-xs">
          <div className="flex w-52 justify-between">
            <span>{labels.subtotal}:</span>
            <span>{formatINR(invoice.subtotal)}</span>
          </div>
          {invoice.discount_amount > 0 && (
            <div className="flex w-52 justify-between text-emerald-700">
              <span>{labels.discount}:</span>
              <span>-{formatINR(invoice.discount_amount)}</span>
            </div>
          )}
          {invoice.tax_amount > 0 && (
            <div className="flex w-52 justify-between">
              <span>{labels.tax}:</span>
              <span>{formatINR(invoice.tax_amount)}</span>
            </div>
          )}
          <div
            className={`flex w-52 justify-between border-t pt-1 text-sm font-bold ${
              style === 'traditional' ? 'border-maroon-800 text-maroon-900' : 'border-gray-400'
            }`}
          >
            <span>{labels.grandTotal}:</span>
            <span>{formatINR(invoice.grand_total)}</span>
          </div>
          <div className="flex w-52 justify-between">
            <span>{labels.paid}:</span>
            <span>{formatINR(invoice.paid_amount)}</span>
          </div>
          {invoice.due_amount > 0 && (
            <div className="flex w-52 justify-between font-semibold text-red-700">
              <span>{labels.due}:</span>
              <span>{formatINR(invoice.due_amount)}</span>
            </div>
          )}
          <div className="text-[11px] text-gray-600">
            {labels.method}: <span className="uppercase">{invoice.payment_method}</span>
          </div>
        </div>

        {/* Footer: Terms & Signatures */}
        {!isThermal && (
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-gray-300 pt-4 text-xs">
            <div>
              <div className="font-semibold text-maroon-800">{labels.terms}:</div>
              <p className="mt-1 whitespace-pre-line text-[11px] text-gray-600">
                {isGu ? settings?.terms_gu : settings?.terms_en}
              </p>
            </div>
            <div className="flex flex-col justify-between text-right">
              <div className="h-10" />
              <div className="flex justify-between gap-4 border-t border-dashed border-gray-400 pt-1 text-[11px]">
                <span>{labels.receiverSign}</span>
                <span className="font-semibold">{labels.authSign}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
