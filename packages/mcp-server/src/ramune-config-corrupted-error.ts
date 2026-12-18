export class RamuneConfigCorruptedError extends Error {
  readonly filePath: string;
  readonly detail: string;

  constructor(filePath: string, detail: string) {
    super(`${filePath} の設定形式が不正です: ${detail}`);
    this.name = "RamuneConfigCorruptedError";
    this.filePath = filePath;
    this.detail = detail;
  }
}
