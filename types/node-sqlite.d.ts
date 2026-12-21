// Minimal ambient declarations for Node's built-in SQLite module (node:sqlite),
// available since Node 22.5. @types/node in this repo predates it.
declare module 'node:sqlite' {
  export interface StatementSync {
    run(...params: any[]): { changes: number; lastInsertRowid: number | bigint };
    get(...params: any[]): any;
    all(...params: any[]): any[];
  }

  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
