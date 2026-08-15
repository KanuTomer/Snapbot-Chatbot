declare module "mammoth" {
  export type MammothInput = { buffer: Buffer } | { path: string };

  export type MammothMessage = {
    type: string;
    message: string;
  };

  export type MammothResult = {
    value: string;
    messages: MammothMessage[];
  };

  export function convertToMarkdown(
    input: MammothInput,
    options?: Record<string, unknown>
  ): Promise<MammothResult>;

  export function convertToHtml(
    input: MammothInput,
    options?: Record<string, unknown>
  ): Promise<MammothResult>;

  export function extractRawText(input: MammothInput): Promise<MammothResult>;
}
