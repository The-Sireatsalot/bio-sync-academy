/**
 * Internal contract and quality checks for quiz questions generated from
 * pathway source material.  Source anchors and concept keys are deliberately
 * kept in this module's return types and stripped before pathway persistence.
 */

export interface PathwayQuestionCandidate {
  title?: unknown;
  question?: unknown;
  options?: unknown;
  correct?: unknown;
  explanation?: unknown;
  sourceAnchors?: unknown;
}

export interface ValidatedPathwayQuestion {
  title?: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  sourceAnchors: string[];
  conceptKeys: string[];
}

export interface QuestionValidationResult {
  valid: boolean;
  errors: string[];
  question?: ValidatedPathwayQuestion;
}

const STOP_WORDS = new Set([
  "about", "after", "again", "also", "among", "because", "before", "being",
  "between", "could", "does", "from", "have", "into", "more", "most",
  "other", "patient", "patients", "should", "that", "their", "there",
  "these", "they", "this", "those", "through", "under", "using", "what",
  "when", "which", "while", "with", "would", "your", "nurse", "nurses",
  "nursing", "care", "clinical", "statement", "action", "answer",
]);

// Terms that can connect a source fact into a readable option or rationale
// without adding a new clinical assertion.
const NEUTRAL_ASSERTION_TERMS = new Set([
  "also", "and", "are", "based", "best", "but", "because", "correct",
  "according", "anchored", "concept", "directly", "does", "different",
  "directly", "different", "distractor", "distractors", "effect", "effects",
  "fact", "facts", "finding", "findings", "for", "from", "identify", "identifies",
  "interpretation", "material", "match", "matches", "option", "options",
  "refer", "response", "responses", "review", "reviewing", "source", "states",
  "supports", "than", "the", "then", "with", "prescription", "preparing",
  "prepare", "expect", "expected", "consistent", "observes", "observe", "notes",
  "supported", "caring", "administer", "administering", "administration",
]);

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function words(value: string): string[] {
  return normalize(value)
    .split(" ")
    .filter(word => word.length >= 3 && !STOP_WORDS.has(word));
}

function sourceConcepts(sourceText: string): Set<string> {
  return new Set(words(sourceText).filter(word => word.length >= 4));
}

function sourceSentences(sourceText: string): string[] {
  return sourceText
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/)
    .map(sentence => sentence.trim())
    .filter(Boolean);
}

function meaningfulAnchorWords(anchor: string): string[] {
  return words(anchor).filter(word => word.length >= 4);
}

function hasClinicalOrInterrogativeFrame(question: string): boolean {
  const normalized = normalize(question);
  return /^(a|an|the)\s+(nurse|patient|client|student|provider|caregiver)\b/.test(normalized)
    || /^(which|what|how|when|why|a|an|the)\b/.test(normalized);
}

function isForbiddenGenericQuestion(question: string, moduleTitle?: string): boolean {
  const normalized = normalize(question);
  if (
    /\b(best describes|best defines|definition of|meaning of)\b/.test(normalized)
    || /\bwhat is an? definition\b/.test(normalized)
    || /reviewing information about .* most clinically accurate/.test(normalized)
    || /ensure safe clinical practice/.test(normalized)
    || /applying knowledge from .* best practice/.test(normalized)
    || /related to .* highest priority/.test(normalized)
  ) {
    return true;
  }

  if (moduleTitle) {
    const title = normalize(moduleTitle);
    const withoutTitle = normalized.replace(title, " ").replace(/\s+/g, " ").trim();
    if (
      title.length > 4
      && normalized.includes(title)
      && /^(which|what|how|when|why)\b/.test(withoutTitle)
      && words(withoutTitle).length < 5
    ) {
      return true;
    }
  }
  return false;
}

function isUsableOption(option: string): boolean {
  const normalized = normalize(option);
  return normalized.length >= 3
    && !/^(none|all) of the above$/.test(normalized)
    && normalized !== "not applicable"
    && !/^(n a|na)$/.test(normalized);
}

function hasUnsupportedAssertionTerms(value: string, anchoredFactWords: Set<string>): boolean {
  // Natural connective language is allowed, but every substantive assertion
  // must be traceable to the anchored fact. This intentionally errs on
  // omission rather than accepting an invented adverse effect or intervention.
  const supportedTerms = new Set([...anchoredFactWords].map(canonicalToken));
  const neutralTerms = new Set([...NEUTRAL_ASSERTION_TERMS].map(canonicalToken));
  const stopTerms = new Set([...STOP_WORDS].map(canonicalToken));
  return allTokens(value).some(word =>
    word.length >= 3
    && !stopTerms.has(word)
    && !supportedTerms.has(word)
    && !neutralTerms.has(word),
  );
}

function canonicalToken(token: string): string {
  return token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token;
}

function allTokens(value: string): string[] {
  return normalize(value).split(" ").filter(Boolean).map(canonicalToken);
}

function sourceClaimTerms(value: string): string[] {
  return allTokens(value).filter(word =>
    word.length >= 3
    && !STOP_WORDS.has(word)
    && !["medication", "medications", "source", "material"].includes(word),
  );
}

function sourceSubjectTerms(value: string): string[] {
  const namedLetters = new Set(
    [...value.matchAll(/\b([A-Z])\b/g)].map(match => match[1].toLowerCase()),
  );
  return allTokens(value).filter(word => word.length >= 3 || namedLetters.has(word));
}

interface SourceClaim {
  subject: string;
  predicate: string;
  subjectTerms: string[];
  predicateTerms: string[];
  sentence: string;
}

const CLAIM_VERB_RE =
  /\b(is|are|was|were|causes?|lowers?|reduces?|increases?|relax(?:es)?|requires?|prevents?|treats?|includes?|involves?|means|refers to|administers?)\b/i;

function splitSourceClauses(sentence: string): string[] {
  return sentence
    .split(/(?:,|;)\s*(?:and|but|or)\s+(?=[A-Z][^,;]{0,80}\b(?:is|are|causes?|lowers?|reduces?|increases?|relaxes?|requires?|prevents?|treats?)\b)/)
    .map(clause => clause.trim())
    .filter(Boolean);
}

function sourceClaims(sourceText: string): SourceClaim[] {
  const claims: SourceClaim[] = [];
  for (const sentence of sourceSentences(sourceText)) {
    for (const clause of splitSourceClauses(sentence)) {
      const match = CLAIM_VERB_RE.exec(clause);
      if (!match || match.index === undefined) continue;
      const subject = clause.slice(0, match.index).trim().replace(/^(the|a|an)\s+/i, "");
      const subjectTerms = sourceSubjectTerms(subject);
      let predicate = clause.slice(match.index + match[0].length).trim();
      let predicateVerb = match[0];
      // In “X is a medication that lowers Y”, the clinically testable
      // relationship is “X lowers Y”, not the generic classification.
      const nestedRelation = predicate.match(/\bthat\s+(.+)$/i);
      if (nestedRelation) {
        predicate = nestedRelation[1];
        const nestedVerb = CLAIM_VERB_RE.exec(predicate);
        if (nestedVerb && nestedVerb.index === 0) {
          predicateVerb = nestedVerb[0];
          predicate = predicate.slice(nestedVerb[0].length).trim();
        }
      }
      predicate = predicate
        .split(/\b(?:by|in|for|when|while|because)\b/i)[0]
        .replace(/[.!?]+$/, "")
        .trim();
      const claimPredicate = `${predicateVerb} ${predicate}`.replace(/\s+/g, " ").trim();
      const predicateTerms = sourceClaimTerms(claimPredicate);
      if (subjectTerms.length > 0 && predicateTerms.length > 1) {
        claims.push({ subject, predicate: claimPredicate, subjectTerms, predicateTerms, sentence });
      }
    }
  }
  return claims;
}

function includesAll(tokens: Set<string>, expected: string[]): boolean {
  return expected.every(token => tokens.has(token));
}

function matchesSourceClaim(value: string, claim: SourceClaim): boolean {
  const tokens = new Set(allTokens(value));
  return includesAll(tokens, claim.subjectTerms) && includesAll(tokens, claim.predicateTerms);
}

function mentionsClaimSubject(value: string, claim: SourceClaim): boolean {
  return includesAll(new Set(allTokens(value)), claim.subjectTerms);
}

function claimMatchesAnchor(claim: SourceClaim, anchor: string): boolean {
  const anchorTerms = sourceSubjectTerms(anchor);
  return anchorTerms.length > 0
    && (includesAll(new Set(claim.subjectTerms), anchorTerms)
      || includesAll(new Set(claim.predicateTerms), anchorTerms));
}

function uniqueClaims(claims: SourceClaim[]): SourceClaim[] {
  const seen = new Set<string>();
  return claims.filter(claim => {
    const key = `${claim.sentence}\u0000${claim.subjectTerms.join(" ")}\u0000${claim.predicateTerms.join(" ")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Validate a single AI or fallback candidate against the source for one
 * lesson unit.  Diagnostics are intentionally returned to the caller only.
 */
export function validatePathwayQuestion(
  candidate: PathwayQuestionCandidate,
  sourceText: string,
  moduleTitle?: string,
): QuestionValidationResult {
  const value = candidate && typeof candidate === "object" ? candidate : {};
  const errors: string[] = [];
  const question = typeof value.question === "string" ? value.question.trim() : "";
  const options = Array.isArray(value.options)
    ? value.options.filter((option): option is string => typeof option === "string").map(option => option.trim())
    : [];
  const explanation = typeof value.explanation === "string" ? value.explanation.trim() : "";
  const correct = value.correct;
  const anchors = Array.isArray(value.sourceAnchors)
    ? value.sourceAnchors
      .filter((anchor): anchor is string => typeof anchor === "string")
      .map(anchor => anchor.trim())
      .filter(Boolean)
    : [];

  if (question.length < 35 || !question.endsWith("?") || question.split(/\s+/).length < 8) {
    errors.push("question must be a complete interrogative sentence");
  }
  if (!hasClinicalOrInterrogativeFrame(question)) {
    errors.push("question lacks clinical or interrogative framing");
  }
  if (isForbiddenGenericQuestion(question, moduleTitle)) {
    errors.push("generic or definition-only question");
  }
  if (options.length !== 4 || options.some(option => !isUsableOption(option))) {
    errors.push("question must have exactly four usable options");
  }
  const normalizedOptions = options.map(normalize);
  if (new Set(normalizedOptions).size !== normalizedOptions.length) {
    errors.push("answer options must be distinct");
  }
  if (!Number.isInteger(correct) || (correct as number) < 0 || (correct as number) > 3) {
    errors.push("correct answer index is out of bounds");
  }
  if (explanation.length < 60 || explanation.split(/\s+/).length < 10) {
    errors.push("explanation is not meaningful");
  }

  const concepts = sourceConcepts(sourceText);
  const sentences = sourceSentences(sourceText);
  const claims = sourceClaims(sourceText);
  const conceptKeys = new Set<string>();
  const anchoredFactWords = new Set<string>();
  const anchorWords = new Set<string>();
  const anchoredClaims: SourceClaim[] = [];
  for (const anchor of anchors) {
    const anchorTokens = meaningfulAnchorWords(anchor);
    const overlap = anchorTokens.filter(word => concepts.has(word));
    const matchingSentences = sentences.filter(sentence => {
      const sentenceWords = new Set(words(sentence));
      return anchorTokens.length > 0 && anchorTokens.every(word => sentenceWords.has(word));
    });
    if (anchorTokens.length === 0 || overlap.length === 0 || matchingSentences.length === 0) {
      errors.push("source anchor is not present in the source concepts");
    } else {
      const anchorClaimTerms = sourceSubjectTerms(anchor);
      overlap.forEach(word => conceptKeys.add(word));
      overlap.forEach(word => anchorWords.add(word));
      matchingSentences.forEach(sentence => {
        words(sentence).forEach(word => anchoredFactWords.add(word));
        const sentenceClaims = claims.filter(claim => claim.sentence === sentence);
        const subjectClaims = sentenceClaims.filter(claim =>
          includesAll(new Set(claim.subjectTerms), anchorClaimTerms),
        );
        // Anchors can name an effect (“heart rate”) rather than the subject.
        // Use effect matching only when no subject-level claim matches.
        const relatedClaims = subjectClaims.length > 0
          ? subjectClaims
          : sentenceClaims.filter(claim =>
            includesAll(new Set(claim.predicateTerms), anchorClaimTerms),
          );
        relatedClaims.forEach(claim => anchoredClaims.push(claim));
      });
    }
  }
  if (anchors.length === 0) errors.push("source anchor is required");

  const stemOverlap = words(question).filter(word => anchoredFactWords.has(word));
  if (stemOverlap.length === 0 || conceptKeys.size === 0) {
    errors.push("question stem does not overlap an anchored source concept");
  } else {
    stemOverlap.forEach(word => conceptKeys.add(word));
  }
  const uniqueAnchoredClaims = uniqueClaims(anchoredClaims);
  const stemSubjectClaims = uniqueAnchoredClaims.filter(claim => mentionsClaimSubject(question, claim));
  const targetClaims = stemSubjectClaims.length > 0 ? stemSubjectClaims : uniqueAnchoredClaims;
  if (hasUnsupportedAssertionTerms(question, anchoredFactWords)) {
    errors.push("question stem adds an unsupported clinical assertion");
  }
  const stemUsesClaimTerms = targetClaims.some(claim =>
    mentionsClaimSubject(question, claim)
    && claim.predicateTerms.some(term => new Set(allTokens(question)).has(term)),
  );
  if (stemUsesClaimTerms && !targetClaims.some(claim => matchesSourceClaim(question, claim))) {
    errors.push("question stem does not preserve an anchored source claim");
  }

  // The keyed answer and explanation must use a fact from the source sentence
  // behind the anchor, not merely mention the anchor while inventing a claim.
  const sourceFactTerms = new Set(
    [...anchoredFactWords].filter(word => !anchorWords.has(word)),
  );
  let selectedClaim: SourceClaim | undefined;
  if (Number.isInteger(correct) && (correct as number) >= 0 && (correct as number) < options.length) {
    const correctOverlap = words(options[correct as number])
      .filter(word => sourceFactTerms.has(word));
    if (correctOverlap.length === 0) {
      errors.push("correct answer is not supported by the anchored source fact");
    } else {
      correctOverlap.forEach(word => conceptKeys.add(word));
    }
    const matchingCorrectClaims = targetClaims.filter(claim =>
      matchesSourceClaim(options[correct as number], claim),
    );
    if (matchingCorrectClaims.length !== 1) {
      errors.push("correct answer does not preserve an anchored source claim");
    } else {
      selectedClaim = matchingCorrectClaims[0];
      const selectedClaimTerms = new Set([
        ...selectedClaim.subjectTerms,
        ...selectedClaim.predicateTerms,
      ]);
      if (hasUnsupportedAssertionTerms(options[correct as number], selectedClaimTerms)) {
        errors.push("correct answer adds an unsupported clinical assertion");
      }
      if (anchors.some(anchor => !claimMatchesAnchor(selectedClaim!, anchor))) {
        errors.push("source anchors do not identify the same tested claim");
      }
    }
  }
  const explanationOverlap = words(explanation).filter(word => sourceFactTerms.has(word));
  if (explanationOverlap.length === 0) {
    errors.push("explanation is not grounded in the anchored source fact");
  }
  const selectedClaimTerms = selectedClaim
    ? new Set([...selectedClaim.subjectTerms, ...selectedClaim.predicateTerms])
    : new Set<string>();
  if (selectedClaim && hasUnsupportedAssertionTerms(explanation, selectedClaimTerms)) {
    errors.push("explanation adds an unsupported clinical assertion");
  }
  if (!selectedClaim || !matchesSourceClaim(explanation, selectedClaim)) {
    errors.push("explanation does not preserve an anchored source claim");
  }

  if (errors.length > 0) return { valid: false, errors };
  return {
    valid: true,
    errors: [],
    question: {
      title: typeof value.title === "string" && value.title.trim()
        ? value.title.trim()
        : undefined,
      question,
      options,
      correct: correct as number,
      explanation,
      sourceAnchors: anchors,
      conceptKeys: [...conceptKeys],
    },
  };
}

export function stripQuestionMetadata(question: ValidatedPathwayQuestion) {
  return {
    ...(question.title ? { title: question.title } : {}),
    question: question.question,
    options: question.options,
    correct: question.correct,
    explanation: question.explanation,
  };
}

function questionTokens(question: ValidatedPathwayQuestion): Set<string> {
  return new Set(words(question.question));
}

function nearDuplicate(a: ValidatedPathwayQuestion, b: ValidatedPathwayQuestion): boolean {
  if (normalize(a.question) === normalize(b.question)) return true;
  // A shared scenario frame is expected for NCLEX questions.  Treat questions
  // as near duplicates only when they also test an overlapping source concept.
  const sharedConcepts = a.conceptKeys.filter(key => b.conceptKeys.includes(key)).length;
  const conceptUnion = new Set([...a.conceptKeys, ...b.conceptKeys]).size;
  if (sharedConcepts === 0 || sharedConcepts / conceptUnion < 0.5) return false;
  const aWords = questionTokens(a);
  const bWords = questionTokens(b);
  const intersection = [...aWords].filter(word => bWords.has(word)).length;
  const union = new Set([...aWords, ...bWords]).size;
  return union > 0 && intersection / union >= 0.5;
}

/**
 * Prefer candidates testing concepts not already covered, while removing exact
 * and near duplicates and enforcing the per-module cap.
 */
export function selectDistinctPathwayQuestions(
  candidates: ValidatedPathwayQuestion[],
  maxQuestions = 10,
): ValidatedPathwayQuestion[] {
  const selected: ValidatedPathwayQuestion[] = [];
  const covered = new Set<string>();
  const remaining = [...candidates];

  while (selected.length < maxQuestions && remaining.length > 0) {
    let bestIndex = 0;
    let bestNovelty = -1;
    for (let i = 0; i < remaining.length; i++) {
      const novelty = remaining[i].conceptKeys.filter(key => !covered.has(key)).length;
      if (novelty > bestNovelty) {
        bestNovelty = novelty;
        bestIndex = i;
      }
    }
    const [candidate] = remaining.splice(bestIndex, 1);
    if (selected.some(existing => nearDuplicate(existing, candidate))) continue;
    selected.push(candidate);
    candidate.conceptKeys.forEach(key => covered.add(key));
  }
  return selected;
}

interface SourceFact {
  subject: string;
  answer: string;
  sentence: string;
  anchor: string;
}

function sourceFacts(sourceText: string): SourceFact[] {
  return uniqueClaims(sourceClaims(sourceText))
    .filter(claim => claim.sentence.length <= 260)
    .map(claim => ({
      subject: claim.subject,
      answer: claim.predicate,
      sentence: claim.sentence,
      anchor: claim.subject.length >= 4 ? claim.subject : claim.sentence.slice(0, 70),
    }));
}

/**
 * Build only source-backed fallback questions.  It intentionally returns
 * fewer than requested when the source does not contain enough independent
 * facts to make four defensible options.
 */
export function buildSourceBackedQuestions(
  sourceText: string,
  moduleTitle: string,
  maxQuestions = 10,
): ValidatedPathwayQuestion[] {
  const facts = sourceFacts(sourceText);
  const candidates: ValidatedPathwayQuestion[] = [];

  for (const fact of facts) {
    if (candidates.length >= maxQuestions) break;
    const distractors = facts
      .filter(other => other !== fact && normalize(other.answer) !== normalize(fact.answer))
        .map(other => `${other.subject} ${other.answer}.`)
      .filter(option => option.length >= 12);
    if (distractors.length < 3) continue;

    const candidate: PathwayQuestionCandidate = {
      title: "Clinical Check",
      question: `A nurse is caring for a patient while reviewing ${fact.subject}. Which interpretation is most consistent with the source material?`,
      options: [
        `${fact.subject} ${fact.answer}.`,
        ...distractors.slice(0, 3),
      ],
      correct: 0,
      explanation: `The source states ${fact.subject} ${fact.answer}. This directly supports the correct option. The other options refer to different source facts.`,
      sourceAnchors: [fact.anchor],
    };
    const result = validatePathwayQuestion(candidate, sourceText, moduleTitle);
    if (result.valid && result.question) candidates.push(result.question);
  }
  return selectDistinctPathwayQuestions(candidates, maxQuestions);
}