import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, escapeCsvCell, buildCsv } from "../../src/lib/csv";
import { generateTempPassword } from "../../src/lib/password-gen";
import {
  hasPdfMagicBytes,
  sanitizeFilename,
  MAX_PDF_SIZE_BYTES,
  getAuthorizedMaterialFileUrl,
} from "../../src/lib/storage";
import {
  createVideoMaterialSchema,
  getVideoEmbedUrl,
} from "../../src/lib/validation/materials";
import { csvUserRowSchema } from "../../src/lib/validation/admin";

test("parseCsv handles BOM, CRLF, quoted commas, and escaped quotes", () => {
  const input =
    '\uFEFFname,email,role\r\n"Nair, Meera",meera@digitlms.demo,STUDENT\r\n"O""Brien, Sam",sam@digitlms.demo,instructor\r\n';
  const rows = parseCsv(input);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], ["name", "email", "role"]);
  assert.deepEqual(rows[1], ["Nair, Meera", "meera@digitlms.demo", "STUDENT"]);
  assert.deepEqual(rows[2], ['O"Brien, Sam', "sam@digitlms.demo", "instructor"]);
});

test("escapeCsvCell neutralizes spreadsheet formula injection", () => {
  assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(escapeCsvCell("+1+1"), "'+1+1");
  assert.equal(escapeCsvCell("-2+3"), "'-2+3");
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.ok(buildCsv(["a", "b"], [["=1", "ok"]]).includes("'=1,ok"));
});

test("generateTempPassword meets complexity rules", () => {
  for (let i = 0; i < 10; i++) {
    const pw = generateTempPassword(12);
    assert.ok(pw.length >= 12);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[0-9]/);
  }
});

test("hasPdfMagicBytes rejects disguised files and accepts real PDF header", () => {
  assert.equal(hasPdfMagicBytes(Buffer.from("%PDF-1.7\n...")), true);
  assert.equal(hasPdfMagicBytes(Buffer.from("MZ\x90\x00exe")), false);
  assert.equal(hasPdfMagicBytes(Buffer.from("PK\x03\x04zip")), false);
  assert.equal(hasPdfMagicBytes(Buffer.from("tiny")), false);
  assert.equal(sanitizeFilename("../../evil file?.pdf"), ".._.._evil_file_.pdf");
  assert.equal(MAX_PDF_SIZE_BYTES, 4 * 1024 * 1024);
  assert.equal(getAuthorizedMaterialFileUrl("mat_abc"), "/api/materials/mat_abc/file");
});

test("video link validation rejects javascript: URLs and extracts safe embeds", () => {
  assert.equal(
    createVideoMaterialSchema.safeParse({
      type: "VIDEO_LINK",
      title: "Bad link",
      url: "javascript:alert(1)",
    }).success,
    false
  );
  assert.equal(
    getVideoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
  );
  assert.equal(
    getVideoEmbedUrl("https://youtu.be/abc123"),
    "https://www.youtube-nocookie.com/embed/abc123"
  );
  assert.equal(
    getVideoEmbedUrl("https://vimeo.com/12345678"),
    "https://player.vimeo.com/video/12345678"
  );
});

test("csvUserRowSchema normalizes case and rejects invalid roles", () => {
  const ok = csvUserRowSchema.safeParse({
    name: "Asha",
    email: "ASHA@DigitLMS.demo",
    role: "student",
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data?.email, "asha@digitlms.demo");
  assert.equal(ok.data?.role, "STUDENT");

  const bad = csvUserRowSchema.safeParse({
    name: "Bob",
    email: "bob@digitlms.demo",
    role: "ADMIN",
  });
  assert.equal(bad.success, false);
});
