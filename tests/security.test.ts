import assert from "node:assert/strict";
import test from "node:test";
import { directorLimits, inviteIsValid, isSameOrigin, publicHttps } from "../lib/policy.ts";
import { inviteRole } from "../lib/invites.ts";
import { validAudioHeader, validImageHeader } from "../lib/upload-format.ts";

test("origem de mutações exige correspondência exata", () => {
  assert(isSameOrigin("https://rpg.example.com", "http://proxy:3000", "https://rpg.example.com"));
  assert(!isSameOrigin("http://rpg.example.com", "https://rpg.example.com"));
  assert(!isSameOrigin(null, "https://rpg.example.com"));
  assert(!isSameOrigin("https://rpg.example.com:8443", "https://rpg.example.com"));
});

test("mídia externa usa HTTPS público e rejeita credenciais e endereços locais", () => {
  assert.equal(publicHttps("https://media.example.com/theme.wav"), "https://media.example.com/theme.wav");
  for (const url of ["javascript:alert(1)", "http://example.com", "https://localhost.",
    "https://169.254.169.254", "https://0x7f000001", "https://[::1]", "https://192.168.0.1",
    "https://db.internal.", "https://member@audio.example.com"]) assert.equal(publicHttps(url), undefined, url);
});

test("convites distinguem papéis, respeitam expiração e revogação", () => {
  const startedAt = 100;
  const session = { id: "session", startedAt, slots: { first: "invite1" }, spectator: "watch",
    capture: null, requests: [], inviteExpiry: { invite1: 200, watch: 300 } };
  assert(inviteIsValid(startedAt, undefined, 101, 1));
  assert.deepEqual(inviteRole(session, "invite1", 199, 1), { role: "player", slot: "first" });
  assert.equal(inviteRole(session, "invite1", 200, 1), null);
  assert.deepEqual(inviteRole(session, "watch", 200, 1), { role: "spectator" });
  assert.equal(inviteRole({ ...session, spectator: null }, "watch", 200, 1), null);
});

test("limites usam valores validados, inclusive zero espectadores", () => {
  const limits = directorLimits({ DIRECTOR_MAX_SPECTATORS: "0", DIRECTOR_MAX_PLAYERS: "-2", DIRECTOR_CAMERA_HEIGHT: "480" });
  assert.equal(limits.spectators, 0);
  assert.equal(limits.players, 10);
  assert.equal(limits.video.height, 480);
});

test("validação de cabeçalho rejeita HTML disfarçado e imagens gigantes", () => {
  const html = new TextEncoder().encode("<script>alert('test')</script>");
  assert(!validImageHeader(html, "png"));
  assert(!validAudioHeader(html, "mp3"));
  const png = Buffer.alloc(33);
  png.writeUInt32BE(0x89504e47, 0);
  png.writeUInt32BE(0x0d0a1a0a, 4);
  png.writeUInt32BE(13, 8);
  png.write("IHDR", 12);
  png.writeUInt32BE(1920, 16);
  png.writeUInt32BE(1080, 20);
  assert(validImageHeader(png, "png"));
  png.writeUInt32BE(12000, 16);
  png.writeUInt32BE(12000, 20);
  assert(!validImageHeader(png, "png"));
  assert(validAudioHeader(new TextEncoder().encode("RIFF0000WAVE"), "wav"));
  assert(!validAudioHeader(new TextEncoder().encode("RIFF0000WEBP"), "wav"));
});
