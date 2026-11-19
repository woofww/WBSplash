export function releaseHighlights(markdown: string): string[] {
    return markdown.split(/\r?\n/).filter(line => line.startsWith('- ')).map(line => line.slice(2).trim()).filter(Boolean);
}
