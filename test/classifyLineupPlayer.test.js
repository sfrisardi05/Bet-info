const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyLineupPlayer } = require("../src/lineups/classifyPlayer");

const now = new Date("2026-12-08T12:00:00Z");
const source = (sourceName, sourceType, saysStarter, publishedAt = "2026-12-08T09:00:00Z") => ({
  sourceName,
  sourceType,
  saysStarter,
  url: "https://example.com/" + sourceName.toLowerCase().replaceAll(" ", "-"),
  publishedAt
});

test("official lineup confirms a starter", () => {
  assert.equal(classifyLineupPlayer({
    player: "Jugador A",
    evidence: [source("Club oficial", "club", true)],
    now
  }).status, "confirmed");
});

test("two independent media reports make a starter probable", () => {
  assert.equal(classifyLineupPlayer({
    player: "Jugador A",
    evidence: [
      source("Medio A", "established_media", true),
      source("Medio B", "specialist_media", true)
    ],
    now
  }).status, "probable");
});

test("one media report labels a player as possible, not confirmed", () => {
  assert.equal(classifyLineupPlayer({
    player: "Jugador A",
    evidence: [source("Medio A", "established_media", true)],
    now
  }).status, "possible");
});

test("contradictory media reports are marked in doubt", () => {
  assert.equal(classifyLineupPlayer({
    player: "Jugador A",
    evidence: [
      source("Medio A", "established_media", true),
      source("Medio B", "specialist_media", false)
    ],
    now
  }).status, "in_doubt");
});

test("no recent evidence does not invent a starter", () => {
  assert.equal(classifyLineupPlayer({
    player: "Jugador A",
    evidence: [],
    now
  }).status, "not_enough_info");
});
