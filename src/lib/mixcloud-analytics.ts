import type { AnalyticsEvent } from "./cookie-consent";

export const MIXCLOUD_WIDGET_ORIGIN = "https://player-widget.mixcloud.com";

export type MixcloudPlayerLocation = "latest_show" | "show_page";
export type PlaybackState = "idle" | "playing" | "paused" | "ended";

export type MixcloudWidgetMessage =
  { type: "ready" } | { type: "event"; eventName: string; args: unknown[] };

// The widget posts JSON strings tagged `mixcloud: "playerWidget"`; see
// https://widget.mixcloud.com/media/js/widgetApi.js for the protocol.
export const parseMixcloudWidgetMessage = (
  data: unknown,
): MixcloudWidgetMessage | undefined => {
  if (typeof data !== "string") return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return undefined;
  }

  if (!parsed || typeof parsed !== "object") return undefined;
  const message = parsed as Record<string, unknown>;
  if (message.mixcloud !== "playerWidget") return undefined;

  if (message.type === "ready") return { type: "ready" };

  if (message.type === "event") {
    const payload = message.data as Record<string, unknown> | undefined;
    if (typeof payload?.eventName !== "string") return undefined;
    return {
      type: "event",
      eventName: payload.eventName,
      args: Array.isArray(payload.args) ? payload.args : [],
    };
  }

  return undefined;
};

export const MIXCLOUD_GET_API_MESSAGE = JSON.stringify({ type: "getApi" });

type PlaybackAction = "play" | "pause" | "complete";

const PLAYBACK_TRANSITIONS = new Map<
  string,
  { action: PlaybackAction; next: PlaybackState; from: PlaybackState[] }
>([
  [
    "play",
    { action: "play", next: "playing", from: ["idle", "paused", "ended"] },
  ],
  ["pause", { action: "pause", next: "paused", from: ["playing"] }],
  [
    "ended",
    { action: "complete", next: "ended", from: ["idle", "playing", "paused"] },
  ],
]);

export const nextPlaybackTransition = (
  state: PlaybackState,
  eventName: string,
): { action: PlaybackAction; next: PlaybackState } | undefined => {
  const transition = PLAYBACK_TRANSITIONS.get(eventName);
  if (!transition?.from.includes(state)) return undefined;
  return { action: transition.action, next: transition.next };
};

export const createShowPlaybackEvent = ({
  action,
  showSlug,
  playerLocation,
  positionSeconds,
  durationSeconds,
}: {
  action: PlaybackAction;
  showSlug: string;
  playerLocation: MixcloudPlayerLocation;
  positionSeconds?: number;
  durationSeconds?: number;
}): AnalyticsEvent => {
  const event: AnalyticsEvent = {
    event: `show_${action}`,
    show_slug: showSlug,
    player_location: playerLocation,
  };

  if (Number.isFinite(positionSeconds)) {
    event.playback_position_seconds = Math.max(
      0,
      Math.round(positionSeconds as number),
    );
  }

  if (Number.isFinite(durationSeconds) && (durationSeconds as number) > 0) {
    event.show_duration_seconds = Math.round(durationSeconds as number);
  }

  return event;
};
