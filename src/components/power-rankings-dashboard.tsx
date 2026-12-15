"use client";

import { useMemo, useRef, useState } from "react";

import { useActiveLeague } from "@/components/active-league-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PowerRankingsShareCard } from "@/components/power-rankings-share-card";
import { Skeleton } from "@/components/ui/skeleton";
import { copyElementAsPng } from "@/lib/export-element";
import {
  CheckIcon,
  ChevronDownIcon,
  ClipboardCopyIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { api } from "@/trpc/react";

function formatRecord(wins: number, losses: number, ties: number) {
  if (ties > 0) return `${wins}-${losses}-${ties}`;
  return `${wins}-${losses}`;
}

function formatScore(score: number) {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Bold fantasy team names in blurbs. Honors model `**name**` markers and also
 * emphasizes any bare matches from the current edition roster.
 */
function BlurbText({ text, teamNames }: { text: string; teamNames: string[] }) {
  const names = [...new Set(teamNames.filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );

  let working = text.replace(/\*\*/g, "");
  if (names.length > 0) {
    const pattern = new RegExp(`(${names.map(escapeRegExp).join("|")})`, "g");
    working = working.replace(pattern, "**$1**");
  }

  const parts = working
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((part) => part.length > 0);

  return (
    <>
      {parts.map((part, index) => {
        const match = /^\*\*([^*]+)\*\*$/.exec(part);
        if (match) {
          return (
            <strong key={index} className="text-foreground font-semibold">
              {match[1]}
            </strong>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

function formatPublishedAt(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/** Positive Δ means climbing vs the previous edition. */
function editionDelta(previousRank: number | null, rank: number) {
  if (previousRank == null) return null;
  return previousRank - rank;
}

function DeltaBadge({
  previousRank,
  rank,
}: {
  previousRank: number | null;
  rank: number;
}) {
  const delta = editionDelta(previousRank, rank);

  if (delta == null) {
    return (
      <span
        className="text-muted-foreground text-[11px] font-medium tabular-nums"
        title="No prior edition"
      >
        —
      </span>
    );
  }

  if (delta === 0) {
    return (
      <span
        className="text-muted-foreground text-[11px] font-medium tabular-nums"
        title="Held steady vs prior edition"
      >
        —
      </span>
    );
  }

  if (delta > 0) {
    return (
      <span
        className="text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-400"
        title={`Up ${delta} from prior edition`}
      >
        ↑{delta}
      </span>
    );
  }

  return (
    <span
      className="text-[11px] font-semibold text-red-700 tabular-nums dark:text-red-400"
      title={`Down ${Math.abs(delta)} from prior edition`}
    >
      ↓{Math.abs(delta)}
    </span>
  );
}

function TeamLogo({
  src,
  alt,
  fallback,
}: {
  src: string | null;
  alt: string;
  fallback: string;
}) {
  return (
    <Avatar size="lg" className="bg-background">
      {src ? (
        <AvatarImage src={src} alt={alt} className="object-contain p-0.5" />
      ) : null}
      <AvatarFallback>{fallback}</AvatarFallback>
    </Avatar>
  );
}

export type PowerRankingRow = {
  teamId: number;
  rank: number;
  previousRank: number | null;
  name: string;
  abbrev: string;
  logoUrl: string | null;
  ownerName: string | null;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  blurb: string | null;
};

export function PowerRankingEntry({
  team,
  teamNames,
}: {
  team: PowerRankingRow;
  teamNames: string[];
}) {
  return (
    <div className="flex gap-3 sm:gap-4">
      <div className="flex w-10 shrink-0 flex-col items-end gap-0.5 pt-0.5 sm:w-12">
        <span className="text-muted-foreground text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
          {team.rank}
        </span>
        <DeltaBadge previousRank={team.previousRank} rank={team.rank} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3">
          <TeamLogo
            src={team.logoUrl}
            alt={team.name}
            fallback={team.abbrev.slice(0, 2).toUpperCase()}
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold sm:text-lg">{team.name}</h3>
            <p className="text-muted-foreground text-sm">
              {team.ownerName ?? team.abbrev}
              {" · "}
              {formatRecord(team.wins, team.losses, team.ties)}
              {" · "}
              {formatScore(team.pointsFor)} PF
              {team.previousRank != null ? (
                <>
                  {" · "}
                  was #{team.previousRank}
                </>
              ) : null}
            </p>
          </div>
        </div>

        {team.blurb ? (
          <p className="text-foreground/90 mt-3 max-w-3xl text-sm leading-relaxed">
            <BlurbText text={team.blurb} teamNames={teamNames} />
          </p>
        ) : (
          <p className="text-muted-foreground mt-3 text-sm italic">
            Write-up coming soon.
          </p>
        )}
      </div>
    </div>
  );
}

export function PowerRankingsDashboard() {
  const { activeLeague, activeLeagueId, leaguesLoading } = useActiveLeague();
  const [selectedEditionId, setSelectedEditionId] = useState<string | null>(
    null,
  );
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied">(
    "idle",
  );
  const [exportError, setExportError] = useState<string | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const shareCardRef = useRef<HTMLDivElement>(null);

  const editionsQuery = api.league.powerRankings.editions.useQuery(
    { leagueId: activeLeagueId! },
    { enabled: Boolean(activeLeagueId) },
  );

  const resolvedEditionId = useMemo(() => {
    const editions = editionsQuery.data?.editions ?? [];
    if (
      selectedEditionId &&
      editions.some((edition) => edition.id === selectedEditionId)
    ) {
      return selectedEditionId;
    }
    return editionsQuery.data?.latestEditionId ?? undefined;
  }, [
    selectedEditionId,
    editionsQuery.data?.editions,
    editionsQuery.data?.latestEditionId,
  ]);

  const editionQuery = api.league.powerRankings.byEdition.useQuery(
    {
      leagueId: activeLeagueId!,
      editionId: resolvedEditionId,
    },
    { enabled: Boolean(activeLeagueId && resolvedEditionId) },
  );

  if (leaguesLoading) {
    return <PowerRankingsSkeleton />;
  }

  if (!activeLeagueId || !activeLeague) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No league selected</CardTitle>
          <CardDescription>
            Connect an ESPN league from the sidebar picker to see power
            rankings.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (editionsQuery.isLoading) {
    return <PowerRankingsSkeleton />;
  }

  if (editionsQuery.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Couldn&apos;t load power rankings</CardTitle>
          <CardDescription>{editionsQuery.error.message}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const editions = editionsQuery.data?.editions ?? [];
  if (editions.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No editions yet</CardTitle>
          <CardDescription>
            Preseason rankings will appear once ESPN draft-day projections are
            available for this league.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (editionQuery.isLoading || !editionQuery.data) {
    return <PowerRankingsSkeleton />;
  }

  if (editionQuery.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Couldn&apos;t load this edition</CardTitle>
          <CardDescription>{editionQuery.error.message}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { edition, rankings, leagueName } = editionQuery.data;
  const isPreseason = edition.kind === "preseason";
  const isLatest = edition.id === editionsQuery.data?.latestEditionId;

  async function handleCopyAsImage(target: "card" | "full") {
    const node = target === "card" ? shareCardRef.current : exportRef.current;
    if (!node || copyState === "copying") return;

    setExportError(null);
    setCopyState("copying");

    try {
      await copyElementAsPng(node);
      setCopyState("copied");
      window.setTimeout(() => {
        setCopyState((current) => (current === "copied" ? "idle" : current));
      }, 2000);
    } catch (error) {
      setCopyState("idle");
      setExportError(
        error instanceof Error
          ? error.message
          : "Copy failed. Try again in a moment.",
      );
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Power Rankings</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Locked editions for{" "}
            <span className="text-foreground font-medium">{leagueName}</span>
            {" · "}
            published {formatPublishedAt(edition.publishedAt)}
            {isLatest ? " · latest" : ""}
            {" · "}
            {isPreseason
              ? "ESPN draft-day projected roster strength"
              : "locked after matchup end"}
            .
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs font-medium">
              Edition
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="lg"
                    className="min-w-[10rem] justify-between gap-1.5"
                  />
                }
              >
                <span className="truncate">{edition.label}</span>
                <ChevronDownIcon className="opacity-60" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                {editions.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => setSelectedEditionId(item.id)}
                    className={
                      item.id === edition.id
                        ? "bg-accent font-medium"
                        : undefined
                    }
                  >
                    {item.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex flex-col gap-1">
            <span className="invisible text-xs font-medium" aria-hidden>
              Copy
            </span>
            <div className="flex">
              <Button
                variant="outline"
                size="lg"
                className="gap-1.5 rounded-r-none"
                disabled={copyState === "copying"}
                onClick={() => {
                  void handleCopyAsImage("card");
                }}
              >
                {copyState === "copied" ? <CheckIcon /> : <ClipboardCopyIcon />}
                {copyState === "copying"
                  ? "Copying…"
                  : copyState === "copied"
                    ? "Copied"
                    : "Copy as image"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="lg"
                      className="-ml-px rounded-l-none px-2"
                      disabled={copyState === "copying"}
                      aria-label="More copy options"
                    />
                  }
                >
                  <ChevronDownIcon className="opacity-60" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-56">
                  <DropdownMenuItem
                    onClick={() => {
                      void handleCopyAsImage("card");
                    }}
                  >
                    Rankings card (for group chat)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      void handleCopyAsImage("full");
                    }}
                  >
                    Full page with write-ups
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </div>

      {exportError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>Copy failed</AlertTitle>
          <AlertDescription>{exportError}</AlertDescription>
        </Alert>
      ) : null}

      {isPreseason ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>How preseason rankings work</AlertTitle>
          <AlertDescription>
            <p>
              Preseason order comes from ESPN&apos;s draft-day projected rank —
              a snapshot of projected roster strength before any matchups are
              played. Power score is just that projection inverted (better
              draft-day rank → higher score).
            </p>
            <p>
              This is unique from every later edition: Match rankings blend
              record, all-play record, recent form, and season scoring, and lock
              after each matchup period ends. Preseason has no results yet.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Off-screen, fixed-width card captured by "Copy as image". */}
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 -left-[20000px]"
      >
        <PowerRankingsShareCard
          ref={shareCardRef}
          leagueName={leagueName}
          editionLabel={edition.label}
          dateLabel={formatPublishedAt(edition.publishedAt)}
          rankings={rankings}
        />
      </div>

      <div
        ref={exportRef}
        className="bg-background rounded-xl px-1 py-2 sm:px-2"
      >
        <div className="border-border/70 mb-4 border-b pb-4">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Power Rankings
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">
            {leagueName}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {edition.label}
            {" · "}
            published {formatPublishedAt(edition.publishedAt)}
            {isLatest ? " · latest" : ""}
          </p>
        </div>

        <ol className="flex flex-col gap-0">
          {rankings.map((team) => (
            <li
              key={team.teamId}
              className="border-border/70 border-b py-5 last:border-b-0"
            >
              <PowerRankingEntry
                team={team}
                teamNames={rankings.map((row) => row.name)}
              />
            </li>
          ))}
        </ol>
      </div>

      <div className="text-muted-foreground text-xs">
        <p className="text-foreground/80 mb-1.5 font-medium">
          How power rankings work
        </p>
        <ul className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-4">
          <li>
            <span className="text-foreground font-medium">Preseason</span> —
            ESPN draft-day projected roster strength
          </li>
          <li>
            <span className="text-foreground font-medium">Match editions</span>{" "}
            — 35% win% + 25% all-play win% (your record if you played every team
            every week) + 25% recent form (last 3 weeks&apos; points) + 15%
            season points for. Strength of schedule and margin of victory
            don&apos;t count. Locked after the matchup ends.
          </li>
          <li>
            <span className="text-foreground font-medium">Δ</span> — vs prior
            edition (↑ climbing)
          </li>
        </ul>
      </div>
    </div>
  );
}

function PowerRankingsSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="border-border/60 flex items-start gap-3 rounded-xl border p-4"
          >
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-full max-w-xl" />
              <Skeleton className="h-3 w-3/4 max-w-lg" />
            </div>
            <Skeleton className="h-5 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
