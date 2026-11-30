#!/usr/bin/env node
/**
 * Seed validation script — run with: node scripts/validateSeeds.mjs
 *
 * Checks internal consistency of medMathSeeds.json:
 *  - Required fields are present and non-empty
 *  - answer_type matches the answer/correct_option fields
 *  - Steps have no empty result strings or leftover scratchpad text
 *  - Rounding rules match the expected convention per category
 *  - MCQ problems have 4 options and a correct_option that is one of them
 *  - Expected seed count matches
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedPath = resolve(__dirname, "../data/medMathSeeds.json");

const EXPECTED_COUNT = 252;

/** Rounding rules by category */
const CATEGORY_ROUNDING = {
  iv_rate: "whole",
  infusion_time: "whole",
  dosage_weight: "two_decimal",
  concentration: "two_decimal",
  pediatric: "two_decimal",
  unit_conversion: "one_decimal",
  safe_range: "one_decimal",
};

/** Scratchpad patterns that should not appear in published step text */
const SCRATCHPAD_PATTERNS = [
  /\bwait\b/i,
  /\blet me\b/i,
  /\brecalculate\b/i,
  /\bhmm\b/i,
  /\brecheck\b/i,
  /let's\s+fix/i,
  /\.{3,}/,       // trailing ellipsis (…)
  /→\s*\d+\.\.\./,
];

function isScratchpad(text) {
  return SCRATCHPAD_PATTERNS.some((p) => p.test(text));
}

const seeds = JSON.parse(readFileSync(seedPath, "utf8"));

let errors = 0;
const ids = new Set();

for (const p of seeds) {
  const tag = `[${p.id ?? "??"}]`;

  // Unique IDs
  if (!p.id) { console.error(`${tag} missing id`); errors++; }
  else if (ids.has(p.id)) { console.error(`${tag} duplicate id`); errors++; }
  else ids.add(p.id);

  // Required string fields
  for (const f of ["category", "stem", "question", "formula"]) {
    if (!p[f] || typeof p[f] !== "string" || !p[f].trim()) {
      console.error(`${tag} missing or empty field: ${f}`);
      errors++;
    }
  }

  // difficulty 1-3
  if (![1, 2, 3].includes(p.difficulty)) {
    console.error(`${tag} invalid difficulty: ${p.difficulty}`);
    errors++;
  }

  // answer_type
  if (!["numeric", "multiple_choice"].includes(p.answer_type)) {
    console.error(`${tag} invalid answer_type: ${p.answer_type}`);
    errors++;
  }

  if (p.answer_type === "numeric") {
    if (typeof p.answer !== "number") {
      console.error(`${tag} numeric problem must have a numeric 'answer'`);
      errors++;
    }
    if (!p.unit || !p.rounding_rule) {
      console.error(`${tag} numeric problem missing unit or rounding_rule`);
      errors++;
    }
    // Rounding rule vs category
    const expected = CATEGORY_ROUNDING[p.category];
    if (expected && p.rounding_rule !== expected) {
      console.error(
        `${tag} rounding_rule '${p.rounding_rule}' does not match expected '${expected}' for category '${p.category}'`
      );
      errors++;
    }
    if (p.options !== null || p.correct_option !== null) {
      console.error(`${tag} numeric problem should have null options and correct_option`);
      errors++;
    }
  }

  if (p.answer_type === "multiple_choice") {
    if (!Array.isArray(p.options) || p.options.length !== 4) {
      console.error(`${tag} MCQ problem must have exactly 4 options`);
      errors++;
    } else if (!p.options.includes(p.correct_option)) {
      console.error(`${tag} correct_option '${p.correct_option}' not found in options`);
      errors++;
    }
    if (p.answer !== null) {
      console.error(`${tag} MCQ problem should have null 'answer'`);
      errors++;
    }
  }

  // Steps
  if (!Array.isArray(p.steps) || p.steps.length === 0) {
    console.error(`${tag} missing or empty steps`);
    errors++;
  } else {
    for (const [i, step] of p.steps.entries()) {
      const stepTag = `${tag} step[${i}]`;
      if (!step.label || !step.description || !step.calculation) {
        console.error(`${stepTag} missing label, description, or calculation`);
        errors++;
      }
      if (step.result === "" || step.result === null) {
        console.error(`${stepTag} has empty result — possible unfinished scratchpad`);
        errors++;
      }
      for (const field of ["description", "calculation", "result"]) {
        if (isScratchpad(step[field] ?? "")) {
          console.error(`${stepTag} field '${field}' contains scratchpad text: "${step[field]}"`);
          errors++;
        }
      }
    }
  }

  // is_seed
  if (p.is_seed !== true) {
    console.error(`${tag} is_seed must be true`);
    errors++;
  }
}

// Count check
if (seeds.length !== EXPECTED_COUNT) {
  console.error(`Seed count is ${seeds.length}, expected ${EXPECTED_COUNT}`);
  errors++;
}

if (errors === 0) {
  console.log(`✓ All ${seeds.length} seed problems passed validation`);
  process.exit(0);
} else {
  console.error(`\n✗ ${errors} error(s) found in seed bank`);
  process.exit(1);
}
