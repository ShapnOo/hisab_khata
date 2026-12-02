"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";

export interface PdfAttachmentPagesProps {
  url: string;
  attachmentIndex: number;
  totalAttachments: number;
  submissionNo: string;
  attachmentTitle: string;
  supplierName: string;
  purchaseNo: string;
  purchaseDate: string;
  fileSizeText: string;
  originalFilename: string;
}

interface RenderedPage {
  pageNumber: number;
  dataUrl: string;
}

export function PdfAttachmentPages({
  url,
  attachmentIndex,
  totalAttachments,
  submissionNo,
  attachmentTitle,
  supplierName,
  purchaseNo,
  purchaseDate,
  fileSizeText,
  originalFilename,
}: PdfAttachmentPagesProps) {
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderPdf() {
      try {
        setLoading(true);
        setErrorMsg(null);

        const response = await fetch(url, { credentials: "include" });
        if (!response.ok) {
          throw new Error(`Failed to fetch PDF (${response.status})`);
        }
        const buffer = await response.arrayBuffer();

        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const pdf = await loadingTask.promise;

        const rendered: RenderedPage[] = [];
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) continue;

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          await page.render({
            canvas,
            canvasContext: context,
            viewport,
          }).promise;

          rendered.push({
            pageNumber: pageNum,
            dataUrl: canvas.toDataURL("image/png"),
          });
        }

        if (!cancelled) {
          setPages(rendered);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Unable to render PDF pages");
          setLoading(false);
        }
      }
    }

    void renderPdf();
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (loading) {
    return (
      <div className="print-page-break rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="border-b border-border pb-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            Attachment {attachmentIndex + 1} of {totalAttachments} · {submissionNo}
          </p>
          <h4 className="text-sm font-bold text-foreground">{attachmentTitle}</h4>
        </div>
        <div className="h-64 rounded-md bg-muted animate-pulse flex items-center justify-center text-xs text-muted-foreground">
          Rendering PDF pages for preview &amp; print...
        </div>
      </div>
    );
  }

  if (errorMsg || pages.length === 0) {
    return (
      <div className="print-page-break rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-start gap-2.5 text-xs">
            <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Attachment {attachmentIndex + 1} of {totalAttachments} · {submissionNo}
              </p>
              <h4 className="text-sm font-bold text-foreground">{attachmentTitle}</h4>
              <p className="text-[11px] text-muted-foreground">
                Supplier: <span className="font-medium text-foreground">{supplierName}</span> ·
                Receive: {purchaseNo} ({purchaseDate}) · {fileSizeText}
              </p>
            </div>
          </div>
          <a
            href={`${url}?download=1`}
            target="_blank"
            rel="noreferrer"
            className="print:hidden inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Download className="size-3.5" />
            Download
          </a>
        </div>
        <div className="rounded-md border border-border bg-muted/20 p-4 text-xs text-muted-foreground">
          {errorMsg ?? "No pages found in PDF."}{" "}
          <a href={url} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
            Open {originalFilename}
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {pages.map((pg) => (
        <div
          key={`${url}-page-${pg.pageNumber}`}
          className="print-page-break rounded-lg border border-border bg-card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-start gap-2.5 text-xs">
              <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Attachment {attachmentIndex + 1} of {totalAttachments}
                  {pages.length > 1 ? ` · PDF Page ${pg.pageNumber} of ${pages.length}` : ""} ·{" "}
                  {submissionNo}
                </p>
                <h4 className="text-sm font-bold text-foreground">{attachmentTitle}</h4>
                <p className="text-[11px] text-muted-foreground">
                  Supplier: <span className="font-medium text-foreground">{supplierName}</span> ·
                  Receive: {purchaseNo} ({purchaseDate}) · {fileSizeText}
                </p>
              </div>
            </div>

            <a
              href={`${url}?download=1`}
              target="_blank"
              rel="noreferrer"
              className="print:hidden inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Download className="size-3.5" />
              Download PDF
            </a>
          </div>

          <div className="flex justify-center rounded-md bg-muted/20 p-2 print:bg-white print:p-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pg.dataUrl}
              alt={`${attachmentTitle} - Page ${pg.pageNumber}`}
              className="max-h-[860px] w-auto max-w-full rounded border border-border/40 object-contain print:max-h-[245mm] print:border-none"
            />
          </div>
        </div>
      ))}
    </>
  );
}
