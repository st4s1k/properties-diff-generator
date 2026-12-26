export type DiffStatus = "added" | "changed" | "removed";
export type ViewMode = "inspector" | "raw";
export type ThemeMode = "system" | "dark" | "light";

export interface DiffOptions {
  includeAdded: boolean;
  includeChanged: boolean;
  includeRemoved: boolean;
}

export interface DiffCounts {
  currentTotal: number;
  newTotal: number;
  added: number;
  changed: number;
  removed: number;
  outputTotal: number;
}

export interface DiffEntry {
  key: string;
  oldValue: string | null;
  newValue: string | null;
  status: DiffStatus;
  formattedLine: string;
}

export interface DiffResult {
  output: string;
  entries: DiffEntry[];
  counts: DiffCounts;
}

export interface AppState {
  currentPath: string;
  currentText: string;
  newPath: string;
  newText: string;
  diffText: string;
  includeAdded: boolean;
  includeChanged: boolean;
  includeRemoved: boolean;
  viewMode: ViewMode;
  theme: ThemeMode;
}
