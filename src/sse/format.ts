export function frame(opts: {
  event: string;
  data: unknown;
  id?: number;
}): string {
  const lines: string[] = [];
  if (opts.id !== undefined) lines.push(`id: ${opts.id}`);
  lines.push(`event: ${opts.event}`);

  lines.push(`data: ${JSON.stringify(opts.data)}`);
  return `${lines.join("\n")}\n\n`;
}

export const comment = (text: string): string => `: ${text}\n\n`;
export const retryField = (ms: number): string => `retry: ${ms}\n\n`;
