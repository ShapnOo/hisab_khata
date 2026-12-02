"use client";

import React from "react";
import { BrandLogo } from "@/components/shared/BrandLogo";

export interface ClassicMetaRow {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface ClassicColumn<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  widthClass?: string;
  render: (row: T, index: number) => React.ReactNode;
}

export interface ClassicTotalRow {
  label: string;
  value: string;
  isTotal?: boolean;
  valueClassName?: string;
}

interface ClassicInvoicePaperProps<T> {
  documentTitle: string;
  metaRows: ClassicMetaRow[];
  partyTitle: string;
  partyLines: Array<{ text: string; bold?: boolean; muted?: boolean }>;
  voidBanner?: string | null;
  columns: ClassicColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  commentsTitle?: string;
  commentsContent?: React.ReactNode;
  totals: ClassicTotalRow[];
  leftSignatureLabel?: string;
  rightSignatureLabel?: string;
}

export function ClassicInvoicePaper<T>({
  documentTitle,
  metaRows,
  partyTitle,
  partyLines,
  voidBanner,
  columns,
  rows,
  rowKey,
  commentsTitle = "OTHER COMMENTS",
  commentsContent,
  totals,
  leftSignatureLabel = "Customer Signature",
  rightSignatureLabel = "Authorized Signature",
}: ClassicInvoicePaperProps<T>) {
  return (
    <div className="printable-invoice overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-900 shadow-xs">
      {/* Top Navy Accent Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#243b6b] via-[#334982] to-[#5a76b8]" />

      <div className="p-6 sm:p-8 space-y-5">
        {/* Top Header: Company Info + Document Title & Meta Grid */}
        <div className="flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start justify-between gap-6 pb-2 border-b border-slate-200">
          <div className="space-y-1.5">
            <BrandLogo size="md" />
            <div className="text-[11px] leading-relaxed text-slate-600 pt-0.5">
              <div className="font-medium text-slate-700">Dhaka, Bangladesh</div>
              <div>Inventory &amp; Wholesale / Retail Billing</div>
            </div>
          </div>

          <div className="sm:w-76 print:w-76 space-y-2.5">
            <div className="text-2xl sm:text-[26px] font-black tracking-wider text-[#334982] sm:text-right print:text-right uppercase leading-none">
              {documentTitle}
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <tbody>
                {metaRows.map((m) => (
                  <tr key={m.label} className="border-b border-slate-300 last:border-b-0">
                    <td className="bg-[#f4f6fb] px-2.5 py-1 text-right font-bold uppercase tracking-wide text-slate-600 whitespace-nowrap border-r border-slate-300 w-28">
                      {m.label}
                    </td>
                    <td
                      className={`px-2.5 py-1 text-center font-mono font-semibold text-slate-900 ${
                        m.highlight ? "bg-[#dce3f2] font-extrabold text-[#1e3264]" : "bg-white"
                      }`}
                    >
                      {m.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Void Banner */}
        {voidBanner && (
          <div className="rounded border border-red-400 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {voidBanner}
          </div>
        )}

        {/* Party Block (BILL TO / SUPPLIER / RECEIVED FROM) */}
        <div className="sm:w-1/2 print:w-1/2">
          <div className="bg-[#2c4278] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
            {partyTitle}
          </div>
          <div className="border border-t-0 border-slate-300 bg-[#fafbfd] px-3 py-2.5 text-xs leading-relaxed">
            {partyLines.map((line, i) => (
              <div
                key={i}
                className={
                  line.bold
                    ? "font-bold text-slate-900 text-[13px]"
                    : line.muted
                      ? "text-slate-500 text-[11px]"
                      : "text-slate-700"
                }
              >
                {line.text}
              </div>
            ))}
          </div>
        </div>

        {/* Line Items / Allocations Table (only actual rows, no extra blank rows) */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-[#2c4278] text-white text-[11px] font-bold uppercase tracking-wider">
                {columns.map((col, idx) => (
                  <th
                    key={col.key}
                    className={`py-2 px-3 ${
                      idx < columns.length - 1 ? "border-r border-[#465f9c]" : ""
                    } ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    } ${col.widthClass ?? ""}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="py-4 px-3 text-center text-slate-500 italic"
                  >
                    No line items recorded.
                  </td>
                </tr>
              ) : (
                rows.map((row, rowIdx) => (
                  <tr
                    key={rowKey(row, rowIdx)}
                    className={`border-t border-slate-200 ${
                      rowIdx % 2 === 0 ? "bg-white" : "bg-[#f7f9fc]"
                    }`}
                  >
                    {columns.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className={`py-2.5 px-3 align-top ${
                          colIdx < columns.length - 1 ? "border-r border-slate-200" : ""
                        } ${
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left"
                        }`}
                      >
                        {col.render(row, rowIdx)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Two-Column Section: Comments/Payments + Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-5 items-start pt-1">
          <div className="sm:col-span-7 print:col-span-7 border border-slate-300">
            <div className="bg-[#2c4278] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
              {commentsTitle}
            </div>
            <div className="bg-[#fafbfd] p-3 min-h-[82px] text-[11px] leading-relaxed text-slate-700 space-y-1.5">
              {commentsContent ?? (
                <p className="text-slate-400 italic">No additional comments.</p>
              )}
            </div>
          </div>

          <div className="sm:col-span-5 print:col-span-5">
            <table className="w-full border-collapse text-xs">
              <tbody>
                {totals.map((t) => (
                  <tr key={t.label}>
                    <td
                      className={`py-1.5 pr-3 text-right ${
                        t.isTotal
                          ? "border-t-2 border-[#2c4278] font-extrabold text-slate-900 uppercase"
                          : "text-slate-600 font-medium"
                      }`}
                    >
                      {t.label}
                    </td>
                    <td
                      className={`py-1.5 px-3 text-right font-mono whitespace-nowrap ${
                        t.isTotal
                          ? "border-t-2 border-[#2c4278] border-b-4 border-double bg-[#dce3f2] font-extrabold text-[#1e3264]"
                          : "border border-slate-300 bg-white font-semibold"
                      } ${t.valueClassName ?? ""}`}
                    >
                      {t.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Signatures & Thank You Footer */}
        <div className="grid grid-cols-2 gap-8 pt-7 text-[11px] text-slate-600">
          <div>
            <div className="w-44 border-b border-slate-400 pb-5" />
            <div className="mt-1.5 font-medium">{leftSignatureLabel}</div>
          </div>
          <div className="flex flex-col items-end">
            <div className="w-44 border-b border-slate-400 pb-5" />
            <div className="mt-1.5 font-medium">{rightSignatureLabel}</div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 text-center space-y-0.5">
          <p className="text-[11px] text-slate-500">
            If you have any questions about this document, please contact Hisab Khata.
          </p>
          <p className="text-xs font-extrabold italic text-[#2c4278]">
            Thank You For Your Business!
          </p>
        </div>
      </div>
    </div>
  );
}
