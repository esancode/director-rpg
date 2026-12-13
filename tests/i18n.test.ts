import assert from "node:assert/strict";
import test from "node:test";
import { parseLanguage, translation } from "../lib/i18n.ts";
import { newStudio, prepareStudio } from "../lib/model.ts";

test("english is the default and only Brazilian Portuguese is accepted as an alternative", () => {
  assert.equal(parseLanguage(), "en");
  assert.equal(parseLanguage("invalid"), "en");
  assert.equal(parseLanguage("pt-BR"), "pt-BR");
});

test("translations preserve inline spacing, interpolate values, and fall back to the original", () => {
  assert.equal(translation("en")(" Configurações "), " Settings ");
  assert.equal(translation("en")("Testar {device}", { device: "camera" }), "Test camera");
  assert.equal(translation("pt-BR")("Testar {device}", { device: "câmera" }), "Testar câmera");
  assert.equal(translation("en")("Minha campanha"), "Minha campanha");
});

test("new studio templates use their creation language and existing names are preserved", () => {
  const studio = newStudio(translation("en"));
  assert.equal(studio.slots[0].name, "Camera 1");
  assert.equal(studio.overlays[0].name, "O Outro Lado — Main");
  studio.overlays[0].name = "Minha composição";
  assert.equal(prepareStudio(studio, translation("pt-BR")).overlays[0].name, "Minha composição");
});
