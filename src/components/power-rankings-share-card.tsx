import { forwardRef } from "react";

import { BlurbText } from "@/components/blurb-text";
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

/** Gold / silver / bronze rank badges for the top three. */
const PODIUM: Record<number, string> = {
  1: "linear-gradient(135deg, #F8DC7A 0%, #E2AE2B 55%, #C9921A 100%)",
  2: "linear-gradient(135deg, #F2F4F7 0%, #C5CBD3 55%, #A3ABB5 100%)",
  3: "linear-gradient(135deg, #EDB386 0%, #C98048 55%, #A8612F 100%)",
};

export const SHARE_CARD_WIDTH = 1080;
/**
 * Max write-up content per page, so header + body stay within about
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
  detail,
  row,
  accent,
}: {
  label: string;
  /** Short stat shown after the label, e.g. "▲2" or "1,389". */
  detail: string;
  row: PowerRankingRow;
  accent: string;
}) {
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
            color: accent,
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {label} {detail}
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
  const showMovers =
    riser != null && faller != null && delta(riser)! > 0 && delta(faller)! < 0;

  const scored = rankings.filter(
    (row): row is PowerRankingRow & { weekScore: number } =>
      typeof row.weekScore === "number",
  );
  const topScorer = [...scored].sort((a, b) => b.weekScore - a.weekScore)[0];
  const lowScorer = [...scored].sort((a, b) => a.weekScore - b.weekScore)[0];
  const showScorers =
    topScorer != null &&
    lowScorer != null &&
    topScorer.teamId !== lowScorer.teamId;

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
        {showMovers || showScorers ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              marginTop: 36,
            }}
          >
            {showMovers ? (
              <div style={{ display: "flex", gap: 16 }}>
                <Callout
                  label="Biggest riser"
                  detail={`▲${delta(riser)!}`}
                  row={riser}
                  accent={VOLT}
                />
                <Callout
                  label="Biggest drop"
                  detail={`▼${Math.abs(delta(faller)!)}`}
                  row={faller}
                  accent="#FF8A7A"
                />
              </div>
            ) : null}
            {showScorers ? (
              <div style={{ display: "flex", gap: 16 }}>
                <Callout
                  label="Top score"
                  detail={formatPoints(topScorer.weekScore)}
                  row={topScorer}
                  accent="#F5C84C"
                />
                <Callout
                  label="Low score"
                  detail={formatPoints(lowScorer.weekScore)}
                  row={lowScorer}
                  accent="#9DB3C8"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      <ol style={{ listStyle: "none", margin: 0, padding: "12px 56px 28px" }}>
        {rankings.map((row, index) => {
          const podium = PODIUM[row.rank];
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
                  background: podium ?? "transparent",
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
            background: PODIUM[row.rank] ?? INK,
            color: PODIUM[row.rank] ? INK : "#FFFFFF",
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
      <div style={{ padding: "0 56px 12px" }}>
        {rows.map((row, index) => (
          <WriteupBlock
            key={row.teamId}
            row={row}
            teamNames={teamNames}
            first={index === 0}
          />
        ))}
      </div>
    </div>
  );
});
