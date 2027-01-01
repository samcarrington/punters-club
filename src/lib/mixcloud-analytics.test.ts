import { describe, expect, it } from "vitest";
import {
  createShowPlaybackEvent,
  nextPlaybackTransition,
  type PlaybackState,
  parseMixcloudWidgetMessage,
} from "./mixcloud-analytics";

const widgetMessage = (body: Record<string, unknown>) =>
  JSON.stringify({ mixcloud: "playerWidget", ...body });

describe("parseMixcloudWidgetMessage", () => {
  it("reads widget events and readiness", () => {
    expect(
      parseMixcloudWidgetMessage(
        widgetMessage({
          type: "event",
          data: { eventName: "progress", args: [12, 3600] },
        }),
      ),
    ).toEqual({ type: "event", eventName: "progress", args: [12, 3600] });
    expect(
      parseMixcloudWidgetMessage(widgetMessage({ type: "ready" })),
    ).toEqual({ type: "ready" });
  });

  it("ignores messages that are not from the Mixcloud widget protocol", () => {
    expect(parseMixcloudWidgetMessage({ type: "ready" })).toBeUndefined();
    expect(parseMixcloudWidgetMessage("not json")).toBeUndefined();
    expect(
      parseMixcloudWidgetMessage(JSON.stringify({ type: "ready" })),
    ).toBeUndefined();
    expect(
      parseMixcloudWidgetMessage(widgetMessage({ type: "event", data: {} })),
    ).toBeUndefined();
  });
});

describe("nextPlaybackTransition", () => {
  const run = (events: string[]) => {
    let state: PlaybackState = "idle";
    const actions: string[] = [];
    for (const name of events) {
      const transition = nextPlaybackTransition(state, name);
      if (!transition) continue;
      state = transition.next;
      actions.push(transition.action);
    }
    return actions;
  };

  it("reports each real play, pause and completion once", () => {
    expect(
      run(["play", "play", "buffering", "pause", "pause", "play", "ended"]),
    ).toEqual(["play", "pause", "play", "complete"]);
  });

  it("ignores a pause that follows completion and allows a replay", () => {
    expect(run(["play", "ended", "pause", "ended", "play"])).toEqual([
      "play",
      "complete",
      "play",
    ]);
  });
});

describe("createShowPlaybackEvent", () => {
  it("assigns the event to the show slug with rounded playback context", () => {
    expect(
      createShowPlaybackEvent({
        action: "pause",
        showSlug: "punters-club-42",
        playerLocation: "show_page",
        positionSeconds: 61.6,
        durationSeconds: 3599.7,
      }),
    ).toEqual({
      event: "show_pause",
      show_slug: "punters-club-42",
      player_location: "show_page",
      playback_position_seconds: 62,
      show_duration_seconds: 3600,
    });
  });

  it("omits playback context before the widget reports progress", () => {
    expect(
      createShowPlaybackEvent({
        action: "play",
        showSlug: "punters-club-42",
        playerLocation: "latest_show",
      }),
    ).toEqual({
      event: "show_play",
      show_slug: "punters-club-42",
      player_location: "latest_show",
    });
  });
});
