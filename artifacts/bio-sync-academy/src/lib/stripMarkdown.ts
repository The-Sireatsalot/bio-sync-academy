/**
 * Strips common Markdown syntax so text can be passed to SpeechSynthesis
 * and read naturally without spoken punctuation artifacts.
 */
export function stripMarkdown(text: string): string {
  return text
    // Remove bold/italic markers: **text** or *text*
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    // Remove heading prefixes: # ## ###
    .replace(/^#{1,6}\s+/gm, "")
    // Remove list markers: - item or * item or 1. item
    .replace(/^[\-*]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    // Remove inline code: `code`
    .replace(/`([^`]+)`/g, "$1")
    // Remove horizontal rules
    .replace(/^[-*_]{3,}\s*$/gm, "")
    // Collapse excess blank lines
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
