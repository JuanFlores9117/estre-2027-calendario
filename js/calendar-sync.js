// ICS Calendar export with native mobile VALARM reminders, Google Calendar links,
// live feed diffing, and PWA notifications.

function toICSDateUTC(isoString) {
  const d = new Date(isoString);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function addHoursISO(isoString, hours) {
  const d = new Date(isoString);
  d.setTime(d.getTime() + hours * 3600 * 1000);
  return d.toISOString();
}

function escapeICS(text = "") {
  return String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function buildVEvent({ uid, summary, description, location, startISO, durationHours }) {
  const dtStamp = toICSDateUTC(new Date().toISOString());
  const dtStart = toICSDateUTC(startISO);
  const dtEnd = toICSDateUTC(addHoursISO(startISO, durationHours));

  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeICS(summary)}`,
    `DESCRIPTION:${escapeICS(description)}`,
    `LOCATION:${escapeICS(location)}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "TRIGGER:-PT24H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeICS("Mañana: " + summary)}`,
    "END:VALARM",
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeICS("¡En 30 min! " + summary)}`,
    "END:VALARM",
    "END:VEVENT"
  ].join("\r\n");
}

export function generateICSContent(races) {
  const events = [];
  for (const r of races) {
    const baseDesc = `${r.category} · ${r.car} (${r.team})\n${r.notes}\nWeb: ${r.watchUrl}`;
    const loc = `${r.circuitName}, ${r.location}`;

    if (r.qualyISO) {
      events.push(
        buildVEvent({
          uid: `estre-2027-${r.id}-qualy@ke2027.app`,
          summary: `⏱️ Clasif: ${r.name} (Kévin Estre ${r.carNumber})`,
          description: baseDesc,
          location: loc,
          startISO: r.qualyISO,
          durationHours: 1
        })
      );
    }

    if (r.raceISO) {
      events.push(
        buildVEvent({
          uid: `estre-2027-${r.id}-race@ke2027.app`,
          summary: `🏁 Largada: ${r.name} (${r.car} ${r.carNumber})`,
          description: baseDesc,
          location: loc,
          startISO: r.raceISO,
          durationHours: Math.max(1, r.durationHours || 2)
        })
      );
    }
  }

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Antigravity//Kevin Estre 2027 Calendar//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Kévin Estre 2027 (WEC · IMSA · Manthey GT3)",
    "X-WR-TIMEZONE:America/Argentina/Buenos_Aires",
    ...events,
    "END:VCALENDAR"
  ].join("\r\n");
}

export function downloadICS(races, filename = "kevin-estre-2027.ics") {
  const content = generateICSContent(races);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildGoogleCalendarUrl(race) {
  const start = toICSDateUTC(race.raceISO);
  const end = toICSDateUTC(addHoursISO(race.raceISO, Math.max(1, race.durationHours || 2)));
  const title = `🏁 ${race.name} · Kévin Estre (${race.car} ${race.carNumber})`;
  const details = `${race.category} · ${race.team}\nClasif: ${race.qualyDisplay} ART | Largada: ${race.raceDisplay} ART\n${race.notes}`;
  const location = `${race.circuitName}, ${race.location}`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${start}/${end}`,
    details,
    location
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function computeRaceDiffs(oldData, newData) {
  const diffs = [];
  const changedIds = new Set();

  if (!oldData || !Array.isArray(oldData.races)) {
    return { diffs, changedIds };
  }

  const oldMap = new Map(oldData.races.map((r) => [r.id, r]));

  for (const r of newData.races) {
    const prev = oldMap.get(r.id);
    if (!prev) {
      diffs.push(`Nueva carrera agregada: ${r.name} (${r.dateRange})`);
      changedIds.add(r.id);
      continue;
    }

    const changes = [];
    if (prev.dateRange !== r.dateRange) changes.push(`fecha (${prev.dateRange} → ${r.dateRange})`);
    if (prev.raceDisplay !== r.raceDisplay) changes.push(`largada (${prev.raceDisplay} → ${r.raceDisplay})`);
    if (prev.qualyDisplay !== r.qualyDisplay) changes.push(`clasif (${prev.qualyDisplay} → ${r.qualyDisplay})`);
    if (prev.team !== r.team) changes.push(`equipo (${r.team})`);
    if (prev.status !== r.status) changes.push(`estado (${r.status})`);

    if (changes.length > 0) {
      diffs.push(`${r.name}: cambió ${changes.join(", ")}`);
      changedIds.add(r.id);
    }
  }

  if (diffs.length === 0 && oldData.version !== newData.version) {
    diffs.push(`Calendario actualizado a versión ${newData.version}`);
  }

  return { diffs, changedIds };
}

export async function sendAppNotification(title, body, tag = "estre-2027") {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: "./icons/icon-192.png",
          badge: "./icons/icon-192.png",
          tag,
          vibrate: [160, 80, 160]
        });
        return true;
      }
    }
    new Notification(title, { body, icon: "./icons/icon-192.png", tag });
    return true;
  } catch {
    return false;
  }
}
