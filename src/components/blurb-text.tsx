import type { CSSProperties } from "react";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Bold fantasy team names in blurbs. Honors model `**name**` markers and also
 * emphasizes any bare matches from the current edition roster.
 */
export function BlurbText({
  text,
  teamNames,
  strongClassName = "text-foreground font-semibold",
  strongStyle,
}: {
  text: string;
  teamNames: string[];
  strongClassName?: string;
  strongStyle?: CSSProperties;
}) {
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
            <strong key={index} className={strongClassName} style={strongStyle}>
              {match[1]}
            </strong>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}
