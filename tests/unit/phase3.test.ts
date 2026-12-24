import test from "node:test";
import assert from "node:assert/strict";
import { GeneratedQuestionSchema } from "../../src/lib/ai/schemas";
import { isRealApiKey } from "../../src/lib/ai/service";
import {
  manualQuestionSchema,
  findUnapprovedQuestionIds,
} from "../../src/lib/validation/questions";

test("GeneratedQuestionSchema accepts valid 4-option MCQ and rejects duplicate options", () => {
  const valid = GeneratedQuestionSchema.safeParse({
    prompt: "What is the time complexity of binary search on a sorted array?",
    options: [
      { id: "A", text: "O(1)" },
      { id: "B", text: "O(log n)" },
      { id: "C", text: "O(n)" },
      { id: "D", text: "O(n log n)" },
    ],
    correctOptionId: "B",
    explanation: "Each step halves the search interval.",
    difficulty: "EASY",
    sourceParagraph: null,
  });
  assert.equal(valid.success, true);

  const dup = GeneratedQuestionSchema.safeParse({
    prompt: "What is the time complexity of binary search on a sorted array?",
    options: [
      { id: "A", text: "O(log n)" },
      { id: "B", text: "o(log n)" },
      { id: "C", text: "O(n)" },
      { id: "D", text: "O(n^2)" },
    ],
    correctOptionId: "A",
    explanation: "Duplicate option B matches A.",
    difficulty: "EASY",
  });
  assert.equal(dup.success, false);
});

test("isRealApiKey ignores empty strings and .env.example placeholders", () => {
  assert.equal(isRealApiKey(undefined), false);
  assert.equal(isRealApiKey(""), false);
  assert.equal(isRealApiKey("replace-with-your-groq-api-key"), false);
  assert.equal(isRealApiKey("YOUR_API_KEY_HERE"), false);
  assert.equal(isRealApiKey("AIzaSyD1234567890abcdef"), true);
});

test("manualQuestionSchema and findUnapprovedQuestionIds enforce publishing guard", () => {
  const manual = manualQuestionSchema.safeParse({
    topicId: "topic_1",
    prompt: "Which HTTP status code indicates a resource was created?",
    options: [
      { id: "A", text: "200 OK" },
      { id: "B", text: "201 Created" },
      { id: "C", text: "204 No Content" },
      { id: "D", text: "400 Bad Request" },
    ],
    correctOptionId: "B",
    difficulty: "EASY",
  });
  assert.equal(manual.success, true);

  const unapproved = findUnapprovedQuestionIds([
    { id: "q1", status: "APPROVED" },
    { id: "q2", status: "DRAFT" },
    { id: "q3", status: "REJECTED" },
  ]);
  assert.deepEqual(unapproved, ["q2", "q3"]);
});
