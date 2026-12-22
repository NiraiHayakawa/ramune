export class RamuneConfigNotFoundError extends Error {
  readonly filePath: string;

  constructor(filePath: string) {
    super(
      `${filePath} が見つかりません。ramune init --verify "<cmd>" を実行して ramune.config.json を作成してください。`,
    );
    this.name = "RamuneConfigNotFoundError";
    this.filePath = filePath;
  }
}
