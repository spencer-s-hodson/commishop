"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DownloadIcon, FileTextIcon, Share2Icon } from "lucide-react";

import type { PowerRankingRow } from "@/components/power-rankings-dashboard";
import {
  PowerRankingsShareCard,
  PowerRankingsWriteupPage,
  SHARE_CARD_WIDTH,
  WRITEUP_PAGE_BODY_MAX,
  WriteupBlock,
} from "@/components/power-rankings-share-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { captureElementAsJpeg } from "@/lib/export-element";
import { buildImagePdf } from "@/lib/image-pdf";
import { paginateByHeight } from "@/lib/share-pages";

type SharePdf = { file: File; url: string; previews: string[] };

function slug(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "rankings"
  );
}

function canShareFile(file: File) {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  );
}

/**
 * "Share PDF": renders the rankings card plus write-up pages off-screen and
 * packs them into one PDF. Pages break only between teams, and each PDF page
 * is sized to exactly the rendered page, so nothing is ever cut off. On
 * phones the native share sheet sends it straight to a group chat.
 */
export function PowerRankingsShareButton({
  leagueName,
  editionLabel,
  dateLabel,
  rankings,
  onError,
}: {
  leagueName: string;
  editionLabel: string;
  dateLabel: string;
  rankings: PowerRankingRow[];
  onError: (message: string | null) => void;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [pages, setPages] = useState<number[][] | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pdf, setPdf] = useState<SharePdf | null>(null);
  const [open, setOpen] = useState(false);

  const teamNames = rankings.map((row) => row.name);
  const fileName = `${slug(leagueName)}-power-rankings-${slug(editionLabel)}.pdf`;

  function release(current: SharePdf | null) {
    if (!current) return;
    URL.revokeObjectURL(current.url);
    current.previews.forEach((url) => URL.revokeObjectURL(url));
  }

  async function prepare() {
    const measure = measureRef.current;
    if (!measure || preparing) return;
    onError(null);
    setPreparing(true);

    try {
      await document.fonts.ready;
      const heights = Array.from(
        measure.querySelectorAll<HTMLElement>("[data-writeup-block]"),
      ).map((block) => block.offsetHeight);
      const groups = paginateByHeight(heights, WRITEUP_PAGE_BODY_MAX);
      flushSync(() => setPages(groups));

      const nodes = [
        coverRef.current,
        ...groups.map((_, index) => pageRefs.current[index] ?? null),
      ];
      const captured = [];
      for (const node of nodes) {
        if (!node) throw new Error("Share page didn’t render.");
        captured.push(await captureElementAsJpeg(node));
      }

      const bytes = buildImagePdf(captured);
      const file = new File([bytes], fileName, { type: "application/pdf" });
      const next: SharePdf = {
        file,
        url: URL.createObjectURL(file),
        previews: captured.map((page) => URL.createObjectURL(page.blob)),
      };
      setPdf((previous) => {
        release(previous);
        return next;
      });
      setOpen(true);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : "Couldn’t build the PDF. Try again.",
      );
    } finally {
      setPreparing(false);
    }
  }

  async function share() {
    if (!pdf) return;
    try {
      await navigator.share({
        files: [pdf.file],
        title: `${leagueName} power rankings — ${editionLabel}`,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      onError(error instanceof Error ? error.message : "Share failed.");
    }
  }

  function download() {
    if (!pdf) return;
    const link = document.createElement("a");
    link.href = pdf.url;
    link.download = pdf.file.name;
    link.click();
  }

  const shareable = pdf != null && canShareFile(pdf.file);
  const pageCount = (pages?.length ?? 0) + 1;
  const sizeLabel = pdf ? `${(pdf.file.size / 1024 / 1024).toFixed(1)} MB` : "";

  return (
    <>
      <Button
        size="lg"
        className="gap-1.5 rounded-r-none"
        disabled={preparing}
        onClick={() => {
          void prepare();
        }}
      >
        <FileTextIcon />
        {preparing ? "Building PDF…" : "Share PDF"}
      </Button>

      {/* Off-screen: measuring column + the pages that get captured. */}
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 -left-[40000px] flex w-max items-start gap-10 [&>*]:shrink-0"
      >
        <div
          ref={measureRef}
          style={{ width: SHARE_CARD_WIDTH, padding: "0 56px" }}
        >
          {rankings.map((row, index) => (
            <WriteupBlock
              key={row.teamId}
              row={row}
              teamNames={teamNames}
              first={index === 0}
            />
          ))}
        </div>
        <PowerRankingsShareCard
          ref={coverRef}
          leagueName={leagueName}
          editionLabel={editionLabel}
          dateLabel={dateLabel}
          rankings={rankings}
        />
        {pages?.map((indices, index) => (
          <PowerRankingsWriteupPage
            key={indices.join("-")}
            ref={(node) => {
              pageRefs.current[index] = node;
            }}
            leagueName={leagueName}
            editionLabel={editionLabel}
            pageNumber={index + 2}
            pageCount={pageCount}
            rows={indices.map((i) => rankings[i]!)}
            teamNames={teamNames}
          />
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Share to your group chat</DialogTitle>
            <DialogDescription>
              One PDF · {pdf?.previews.length ?? 0} pages · {sizeLabel}. The
              rankings, then every write-up; pages break only between teams.
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {pdf?.previews.map((url, index) => (
              <img
                key={url}
                src={url}
                alt={`Page ${index + 1}`}
                className="border-border w-full rounded-md border"
              />
            ))}
          </div>

          <DialogFooter>
            <Button
              variant={shareable ? "outline" : "default"}
              className="gap-1.5"
              onClick={download}
            >
              <DownloadIcon />
              Download PDF
            </Button>
            {shareable ? (
              <Button
                className="gap-1.5"
                onClick={() => {
                  void share();
                }}
              >
                <Share2Icon />
                Share PDF
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
