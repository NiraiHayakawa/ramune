// 測定値をグラフの検証証跡（SuccessfulCheck / FailedCheck）に変換できないときの型付きエラー。
// 証跡の command フィールドは「期待する検証コマンドが実際に実行された」ことの
// 宣言であるため、別コマンドの測定値にその名前を冠させることは許さない。
export class VerificationEvidenceError extends Error {
  readonly executedCommand: readonly string[];
  readonly expectedCommand: readonly string[];

  constructor(executedCommand: readonly string[], expectedCommand: readonly string[]) {
    super(
      `実行されたコマンド（${executedCommand.join(" ")}）は設定された検証コマンド（${expectedCommand.join(" ")}）と一致しないため、検証証跡にはできません。`,
    );
    this.name = "VerificationEvidenceError";
    this.executedCommand = executedCommand;
    this.expectedCommand = expectedCommand;
  }
}
