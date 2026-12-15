import { forwardRef } from "react";

import { BlurbText } from "@/components/blurb-text";
import { CommishopLogo } from "@/components/commishop-logo";
import type { PowerRankingRow } from "@/components/power-rankings-dashboard";

/**
 * Group-chat export: a fixed 1080px-wide card sized for a phone screen.
 * Type is set large (names ~38px) so it reads at phone width without zoom.
 * Text always wraps — never truncates — so nothing is cut off in the PDF.
 * Colors are literal (volt on paper) so the export ignores dark mode.
 */
const INK = "#15180F";
const PAPER = "#F7F8F3";
const VOLT = "#C2F51C";
const MUTED = "#5F6656";
const RULE = "#E1E4DA";
const UP = "#1F7A3A";
const DOWN = "#B42318";

export const SHARE_CARD_WIDTH = 1080;
/**
 * Max write-up content per page, so header + body + footer stay within about
 * 1080×2340 — a modern phone screen (19.5:9), shown full-screen without zoom.
 */
export const WRITEUP_PAGE_BODY_MAX = 2040;

function formatRecord(wins: number, losses: number, ties: number) {
  return ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
}

function formatPoints(points: number) {
  return Math.round(points).toLocaleString("en-US");
}

function delta(row: PowerRankingRow) {
  return row.previousRank == null ? null : row.previousRank - row.rank;
}

function firstName(ownerName: string | null) {
  const first = ownerName?.split(/[,&]/)[0]?.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : null;
}

function Movement({ row }: { row: PowerRankingRow }) {
  const value = delta(row);
  if (value == null || value === 0) {
    return (
      <span style={{ color: MUTED, fontSize: 30, fontWeight: 600 }}>—</span>
    );
  }
  const up = value > 0;
  return (
    <span
      style={{
        color: up ? UP : DOWN,
        fontSize: 32,
        fontWeight: 800,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {up ? "▲" : "▼"}
      {Math.abs(value)}
    </span>
  );
}

function Logo({ row, size }: { row: PowerRankingRow; size: number }) {
  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "9999px",
        background: "#FFFFFF",
        boxShadow: `inset 0 0 0 2px ${RULE}`,
        overflow: "hidden",
      }}
    >
      <span
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: MUTED,
          fontSize: size * 0.34,
          fontWeight: 800,
        }}
      >
        {row.abbrev.slice(0, 2).toUpperCase()}
      </span>
      {row.logoUrl ? (
        <img
          src={row.logoUrl}
          alt=""
          width={size}
          height={size}
          style={{
            position: "absolute",
            inset: 0,
            width: size,
            height: size,
            objectFit: "cover",
          }}
        />
      ) : null}
    </div>
  );
}

function Callout({
  label,
  row,
  tone,
}: {
  label: string;
  row: PowerRankingRow;
  tone: "up" | "down";
}) {
  const value = Math.abs(delta(row) ?? 0);
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        alignItems: "center",
        gap: 20,
        padding: "20px 24px",
        borderRadius: 20,
        background: "rgba(255,255,255,0.07)",
      }}
    >
      <Logo row={row} size={64} />
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            color: tone === "up" ? VOLT : "#FF8A7A",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {label} {tone === "up" ? "▲" : "▼"}
          {value}
        </div>
        <div
          style={{
            color: "#FFFFFF",
            fontSize: 30,
            fontWeight: 700,
            overflowWrap: "anywhere",
          }}
        >
          {row.name}
        </div>
      </div>
    </div>
  );
}

export const PowerRankingsShareCard = forwardRef<
  HTMLDivElement,
  {
    leagueName: string;
    editionLabel: string;
    dateLabel: string;
    rankings: PowerRankingRow[];
  }
>(function PowerRankingsShareCard(
  { leagueName, editionLabel, dateLabel, rankings },
  ref,
) {
  const moved = rankings.filter((row) => (delta(row) ?? 0) !== 0);
  const riser = [...moved].sort((a, b) => delta(b)! - delta(a)!)[0];
  const faller = [...moved].sort((a, b) => delta(a)! - delta(b)!)[0];
  const showCallouts =
    riser != null && faller != null && delta(riser)! > 0 && delta(faller)! < 0;

  return (
    <div
      ref={ref}
      style={{
        width: SHARE_CARD_WIDTH,
        background: PAPER,
        color: INK,
        fontFamily: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
      }}
    >
      <header style={{ background: INK, padding: "56px 56px 44px" }}>
        <div
          style={{
            color: VOLT,
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
          }}
        >
          Power Rankings · {editionLabel}
        </div>
        <div
          style={{
            color: "#FFFFFF",
            fontSize: 72,
            fontWeight: 800,
            fontStretch: "118%",
            letterSpacing: "-0.03em",
            lineHeight: 1,
            marginTop: 14,
          }}
        >
          {leagueName}
        </div>
        <div style={{ color: "#A9B09F", fontSize: 26, marginTop: 14 }}>
          {dateLabel}
        </div>
        {showCallouts ? (
          <div style={{ display: "flex", gap: 20, marginTop: 36 }}>
            <Callout label="Biggest riser" row={riser} tone="up" />
            <Callout label="Biggest drop" row={faller} tone="down" />
          </div>
        ) : null}
      </header>

      <ol style={{ listStyle: "none", margin: 0, padding: "12px 56px" }}>
        {rankings.map((row, index) => {
          const top = row.rank === 1;
          const owner = firstName(row.ownerName);
          return (
            <li
              key={row.teamId}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 28,
                padding: "22px 0",
                borderTop: index === 0 ? "none" : `2px solid ${RULE}`,
              }}
            >
              <div
                style={{
                  width: 76,
                  height: 76,
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 18,
                  background: top ? VOLT : "transparent",
                  fontSize: 52,
                  fontWeight: 800,
                  fontStretch: "118%",
                  fontVariantNumeric: "tabular-nums",
                  letterSpacing: "-0.03em",
                }}
              >
                {row.rank}
              </div>
              <Logo row={row} size={84} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 38,
                    fontWeight: 700,
                    lineHeight: 1.15,
                    overflowWrap: "anywhere",
                  }}
                >
                  {row.name}
                </div>
                <div
                  style={{
                    color: MUTED,
                    fontSize: 28,
                    marginTop: 6,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {owner ? `${owner} · ` : ""}
                  <span style={{ color: INK, fontWeight: 700 }}>
                    {formatRecord(row.wins, row.losses, row.ties)}
                  </span>
                  {row.pointsFor > 0
                    ? ` · ${formatPoints(row.pointsFor)} PF`
                    : ""}
                </div>
              </div>
              <div style={{ width: 80, flexShrink: 0, textAlign: "right" }}>
                <Movement row={row} />
              </div>
            </li>
          );
        })}
      </ol>

      <footer
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "28px 56px 40px",
          borderTop: `2px solid ${RULE}`,
          color: MUTED,
          fontSize: 24,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <CommishopLogo size={40} />
          <span style={{ color: INK, fontWeight: 800, fontSize: 28 }}>
            Commishop
          </span>
        </span>
        <span>Power rankings · {dateLabel}</span>
      </footer>
    </div>
  );
});

/** One team's write-up: rank, logo, name, stats, and the full blurb. */
export function WriteupBlock({
  row,
  teamNames,
  first = false,
}: {
  row: PowerRankingRow;
  teamNames: string[];
  first?: boolean;
}) {
  const owner = firstName(row.ownerName);
  return (
    <div
      data-writeup-block
      style={{
        padding: "32px 0",
        borderTop: first ? "none" : `2px solid ${RULE}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            width: 72,
            height: 72,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            background: row.rank === 1 ? VOLT : INK,
            color: row.rank === 1 ? INK : "#FFFFFF",
            fontSize: 44,
            fontWeight: 800,
            fontStretch: "118%",
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "-0.03em",
          }}
        >
          {row.rank}
        </div>
        <Logo row={row} size={76} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 38,
              fontWeight: 800,
              lineHeight: 1.15,
              overflowWrap: "anywhere",
            }}
          >
            {row.name}
          </div>
          <div
            style={{
              color: MUTED,
              fontSize: 27,
              marginTop: 6,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {owner ? `${owner} · ` : ""}
            <span style={{ color: INK, fontWeight: 700 }}>
              {formatRecord(row.wins, row.losses, row.ties)}
            </span>
            {row.pointsFor > 0 ? ` · ${formatPoints(row.pointsFor)} PF` : ""}
            {row.previousRank != null ? ` · was #${row.previousRank}` : ""}
          </div>
        </div>
        <div style={{ width: 80, flexShrink: 0, textAlign: "right" }}>
          <Movement row={row} />
        </div>
      </div>
      <p
        style={{
          margin: "20px 0 0",
          fontSize: 30,
          lineHeight: 1.45,
          color: "#2A2F22",
        }}
      >
        {row.blurb ? (
          <BlurbText
            text={row.blurb}
            teamNames={teamNames}
            strongClassName=""
            strongStyle={{ color: INK, fontWeight: 800 }}
          />
        ) : (
          <span style={{ color: MUTED, fontStyle: "italic" }}>
            Write-up coming soon.
          </span>
        )}
      </p>
    </div>
  );
}

/** A phone-screen page of write-ups that follows the rankings card. */
export const PowerRankingsWriteupPage = forwardRef<
  HTMLDivElement,
  {
    leagueName: string;
    editionLabel: string;
    pageNumber: number;
    pageCount: number;
    rows: PowerRankingRow[];
    teamNames: string[];
  }
>(function PowerRankingsWriteupPage(
  { leagueName, editionLabel, pageNumber, pageCount, rows, teamNames },
  ref,
) {
  const first = rows[0]?.rank;
  const last = rows.at(-1)?.rank;
  return (
    <div
      ref={ref}
      style={{
        width: SHARE_CARD_WIDTH,
        background: PAPER,
        color: INK,
        fontFamily: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
      }}
    >
      <header
        style={{
          background: INK,
          padding: "40px 56px",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              color: VOLT,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            {editionLabel} · #{first}
            {last !== first ? `–${last}` : ""}
          </div>
          <div
            style={{
              color: "#FFFFFF",
              fontSize: 44,
              fontWeight: 800,
              fontStretch: "118%",
              letterSpacing: "-0.02em",
              lineHeight: 1.05,
              marginTop: 10,
              overflowWrap: "anywhere",
            }}
          >
            {leagueName}
          </div>
        </div>
        <div
          style={{
            color: "#A9B09F",
            fontSize: 26,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            flexShrink: 0,
          }}
        >
          {pageNumber}/{pageCount}
        </div>
      </header>
      <div style={{ padding: "0 56px" }}>
        {rows.map((row, index) => (
          <WriteupBlock
            key={row.teamId}
            row={row}
            teamNames={teamNames}
            first={index === 0}
          />
        ))}
      </div>
      <footer
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "24px 56px 36px",
          borderTop: `2px solid ${RULE}`,
          color: INK,
          fontWeight: 800,
          fontSize: 26,
        }}
      >
        <CommishopLogo size={36} />
        Commishop
      </footer>
    </div>
  );
});
